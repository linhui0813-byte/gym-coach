import { prepareIllustrationCatalog, writeIllustrationCatalog } from "./illustration-catalog.mjs";
import { createHash } from "node:crypto";
import { deepStrictEqual, rejects as assertRejects } from "node:assert/strict";
import {
  access,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, extname, join, relative, resolve, sep } from "node:path";
import {
  canonicalYouTubeUrl,
  parseExtractionEnvelope,
  stableJsonStringify,
  validateRoutine
} from "./routine-data.mjs";
import { readPreparedCapturedFrameSemanticCorrection } from "./captured-frame-semantic-correction.mjs";
import { readPreparedRejectedPreviewEvidenceAmendment } from "./rejected-preview-evidence-amendment.mjs";
import { readPreparedRejectedPreviewLeadingExerciseAmendment } from "./rejected-preview-leading-exercise-amendment.mjs";
import { verifyApprovedPrepublishPreview } from "./prepublish-preview.mjs";
import { parseYouTubeUrl } from "./youtube-evidence.mjs";

import { validateGrokWrapper, verifyGrokReviewJobs } from "./grok-review.mjs";

const REVIEWERS = { qwen: ["Qwen through cc-suite", "qwen-through-cc-suite"], grok: ["Grok through local runner", "grok-through-local-runner"] };

const QWEN_CHECK_NAMES = [
  "sourceIdentity",
  "routineMetadata",
  "exerciseOrder",
  "exerciseIdentity",
  "prescriptions",
  "timestamps",
  "movementCues",
  "safety"
];

function exactKeys(value, expected) {
  if (!value || Array.isArray(value) || typeof value !== "object") return false;
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
}

function workspaceRelativePath(rootDir, filePath) {
  return relative(resolve(rootDir), resolve(filePath)).split(sep).join("/");
}

function parseJsonDocument(inputText, code) {
  const trimmed = String(inputText).trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    throw new Error(`${code}: expected exactly one JSON document`);
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new Error(`${code}: expected exactly one JSON document`);
  }
}

function validateCompletedQwenWrapper(
  wrapper,
  { inputTarget, draftTarget, promptOnly = false }
) {
  if (wrapper?.provider === "grok") return validateGrokWrapper(wrapper, { inputTarget, draftTarget, promptOnly });
  if (wrapper?.provider !== undefined && wrapper.provider !== "qwen") throw new Error("REVIEW_PROVIDER_INVALID");
  if (wrapper?.status !== "completed") {
    throw new Error("QWEN_REVIEW_INVALID: cc-suite job status must be completed");
  }
  if (wrapper.targetsVerified !== true) {
    throw new Error("QWEN_REVIEW_INVALID: targetsVerified must be true");
  }
  if (typeof wrapper.jobId !== "string" || wrapper.jobId.length < 1 || wrapper.jobId.length > 120) {
    throw new Error("QWEN_REVIEW_INVALID: jobId must be a non-empty string");
  }
  if (!Array.isArray(wrapper.attempts) || wrapper.attempts.length === 0) {
    throw new Error("QWEN_REVIEW_INVALID: attempts must contain a completed attempt");
  }

  const lastAttempt = wrapper.attempts.at(-1);
  if (lastAttempt?.outcome !== "completed" || lastAttempt.toolBoundaryVerified !== true) {
    throw new Error("QWEN_REVIEW_INVALID: final attempt must complete with a verified tool boundary");
  }

  const toolCalls = wrapper.attempts.flatMap((attempt) =>
    Array.isArray(attempt?.toolCalls) ? attempt.toolCalls : []
  );
  if (promptOnly) {
    if (wrapper.attempts.some(
      (attempt) => !Array.isArray(attempt?.advertisedTools) || attempt.advertisedTools.length !== 0
    )) {
      throw new Error(
        "QWEN_REPAIR_INVALID: repair attempts must be prompt-only with zero tools"
      );
    }
    if (toolCalls.length !== 0) {
      throw new Error(
        "QWEN_REPAIR_INVALID: repair attempts must be prompt-only with zero tool calls"
      );
    }
    return wrapper;
  }

  const authorizedTargets = new Set([inputTarget, draftTarget]);
  const readTargets = new Set(toolCalls.map((call) => call?.path));
  if (
    toolCalls.length !== 2 ||
    toolCalls.some(
      (call) => call?.name !== "read_file" || !authorizedTargets.has(call.path)
    ) ||
    readTargets.size !== 2
  ) {
    throw new Error(
      "QWEN_REVIEW_INVALID: tool calls must read only the authorized input and draft"
    );
  }

  return wrapper;
}

function parseGoalOnlyCorrectionWrapper(
  wrapperText,
  { inputTarget, draftTarget, exercises }
) {
  const wrapper = parseJsonDocument(wrapperText, "QWEN_GOAL_CORRECTION_INVALID");
  validateCompletedQwenWrapper(wrapper, { inputTarget, draftTarget });
  const result = parseJsonDocument(
    wrapper.rawOutput,
    "QWEN_GOAL_CORRECTION_INVALID"
  );
  const expectedResultKeys = [
    "reviewSchemaVersion",
    "verdict",
    "summary",
    "checks",
    "exerciseChecks",
    "blockedReasons"
  ];
  if (
    !exactKeys(result, expectedResultKeys) ||
    ![1, 2].includes(result.reviewSchemaVersion) ||
    result.verdict !== "reject" ||
    typeof result.summary !== "string" ||
    result.summary.length === 0 ||
    !exactKeys(result.checks, QWEN_CHECK_NAMES) ||
    result.checks.routineMetadata !== "unsupported" ||
    QWEN_CHECK_NAMES.some(
      (name) => name !== "routineMetadata" && result.checks[name] !== "supported"
    ) ||
    !Array.isArray(result.blockedReasons) ||
    result.blockedReasons.length === 0 ||
    result.blockedReasons.some(
      (reason) => typeof reason !== "string" || reason.length === 0 || !/\bgoals?\b/i.test(reason)
    ) ||
    !Array.isArray(result.exerciseChecks) ||
    result.exerciseChecks.length !== exercises.length
  ) {
    throw new Error(
      "QWEN_GOAL_CORRECTION_INVALID: initial result must reject only unsupported goals"
    );
  }

  const expectedExerciseKeys = result.reviewSchemaVersion === 1
    ? ["order", "name", "status", "evidenceRef", "note"]
    : ["name", "status", "evidenceRef", "note"];
  for (const [index, check] of result.exerciseChecks.entries()) {
    const exercise = exercises[index];
    if (
      !exactKeys(check, expectedExerciseKeys) ||
      (result.reviewSchemaVersion === 1 && check.order !== exercise.order) ||
      check.name !== exercise.name ||
      check.status !== "supported" ||
      typeof check.evidenceRef !== "string" ||
      check.evidenceRef.length === 0 ||
      typeof check.note !== "string" ||
      check.note.length === 0
    ) {
      throw new Error(
        "QWEN_GOAL_CORRECTION_INVALID: every exercise must remain supported"
      );
    }
  }

  return {
    initialReviewJobId: wrapper.jobId,
    initialReviewSha256: sha256(Buffer.from(stableJsonStringify(wrapper)))
  };
}

function qwenResultSemantics(result, exercises, code) {
  if (result?.verdict !== "approve") {
    throw new Error(`${code}: verdict must be approve`);
  }
  if (typeof result.summary !== "string" || result.summary.length < 1) {
    throw new Error(`${code}: summary must be a non-empty string`);
  }
  if (
    !exactKeys(result.checks, QWEN_CHECK_NAMES) ||
    QWEN_CHECK_NAMES.some((name) => result.checks[name] !== "supported")
  ) {
    throw new Error(`${code}: every review check must be supported`);
  }
  if (!Array.isArray(result.blockedReasons) || result.blockedReasons.length !== 0) {
    throw new Error(`${code}: blockedReasons must be empty`);
  }
  if (
    !Array.isArray(result.exerciseChecks) ||
    result.exerciseChecks.length !== exercises.length
  ) {
    throw new Error(`${code}: exercise checks must match the draft exercises`);
  }

  const exerciseChecks = result.exerciseChecks.map((check, index) => {
    const exercise = exercises[index];
    if (
      check?.name !== exercise.name ||
      check.status !== "supported" ||
      typeof check.evidenceRef !== "string" ||
      check.evidenceRef.length === 0 ||
      typeof check.note !== "string" ||
      check.note.length === 0
    ) {
      throw new Error(`${code}: every exercise must have supported evidence`);
    }
    return {
      name: check.name,
      status: check.status,
      evidenceRef: check.evidenceRef,
      note: check.note
    };
  });

  return {
    verdict: result.verdict,
    summary: result.summary,
    checks: result.checks,
    exerciseChecks,
    blockedReasons: result.blockedReasons
  };
}

function validateStrictQwenResult(result, exercises) {
  const expectedResultKeys = [
    "reviewSchemaVersion",
    "verdict",
    "summary",
    "checks",
    "exerciseChecks",
    "blockedReasons"
  ];
  if (
    !exactKeys(result, expectedResultKeys) ||
    ![1, 2].includes(result.reviewSchemaVersion)
  ) {
    throw new Error("QWEN_REVIEW_INVALID: output does not match review schema version 1 or 2");
  }

  qwenResultSemantics(result, exercises, "QWEN_REVIEW_BLOCKED");
  const expectedExerciseKeys = result.reviewSchemaVersion === 1
    ? ["order", "name", "status", "evidenceRef", "note"]
    : ["name", "status", "evidenceRef", "note"];

  for (const [index, check] of result.exerciseChecks.entries()) {
    const exercise = exercises[index];
    if (
      !exactKeys(check, expectedExerciseKeys) ||
      (result.reviewSchemaVersion === 1 && check.order !== exercise.order)
    ) {
      throw new Error("QWEN_REVIEW_BLOCKED: every exercise must have supported evidence");
    }
  }

  return result;
}

function classifyRepairableQwenResult(result, exercises, code) {
  const expectedResultKeys = [
    "reviewSchemaVersion",
    "verdict",
    "summary",
    "checks",
    "exerciseChecks",
    "blockedReasons"
  ];
  if (
    !exactKeys(result, expectedResultKeys) ||
    ![1, 2].includes(result.reviewSchemaVersion)
  ) {
    throw new Error(`${code}: result shape is not mechanically repairable`);
  }

  const semantics = qwenResultSemantics(result, exercises, code);
  const failureSignatures = [];
  for (const [index, check] of result.exerciseChecks.entries()) {
    const exercise = exercises[index];
    const semanticKeys = ["name", "status", "evidenceRef", "note"];
    if (result.reviewSchemaVersion === 1) {
      if (!exactKeys(check, ["order", ...semanticKeys])) {
        throw new Error(`${code}: result shape is not mechanically repairable`);
      }
      if (check.order !== exercise.order) {
        failureSignatures.push(`exerciseChecks[${index}].order:mismatch`);
      }
      continue;
    }

    if (exactKeys(check, semanticKeys)) continue;
    if (exactKeys(check, ["order", ...semanticKeys])) {
      failureSignatures.push(`exerciseChecks[${index}].order:unexpected`);
      continue;
    }
    throw new Error(`${code}: result shape is not mechanically repairable`);
  }

  return { semantics, failureSignatures };
}

function sameJsonValue(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function parseContractRepairEnvelope(
  envelope,
  { inputTarget, draftTarget, exercises }
) {
  if (
    !exactKeys(envelope, [
      "contractRepairSchemaVersion",
      "evidenceReview",
      "repairAttempts"
    ]) ||
    envelope.contractRepairSchemaVersion !== 1
  ) {
    throw new Error("QWEN_REPAIR_INVALID: envelope does not match contract repair schema version 1");
  }
  if (
    !Array.isArray(envelope.repairAttempts) ||
    envelope.repairAttempts.length < 1
  ) {
    throw new Error("QWEN_REPAIR_INVALID: at least one contract repair attempt is required");
  }
  if (envelope.repairAttempts.length > 2) {
    throw new Error("QWEN_REPAIR_LIMIT: at most two contract repair attempts are allowed");
  }

  const evidenceWrapper = validateCompletedQwenWrapper(envelope.evidenceReview, {
    inputTarget,
    draftTarget
  });
  const evidenceResult = parseJsonDocument(
    evidenceWrapper.rawOutput,
    "QWEN_REPAIR_INELIGIBLE"
  );
  const evidence = classifyRepairableQwenResult(
    evidenceResult,
    exercises,
    "QWEN_REPAIR_INELIGIBLE"
  );
  if (evidence.failureSignatures.length === 0) {
    throw new Error("QWEN_REPAIR_INELIGIBLE: evidence result has no contract-only defect");
  }

  const failureSignatures = [...evidence.failureSignatures];
  let previousSignature = JSON.stringify(evidence.failureSignatures);
  const repairJobIds = [];
  const qwenJobIds = new Set([evidenceWrapper.jobId]);
  let repairedResult = null;

  for (const [index, attempt] of envelope.repairAttempts.entries()) {
    const repairWrapper = validateCompletedQwenWrapper(attempt, {
      inputTarget,
      draftTarget,
      promptOnly: true
    });
    if (qwenJobIds.has(repairWrapper.jobId)) {
      throw new Error("QWEN_REPAIR_INVALID: job IDs must be unique");
    }
    qwenJobIds.add(repairWrapper.jobId);
    repairJobIds.push(repairWrapper.jobId);
    const candidateResult = parseJsonDocument(
      repairWrapper.rawOutput,
      "QWEN_REPAIR_INVALID"
    );
    const candidate = classifyRepairableQwenResult(
      candidateResult,
      exercises,
      "QWEN_REPAIR_INVALID"
    );
    if (!sameJsonValue(candidate.semantics, evidence.semantics)) {
      throw new Error("QWEN_REPAIR_SEMANTIC_DELTA: repair changed evidence-review meaning");
    }

    if (
      candidateResult.reviewSchemaVersion === 2 &&
      candidate.failureSignatures.length === 0
    ) {
      validateStrictQwenResult(candidateResult, exercises);
      if (index !== envelope.repairAttempts.length - 1) {
        throw new Error("QWEN_REPAIR_INVALID: attempts after a successful repair are not allowed");
      }
      repairedResult = candidateResult;
      break;
    }

    const signature = JSON.stringify(candidate.failureSignatures);
    if (signature === previousSignature) {
      throw new Error(
        `QWEN_REPAIR_REPEATED_FAILURE: ${candidate.failureSignatures.join(", ")}`
      );
    }
    failureSignatures.push(...candidate.failureSignatures);
    previousSignature = signature;
  }

  if (!repairedResult) {
    throw new Error("QWEN_REPAIR_INVALID: final repair must satisfy review schema version 2");
  }

  return {
    jobId: evidenceWrapper.jobId,
    provider: evidenceWrapper.provider ?? "qwen",
    result: repairedResult,
    contractRepair: {
      schemaVersion: 1,
      repairJobIds,
      failureSignatures
    }
  };
}

function parseQwenReviewWrapper(wrapperText, { inputTarget, draftTarget, exercises }) {
  const wrapper = parseJsonDocument(wrapperText, "QWEN_REVIEW_INVALID");
  if (Object.hasOwn(wrapper, "contractRepairSchemaVersion")) {
    return parseContractRepairEnvelope(wrapper, { inputTarget, draftTarget, exercises });
  }

  validateCompletedQwenWrapper(wrapper, { inputTarget, draftTarget });

  const result = parseJsonDocument(wrapper.rawOutput, "QWEN_REVIEW_INVALID");
  validateStrictQwenResult(result, exercises);
  return { jobId: wrapper.jobId, provider: wrapper.provider ?? "qwen", result, contractRepair: null };
}

function storedQwenReviewIsValid(
  reviewRecord,
  { reviewed, reviewedDraftBytes, inputTarget, draftTarget }
) {
  const expectedKeys = [
    "reviewSchemaVersion",
    "jobId",
    "reviewer",
    "verdict",
    "reviewedAt",
    "routineId",
    "videoId",
    "inputPath",
    "inputSha256",
    "draftPath",
    "extractedDraftSha256",
    "reviewedDraftSha256",
    "summary",
    "checks",
    "exerciseChecks",
    "blockedReasons"
  ];
  const hasContractRepair = Object.hasOwn(reviewRecord, "contractRepair");
  if (hasContractRepair) expectedKeys.push("contractRepair");
  const hasSemanticCorrection = Object.hasOwn(reviewRecord, "semanticCorrection");
  if (hasSemanticCorrection) expectedKeys.push("semanticCorrection");
  const hasPreviewAmendment = Object.hasOwn(reviewRecord, "previewAmendment");
  if (hasPreviewAmendment) expectedKeys.push("previewAmendment");
  const hasLeadingExerciseAmendment = Object.hasOwn(
    reviewRecord,
    "leadingExerciseAmendment"
  );
  if (hasLeadingExerciseAmendment) expectedKeys.push("leadingExerciseAmendment");
  const hasGoalCorrection = Object.hasOwn(reviewRecord, "goalCorrection");
  if (hasGoalCorrection) expectedKeys.push("goalCorrection");
  const hashPattern = /^[a-f0-9]{64}$/;
  const exercises = reviewed.blocks.flatMap((block) => block.exercises);
  const contractRepair = reviewRecord.contractRepair;
  const semanticCorrection = reviewRecord.semanticCorrection;
  const previewAmendment = reviewRecord.previewAmendment;
  const leadingExerciseAmendment = reviewRecord.leadingExerciseAmendment;
  const goalCorrection = reviewRecord.goalCorrection;
  if (
    !exactKeys(reviewRecord, expectedKeys) ||
    ![1, 2].includes(reviewRecord.reviewSchemaVersion) ||
    !Object.values(REVIEWERS).some(([, key]) => reviewRecord.reviewer === key) ||
    reviewRecord.verdict !== "approve" ||
    typeof reviewRecord.jobId !== "string" ||
    reviewRecord.jobId.length === 0 ||
    reviewRecord.reviewedAt !== reviewed.review?.reviewedAt ||
    reviewRecord.routineId !== reviewed.id ||
    reviewRecord.videoId !== reviewed.source.videoId ||
    reviewRecord.inputPath !== inputTarget ||
    reviewRecord.draftPath !== draftTarget ||
    !hashPattern.test(reviewRecord.inputSha256) ||
    !hashPattern.test(reviewRecord.extractedDraftSha256) ||
    reviewRecord.reviewedDraftSha256 !== sha256(reviewedDraftBytes) ||
    typeof reviewRecord.summary !== "string" ||
    reviewRecord.summary.length === 0 ||
    !exactKeys(reviewRecord.checks, QWEN_CHECK_NAMES) ||
    QWEN_CHECK_NAMES.some((name) => reviewRecord.checks[name] !== "supported") ||
    !Array.isArray(reviewRecord.blockedReasons) ||
    reviewRecord.blockedReasons.length !== 0 ||
    !Array.isArray(reviewRecord.exerciseChecks) ||
    reviewRecord.exerciseChecks.length !== exercises.length ||
    (hasContractRepair && (
      !exactKeys(contractRepair, ["schemaVersion", "repairJobIds", "failureSignatures"]) ||
      contractRepair.schemaVersion !== 1 ||
      !Array.isArray(contractRepair.repairJobIds) ||
      contractRepair.repairJobIds.length < 1 ||
      contractRepair.repairJobIds.length > 2 ||
      new Set(contractRepair.repairJobIds).size !== contractRepair.repairJobIds.length ||
      contractRepair.repairJobIds.some(
        (jobId) => typeof jobId !== "string" || jobId.length < 1 || jobId.length > 120
      ) ||
      !Array.isArray(contractRepair.failureSignatures) ||
      contractRepair.failureSignatures.length < 1 ||
      contractRepair.failureSignatures.some(
        (signature) => typeof signature !== "string" || signature.length < 1
      )
    )) ||
    (hasSemanticCorrection && (
      !exactKeys(semanticCorrection, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "target",
        "originalReviewJobId",
        "totalQwenCompletions"
      ]) ||
      semanticCorrection.schemaVersion !== 1 ||
      semanticCorrection.kind !== "captured_frame_semantic_correction" ||
      typeof semanticCorrection.auditPath !== "string" ||
      !hashPattern.test(semanticCorrection.auditSha256) ||
      !/^[1-9]\d*-[1-9]\d*$/.test(String(semanticCorrection.target)) ||
      typeof semanticCorrection.originalReviewJobId !== "string" ||
      semanticCorrection.originalReviewJobId.length === 0 ||
      !Number.isInteger(semanticCorrection.totalQwenCompletions) ||
      semanticCorrection.totalQwenCompletions < 2 ||
      semanticCorrection.totalQwenCompletions > 4
    )) ||
    (hasPreviewAmendment && (
      !exactKeys(previewAmendment, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "rejectedPreviewDigest",
        "priorQwenJobIds",
        "targetFour",
        "targetFive",
        "totalQwenCompletions"
      ]) ||
      previewAmendment.schemaVersion !== 1 ||
      previewAmendment.kind !== "rejected_preview_evidence_amendment" ||
      typeof previewAmendment.auditPath !== "string" ||
      !hashPattern.test(String(previewAmendment.auditSha256)) ||
      !hashPattern.test(String(previewAmendment.rejectedPreviewDigest)) ||
      !Array.isArray(previewAmendment.priorQwenJobIds) ||
      previewAmendment.priorQwenJobIds.length !== 3 ||
      new Set(previewAmendment.priorQwenJobIds).size !== 3 ||
      previewAmendment.priorQwenJobIds.some(
        (jobId) => typeof jobId !== "string" || jobId.length === 0 || jobId === reviewRecord.jobId
      ) ||
      previewAmendment.targetFour !== "1-4" ||
      previewAmendment.targetFive !== "1-5" ||
      previewAmendment.totalQwenCompletions !== 4 ||
      hasSemanticCorrection ||
      hasGoalCorrection ||
      hasContractRepair
    )) ||
    (hasLeadingExerciseAmendment && (
      !exactKeys(leadingExerciseAmendment, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "rejectedPreviewDigest",
        "priorQwenJobIds",
        "insertedTarget",
        "shiftedTargets",
        "suppliedImageSha256",
        "totalQwenCompletions"
      ]) ||
      leadingExerciseAmendment.schemaVersion !== 1 ||
      leadingExerciseAmendment.kind !== "rejected_preview_leading_exercise_amendment" ||
      typeof leadingExerciseAmendment.auditPath !== "string" ||
      !hashPattern.test(String(leadingExerciseAmendment.auditSha256)) ||
      !hashPattern.test(String(leadingExerciseAmendment.rejectedPreviewDigest)) ||
      !hashPattern.test(String(leadingExerciseAmendment.suppliedImageSha256)) ||
      !Array.isArray(leadingExerciseAmendment.priorQwenJobIds) ||
      leadingExerciseAmendment.priorQwenJobIds.length !== 1 ||
      typeof leadingExerciseAmendment.priorQwenJobIds[0] !== "string" ||
      leadingExerciseAmendment.priorQwenJobIds[0].length === 0 ||
      leadingExerciseAmendment.priorQwenJobIds[0] === reviewRecord.jobId ||
      leadingExerciseAmendment.insertedTarget !== "1-1" ||
      JSON.stringify(leadingExerciseAmendment.shiftedTargets) !==
        JSON.stringify(["1-1", "1-6"]) ||
      !Number.isInteger(leadingExerciseAmendment.totalQwenCompletions) ||
      leadingExerciseAmendment.totalQwenCompletions < 2 ||
      leadingExerciseAmendment.totalQwenCompletions > 4 ||
      hasSemanticCorrection ||
      hasPreviewAmendment ||
      hasGoalCorrection
    )) ||
    (hasGoalCorrection && (
      !exactKeys(goalCorrection, [
        "schemaVersion",
        "initialReviewJobId",
        "initialReviewSha256",
        "totalQwenCompletions"
      ]) ||
      goalCorrection.schemaVersion !== 1 ||
      typeof goalCorrection.initialReviewJobId !== "string" ||
      goalCorrection.initialReviewJobId.length === 0 ||
      goalCorrection.initialReviewJobId === reviewRecord.jobId ||
      !hashPattern.test(goalCorrection.initialReviewSha256) ||
      goalCorrection.totalQwenCompletions !==
        2 + (contractRepair?.repairJobIds?.length ?? 0) ||
      goalCorrection.totalQwenCompletions > 4 ||
      hasSemanticCorrection
    ))
  ) {
    return false;
  }

  return reviewRecord.exerciseChecks.every((check, index) => {
    const exercise = exercises[index];
    const expectedExerciseKeys = reviewRecord.reviewSchemaVersion === 1
      ? ["order", "name", "status", "evidenceRef", "note"]
      : ["name", "status", "evidenceRef", "note"];
    return (
      exactKeys(check, expectedExerciseKeys) &&
      (reviewRecord.reviewSchemaVersion !== 1 || check.order === exercise.order) &&
      check.name === exercise.name &&
      check.status === "supported" &&
      typeof check.evidenceRef === "string" &&
      check.evidenceRef.length > 0 &&
      typeof check.note === "string" &&
      check.note.length > 0
    );
  });
}

async function readJson(filePath, label) {
  let text;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error) {
    throw new Error(`${label}_READ_FAILED: ${relative(process.cwd(), filePath)} (${error.code ?? "read error"})`);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label}_JSON_INVALID: ${relative(process.cwd(), filePath)}`);
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

async function confinedExistingPath(rootDir, directory, targetPath, code) {
  const base = await realpath(join(rootDir, directory));
  const target = await realpath(resolve(targetPath));
  if (!isInside(base, target) || target === base) {
    throw new Error(`${code}: path must stay under ${directory}/`);
  }
  return target;
}

async function confinedOutputDirectory(rootDir, directory) {
  const root = await realpath(rootDir);
  const outputDirectory = join(root, directory);
  await mkdir(outputDirectory, { recursive: true });
  const resolvedDirectory = await realpath(outputDirectory);
  if (!isInside(root, resolvedDirectory) || resolvedDirectory === root) {
    throw new Error(`OUTPUT_PATH_INVALID: ${directory}/ escaped the workspace`);
  }
  return resolvedDirectory;
}

async function pathExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function approvedSource(registry, routine) {
  if (
    registry?.registryVersion !== 1 ||
    !Array.isArray(registry.sources)
  ) {
    throw new Error("SOURCE_REGISTRY_INVALID: expected registryVersion 1 and sources array");
  }

  const source = registry.sources.find(
    (entry) =>
      entry.platform === "youtube" &&
      entry.videoId === routine.source.videoId &&
      entry.canonicalUrl === canonicalYouTubeUrl(routine.source.videoId)
  );
  if (!source || source.status !== "approved") {
    throw new Error(`SOURCE_NOT_APPROVED: ${routine.source.videoId}`);
  }
  return source;
}

const EXERCISE_MEDIA_ENTRY_KEYS = [
  "status",
  "routineId",
  "videoId",
  "blockOrder",
  "exerciseOrder",
  "assetPath",
  "sha256",
  "approvedBy",
  "approvedAt",
  "evidenceRef"
];
const EXERCISE_MEDIA_HASH = /^[a-f0-9]{64}$/;
const EXERCISE_MEDIA_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EXERCISE_MEDIA_FILENAME = /^[a-z0-9][a-z0-9._-]*\.(?:png|jpe?g|webp)$/;
const EXERCISE_MEDIA_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const EXERCISE_MEDIA_APPROVERS = new Set([
  "Hui",
  "cto under Hui publication delegation"
]);
const EXERCISE_MEDIA_APPROVAL_MODES = new Map([
  ["direct_hui", "Hui"],
  ["delegated_cto", "cto under Hui publication delegation"]
]);

function mediaTarget(entry) {
  return `${entry.routineId}/${entry.blockOrder}/${entry.exerciseOrder}`;
}

function validExerciseMediaEntry(entry) {
  return (
    exactKeys(entry, EXERCISE_MEDIA_ENTRY_KEYS) &&
    entry.status === "approved" &&
    typeof entry.routineId === "string" &&
    typeof entry.videoId === "string" &&
    Number.isInteger(entry.blockOrder) &&
    entry.blockOrder > 0 &&
    Number.isInteger(entry.exerciseOrder) &&
    entry.exerciseOrder > 0 &&
    typeof entry.assetPath === "string" &&
    EXERCISE_MEDIA_HASH.test(entry.sha256) &&
    EXERCISE_MEDIA_APPROVERS.has(entry.approvedBy) &&
    typeof entry.approvedAt === "string" &&
    EXERCISE_MEDIA_DATE.test(entry.approvedAt) &&
    typeof entry.evidenceRef === "string" &&
    entry.evidenceRef.length > 0 &&
    entry.evidenceRef.length <= 200
  );
}

function validExerciseMediaApprovalRegistryEntry(entry) {
  if (!validExerciseMediaEntry(entry)) return false;
  const expectedPrefix = `content/exercise-media-assets/${entry.routineId}/`;
  const filename = entry.assetPath.slice(expectedPrefix.length);
  return (
    entry.assetPath.startsWith(expectedPrefix) &&
    !filename.includes("/") &&
    EXERCISE_MEDIA_FILENAME.test(filename) &&
    EXERCISE_MEDIA_EXTENSIONS.has(extname(entry.assetPath))
  );
}

async function validateExerciseMedia(rootDir, registry, routines) {
  if (registry?.registryVersion !== 2 || !Array.isArray(registry.media)) {
    throw new Error(
      "EXERCISE_MEDIA_REGISTRY_INVALID: expected registryVersion 2 and media array"
    );
  }

  const catalogRoutines = structuredClone(routines);
  const routineById = new Map(catalogRoutines.map((routine) => [routine.id, routine]));
  const seenTargets = new Set();
  const assets = [];

  for (const [index, entry] of registry.media.entries()) {
    if (!validExerciseMediaEntry(entry)) {
      throw new Error(`EXERCISE_MEDIA_ENTRY_INVALID: media[${index}]`);
    }

    const target = mediaTarget(entry);
    if (seenTargets.has(target)) {
      throw new Error(`EXERCISE_MEDIA_DUPLICATE: ${target}`);
    }
    seenTargets.add(target);

    const routine = routineById.get(entry.routineId);
    if (!routine) {
      throw new Error(`EXERCISE_MEDIA_ROUTINE_NOT_FOUND: ${entry.routineId}`);
    }
    if (routine.source.videoId !== entry.videoId) {
      throw new Error(`EXERCISE_MEDIA_SOURCE_MISMATCH: ${entry.routineId}`);
    }

    const block = routine.blocks.find(({ order }) => order === entry.blockOrder);
    if (!block) {
      throw new Error(
        `EXERCISE_MEDIA_BLOCK_NOT_FOUND: ${entry.routineId}/${entry.blockOrder}`
      );
    }
    const exercise = block.exercises.find(({ order }) => order === entry.exerciseOrder);
    if (!exercise) {
      throw new Error(`EXERCISE_MEDIA_EXERCISE_NOT_FOUND: ${target}`);
    }

    const extension = extname(entry.assetPath);
    if (!EXERCISE_MEDIA_EXTENSIONS.has(extension)) {
      throw new Error(`EXERCISE_MEDIA_TYPE_INVALID: ${target}`);
    }
    const expectedPrefix = `content/exercise-media-assets/${entry.routineId}/`;
    const filename = entry.assetPath.slice(expectedPrefix.length);
    if (
      !entry.assetPath.startsWith(expectedPrefix) ||
      filename.includes("/") ||
      !EXERCISE_MEDIA_FILENAME.test(filename)
    ) {
      throw new Error(`EXERCISE_MEDIA_PATH_INVALID: ${target}`);
    }

    let sourcePath;
    try {
      sourcePath = await confinedExistingPath(
        rootDir,
        join("content", "exercise-media-assets", entry.routineId),
        join(rootDir, ...entry.assetPath.split("/")),
        "EXERCISE_MEDIA_PATH_INVALID"
      );
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`EXERCISE_MEDIA_ASSET_READ_FAILED: ${target}`);
      }
      throw new Error(`EXERCISE_MEDIA_PATH_INVALID: ${target}`);
    }

    let bytes;
    try {
      bytes = await readFile(sourcePath);
    } catch {
      throw new Error(`EXERCISE_MEDIA_ASSET_READ_FAILED: ${target}`);
    }
    if (sha256(bytes) !== entry.sha256) {
      throw new Error(`EXERCISE_MEDIA_HASH_MISMATCH: ${target}`);
    }

    const outputFilename = `${entry.blockOrder}-${entry.exerciseOrder}${extension}`;
    const outputRelativePath = join(entry.routineId, outputFilename);
    exercise.demonstrationImage = {
      src: `/media/exercises/${outputRelativePath.split(sep).join("/")}`,
      alt: `Exercise demonstration: ${exercise.name}`
    };
    assets.push({ outputRelativePath, bytes, sha256: entry.sha256 });
  }

  return { routines: catalogRoutines, assets };
}

async function generateExerciseMedia(rootDir, assets) {
  const mediaDirectory = await confinedOutputDirectory(rootDir, join("public", "media"));
  const targetDirectory = join(mediaDirectory, "exercises");
  const stagingDirectory = await mkdtemp(join(mediaDirectory, ".exercise-media-"));

  try {
    for (const asset of assets) {
      const outputPath = join(stagingDirectory, asset.outputRelativePath);
      await mkdir(join(outputPath, ".."), { recursive: true });
      await writeFile(outputPath, asset.bytes, { flag: "wx" });
      const written = await readFile(outputPath);
      if (sha256(written) !== asset.sha256) {
        throw new Error(`EXERCISE_MEDIA_WRITE_VERIFY_FAILED: ${asset.outputRelativePath}`);
      }
    }
    await rm(targetDirectory, { recursive: true, force: true });
    if (assets.length > 0) {
      await rename(stagingDirectory, targetDirectory);
    }
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true });
  }
}

function validateVocabulary(vocabulary, routine) {
  const checks = [
    ["workoutTypes", [routine.workoutType]],
    ["goals", routine.goals],
    ["muscleGroups", routine.muscleGroups],
    ["equipment", routine.equipment]
  ];

  if (vocabulary?.vocabularyVersion !== 1) {
    throw new Error("VOCABULARY_INVALID: expected vocabularyVersion 1");
  }

  for (const [category, values] of checks) {
    const allowed = new Set(vocabulary[category]);
    for (const value of values) {
      if (!allowed.has(value)) {
        throw new Error(`VOCABULARY_UNKNOWN: ${category}.${value}`);
      }
    }
  }
}

async function writeAndVerify(filePath, value, { replace = false } = {}) {
  const bytes = stableJsonStringify(value);
  await writeFile(filePath, bytes, { encoding: "utf8", flag: replace ? "w" : "wx" });
  const savedBytes = await readFile(filePath, "utf8");
  if (savedBytes !== bytes) {
    throw new Error(`WRITE_VERIFY_FAILED: ${filePath}`);
  }
  return { bytes: Buffer.byteLength(savedBytes), sha256: sha256(savedBytes) };
}

const SOURCE_APPROVAL_KEYS = [
  "allowMultipleRoutines",
  "approvedAt",
  "approvedBy",
  "canonicalUrl",
  "evidenceRef",
  "platform",
  "status",
  "videoId"
];
const SOURCE_APPROVAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_APPROVAL_EVIDENCE_REF = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;
const SOURCE_APPROVAL_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function sourceApprovalDate(clock) {
  const date = clock();
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("SOURCE_APPROVAL_CLOCK_INVALID: clock must return a valid Date");
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validStoredSourceApproval(entry) {
  if (!entry || Array.isArray(entry) || typeof entry !== "object") return false;
  const keys = Object.keys(entry);
  const allowedKeys = new Set([...SOURCE_APPROVAL_KEYS, "approvalBasis"]);
  if (keys.some((key) => !allowedKeys.has(key))) return false;
  if (SOURCE_APPROVAL_KEYS.some((key) => !keys.includes(key))) return false;
  return (
    entry.platform === "youtube" &&
    SOURCE_APPROVAL_VIDEO_ID.test(entry.videoId) &&
    entry.canonicalUrl === canonicalYouTubeUrl(entry.videoId) &&
    typeof entry.status === "string" &&
    entry.status.length > 0 &&
    typeof entry.approvedBy === "string" &&
    entry.approvedBy.length > 0 &&
    SOURCE_APPROVAL_DATE.test(entry.approvedAt) &&
    typeof entry.evidenceRef === "string" &&
    entry.evidenceRef.length > 0 &&
    entry.evidenceRef.length <= 200 &&
    typeof entry.allowMultipleRoutines === "boolean" &&
    (entry.approvalBasis === undefined || typeof entry.approvalBasis === "string")
  );
}

function exactSourceApproval(entry, expected) {
  return (
    exactKeys(entry, SOURCE_APPROVAL_KEYS) &&
    entry.platform === expected.platform &&
    entry.videoId === expected.videoId &&
    entry.canonicalUrl === expected.canonicalUrl &&
    entry.status === expected.status &&
    entry.approvedBy === expected.approvedBy &&
    SOURCE_APPROVAL_DATE.test(entry.approvedAt) &&
    entry.evidenceRef === expected.evidenceRef &&
    entry.allowMultipleRoutines === expected.allowMultipleRoutines
  );
}

function validateSourceRegistryForApproval(registry, targetVideoId) {
  if (registry?.registryVersion !== 1 || !Array.isArray(registry.sources)) {
    throw new Error("SOURCE_REGISTRY_INVALID: expected registryVersion 1 and sources array");
  }

  const identities = new Set();
  for (const entry of registry.sources) {
    if (entry?.videoId === targetVideoId && !validStoredSourceApproval(entry)) {
      throw new Error(`SOURCE_APPROVAL_CONFLICT: ${targetVideoId}`);
    }
    if (!validStoredSourceApproval(entry)) {
      throw new Error("SOURCE_REGISTRY_INVALID: invalid source approval entry");
    }
    const identity = `${entry.platform}:${entry.videoId}`;
    if (identities.has(identity)) {
      throw new Error(`SOURCE_APPROVAL_CONFLICT: ${entry.videoId}`);
    }
    identities.add(identity);
  }
}

function validateSourceApprovalOptions(options) {
  const forbiddenAuthority = ["approvedBy", "approvedAt", "allowMultipleRoutines"];
  if (forbiddenAuthority.some((key) => Object.hasOwn(options, key))) {
    throw new Error("SOURCE_APPROVAL_AUTHORITY_FORBIDDEN: approver, date, and multiplicity are derived internally");
  }
  if (Object.hasOwn(options, "replace")) {
    throw new Error("SOURCE_APPROVAL_REPLACEMENT_FORBIDDEN: replacement is not supported");
  }
  const allowed = new Set(["rootDir", "url", "evidenceRef", "clock"]);
  if (Object.keys(options).some((key) => !allowed.has(key))) {
    throw new Error("SOURCE_APPROVAL_USAGE: url and evidenceRef are required");
  }
  if (!SOURCE_APPROVAL_EVIDENCE_REF.test(options.evidenceRef ?? "")) {
    throw new Error(
      "SOURCE_APPROVAL_EVIDENCE_REF_INVALID: use 1 to 200 opaque letters, digits, dots, colons, underscores, or hyphens"
    );
  }
}

export async function approveSource(options = {}) {
  validateSourceApprovalOptions(options);
  const {
    rootDir = process.cwd(),
    url,
    evidenceRef,
    clock = () => new Date()
  } = options;
  const { videoId, canonicalUrl } = parseYouTubeUrl(url);
  const contentDirectory = await confinedOutputDirectory(rootDir, "content");
  const registryPath = join(contentDirectory, "sources.json");
  const relativePath = "content/sources.json";
  const lockPath = join(contentDirectory, ".source-approval.lock");

  try {
    await mkdir(lockPath);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error("SOURCE_APPROVAL_BUSY: another source approval is in progress");
    }
    throw error;
  }

  try {
    let originalBytes;
    try {
      originalBytes = await readFile(registryPath, "utf8");
    } catch (error) {
      throw new Error(`SOURCE_REGISTRY_READ_FAILED: ${relativePath} (${error.code ?? "read error"})`);
    }

    let registry;
    try {
      registry = JSON.parse(originalBytes);
    } catch {
      throw new Error(`SOURCE_REGISTRY_INVALID: ${relativePath} must contain valid JSON`);
    }
    validateSourceRegistryForApproval(registry, videoId);

    const expected = {
      allowMultipleRoutines: false,
      approvedBy: "Hui",
      canonicalUrl,
      evidenceRef,
      platform: "youtube",
      status: "approved",
      videoId
    };
    const existing = registry.sources.find((entry) => entry.videoId === videoId);
    if (existing) {
      if (!exactSourceApproval(existing, expected)) {
        throw new Error(`SOURCE_APPROVAL_CONFLICT: ${videoId}`);
      }
      return {
        status: "approved",
        result: "unchanged",
        videoId,
        relativePath,
        bytes: Buffer.byteLength(originalBytes),
        sha256: sha256(originalBytes)
      };
    }

    const nextEntry = {
      ...expected,
      approvedAt: sourceApprovalDate(clock)
    };
    const sources = [...registry.sources, nextEntry].sort((left, right) =>
      left.platform.localeCompare(right.platform, "en") ||
      left.videoId.localeCompare(right.videoId, "en") ||
      left.canonicalUrl.localeCompare(right.canonicalUrl, "en")
    );
    const savedBytes = stableJsonStringify({ registryVersion: 1, sources });
    const stagingDirectory = await mkdtemp(join(contentDirectory, ".source-approval-"));
    try {
      const stagedPath = join(stagingDirectory, "sources.json");
      await writeFile(stagedPath, savedBytes, { encoding: "utf8", flag: "wx" });
      if (await readFile(stagedPath, "utf8") !== savedBytes) {
        throw new Error(`SOURCE_APPROVAL_WRITE_VERIFY_FAILED: ${relativePath}`);
      }
      await rename(stagedPath, registryPath);
      const reread = await readFile(registryPath, "utf8");
      if (reread !== savedBytes) {
        throw new Error(`SOURCE_APPROVAL_WRITE_VERIFY_FAILED: ${relativePath}`);
      }
    } finally {
      await rm(stagingDirectory, { recursive: true, force: true });
    }

    return {
      status: "approved",
      result: "created",
      videoId,
      relativePath,
      bytes: Buffer.byteLength(savedBytes),
      sha256: sha256(savedBytes)
    };
  } finally {
    await rm(lockPath, { recursive: true, force: true });
  }
}

export async function importDraft({ rootDir = process.cwd(), inputText, replace = false }) {
  const envelope = parseExtractionEnvelope(inputText);
  if (envelope.status !== "READY_FOR_REVIEW") {
    throw new Error("IMPORT_BLOCKED: status must be READY_FOR_REVIEW");
  }

  const candidate = validateRoutine(envelope.candidate);
  if (candidate.status !== "draft") {
    throw new Error("IMPORT_BLOCKED: candidate status must be draft");
  }

  const outputDirectory = await confinedOutputDirectory(rootDir, join("data", "drafts"));
  const filename = `${candidate.source.videoId}--${candidate.id}.json`;
  const outputPath = join(outputDirectory, filename);
  const relativePath = join("data", "drafts", filename);
  const existed = await pathExists(outputPath);

  if (existed && !replace) throw new Error(`DRAFT_EXISTS: ${relativePath}`);

  try {
    const verification = await writeAndVerify(outputPath, candidate, { replace });
    return { relativePath, replaced: existed, ...verification };
  } catch (error) {
    if (error.code === "EEXIST") throw new Error(`DRAFT_EXISTS: ${relativePath}`);
    throw error;
  }
}

export async function acceptQwenReview({
  rootDir = process.cwd(),
  draftPath,
  inputPath,
  semanticCorrectionPath = null,
  previewAmendmentPath = null,
  leadingExerciseAmendmentPath = null,
  goalCorrectionWrapperText = null,
  wrapperText,
  reviewedAt = new Date().toISOString()
}) {
  if (!draftPath || !inputPath || !wrapperText) {
    throw new Error("QWEN_REVIEW_USAGE: draftPath, inputPath, and wrapperText are required");
  }

  const confinedDraft = await confinedExistingPath(
    rootDir,
    join("data", "drafts"),
    draftPath,
    "DRAFT_PATH_INVALID"
  );
  const confinedInput = await confinedExistingPath(
    rootDir,
    "private-inputs",
    inputPath,
    "INPUT_PATH_INVALID"
  );
  const extractedDraftBytes = await readFile(confinedDraft);
  const candidate = await readJson(confinedDraft, "DRAFT");
  validateRoutine(candidate);
  if (candidate.status !== "draft" || candidate.review !== null) {
    throw new Error("QWEN_REVIEW_BLOCKED: routine must be an unreviewed draft");
  }
  if (candidate.contentAuthority.mode !== "source_evidenced") {
    throw new Error("QWEN_REVIEW_BLOCKED: routine must use source_evidenced authority");
  }

  const expectedName = `${candidate.source.videoId}--${candidate.id}.json`;
  if (basename(confinedDraft) !== expectedName) {
    throw new Error(`DRAFT_PATH_INVALID: expected data/drafts/${expectedName}`);
  }

  const inputBytes = await readFile(confinedInput);
  const inputSha256 = sha256(inputBytes);
  if (inputSha256 !== candidate.provenance.inputSha256) {
    throw new Error(
      "INPUT_HASH_MISMATCH: provenance.inputSha256 does not match the supplied authorized input"
    );
  }

  const resolvedRoot = await realpath(rootDir);
  const inputTarget = workspaceRelativePath(resolvedRoot, confinedInput);
  const draftTarget = workspaceRelativePath(resolvedRoot, confinedDraft);
  await verifyGrokReviewJobs(resolvedRoot, parseJsonDocument(wrapperText, "REVIEW_INVALID"), {
    inputTarget, draftTarget, inputSha256, draftSha256: sha256(extractedDraftBytes)
  });
  if (goalCorrectionWrapperText) await verifyGrokReviewJobs(resolvedRoot,
    parseJsonDocument(goalCorrectionWrapperText, "REVIEW_INVALID"), { inputTarget, draftTarget, inputSha256 });
  const isCorrectionInput = inputTarget.startsWith(
    "private-inputs/captured-frame-semantic-corrections/"
  );
  const isPreviewAmendmentInput = inputTarget.startsWith(
    "private-inputs/rejected-preview-evidence-amendments/"
  );
  const isLeadingExerciseAmendmentInput = inputTarget.startsWith(
    "private-inputs/rejected-preview-leading-exercise-amendments/"
  );
  if (isCorrectionInput && !semanticCorrectionPath) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_REQUIRED");
  }
  if (isPreviewAmendmentInput && !previewAmendmentPath) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_REQUIRED");
  }
  if (isLeadingExerciseAmendmentInput && !leadingExerciseAmendmentPath) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_REQUIRED");
  }
  if ([
    semanticCorrectionPath,
    previewAmendmentPath,
    leadingExerciseAmendmentPath
  ].filter(Boolean).length > 1) {
    throw new Error("QWEN_REVIEW_CORRECTION_CONFLICT");
  }
  const correction = semanticCorrectionPath
    ? await readPreparedCapturedFrameSemanticCorrection({
        rootDir: resolvedRoot,
        correctionPath: semanticCorrectionPath,
        inputPath: confinedInput,
        inputBytes,
        draftPath: confinedDraft,
        draftBytes: extractedDraftBytes,
        candidate
      })
    : null;
  const previewAmendment = previewAmendmentPath
    ? await readPreparedRejectedPreviewEvidenceAmendment({
        rootDir: resolvedRoot,
        amendmentPath: previewAmendmentPath,
        inputPath: confinedInput,
        inputBytes,
        draftPath: confinedDraft,
        draftBytes: extractedDraftBytes,
        candidate
      })
    : null;
  const leadingExerciseAmendment = leadingExerciseAmendmentPath
    ? await readPreparedRejectedPreviewLeadingExerciseAmendment({
        rootDir: resolvedRoot,
        amendmentPath: leadingExerciseAmendmentPath,
        inputPath: confinedInput,
        inputBytes,
        draftPath: confinedDraft,
        draftBytes: extractedDraftBytes,
        candidate
      })
    : null;
  const exercises = candidate.blocks.flatMap((block) => block.exercises);
  const goalCorrection = goalCorrectionWrapperText
    ? parseGoalOnlyCorrectionWrapper(goalCorrectionWrapperText, {
        inputTarget,
        draftTarget,
        exercises
      })
    : null;
  if ((correction || previewAmendment || leadingExerciseAmendment) && goalCorrection) {
    throw new Error("QWEN_REVIEW_CORRECTION_CONFLICT");
  }
  const { jobId, provider, result, contractRepair } = parseQwenReviewWrapper(wrapperText, {
    inputTarget,
    draftTarget,
    exercises
  });
  if (previewAmendment && contractRepair) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_REPAIR_FORBIDDEN");
  }
  const currentQwenJobIds = [jobId, ...(contractRepair?.repairJobIds ?? [])];
  if (goalCorrection && currentQwenJobIds.includes(goalCorrection.initialReviewJobId)) {
    throw new Error("QWEN_GOAL_CORRECTION_INVALID: initial and final jobs must differ");
  }
  if (
    correction &&
    currentQwenJobIds.some((currentJobId) =>
      correction.originalQwenJobIds.includes(currentJobId)
    )
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_JOB_REUSED");
  }
  if (
    previewAmendment &&
    previewAmendment.priorQwenJobIds.includes(jobId)
  ) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_JOB_REUSED");
  }
  if (
    leadingExerciseAmendment &&
    currentQwenJobIds.some((currentJobId) =>
      leadingExerciseAmendment.priorQwenJobIds.includes(currentJobId)
    )
  ) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_JOB_REUSED");
  }
  const currentQwenCompletions =
    1 + (goalCorrection ? 1 : 0) + (contractRepair?.repairJobIds.length ?? 0);
  const totalQwenCompletions =
    (correction?.priorQwenCompletionCount ??
      previewAmendment?.priorQwenCompletionCount ??
      leadingExerciseAmendment?.priorQwenCompletionCount ?? 0) + currentQwenCompletions;
  if (
    (correction || goalCorrection || previewAmendment || leadingExerciseAmendment) &&
    totalQwenCompletions > 4
  ) {
    throw new Error("QWEN_REVIEW_COMPLETION_LIMIT");
  }
  if (previewAmendment && totalQwenCompletions !== 4) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_COMPLETION_INVALID");
  }

  const reviewed = structuredClone(candidate);
  reviewed.status = "reviewed";
  reviewed.review = {
    reviewedBy: REVIEWERS[provider][0],
    reviewedAt,
    reviewKind: "source_evidence",
    sourceMatch: "verified",
    availabilityWarningAcknowledged:
      reviewed.source.availability === "embedding_disabled",
    notes: `${provider === "grok" ? "Grok" : "Qwen"} evidence review ${jobId} approved this draft against the authorized input.`
  };
  validateRoutine(reviewed);

  const reviewedDraftBytes = stableJsonStringify(reviewed);
  const reviewRecord = {
    reviewSchemaVersion: result.reviewSchemaVersion,
    jobId,
    reviewer: REVIEWERS[provider][1],
    verdict: "approve",
    reviewedAt,
    routineId: reviewed.id,
    videoId: reviewed.source.videoId,
    inputPath: inputTarget,
    inputSha256,
    draftPath: draftTarget,
    extractedDraftSha256: sha256(extractedDraftBytes),
    reviewedDraftSha256: sha256(reviewedDraftBytes),
    summary: result.summary,
    checks: result.checks,
    exerciseChecks: result.exerciseChecks,
    blockedReasons: result.blockedReasons,
    ...(contractRepair ? { contractRepair } : {}),
    ...(goalCorrection ? {
      goalCorrection: {
        schemaVersion: 1,
        ...goalCorrection,
        totalQwenCompletions
      }
    } : {}),
    ...(correction ? {
      semanticCorrection: {
        schemaVersion: 1,
        kind: "captured_frame_semantic_correction",
        auditPath: correction.auditRelativePath,
        auditSha256: correction.auditSha256,
        target: correction.target,
        originalReviewJobId: correction.originalReviewJobId,
        totalQwenCompletions
      }
    } : {}),
    ...(previewAmendment ? {
      previewAmendment: {
        schemaVersion: 1,
        kind: "rejected_preview_evidence_amendment",
        auditPath: previewAmendment.auditRelativePath,
        auditSha256: previewAmendment.auditSha256,
        rejectedPreviewDigest: previewAmendment.rejectedPreviewDigest,
        priorQwenJobIds: previewAmendment.priorQwenJobIds,
        targetFour: previewAmendment.targetFour,
        targetFive: previewAmendment.targetFive,
        totalQwenCompletions
      }
    } : {}),
    ...(leadingExerciseAmendment ? {
      leadingExerciseAmendment: {
        schemaVersion: 1,
        kind: "rejected_preview_leading_exercise_amendment",
        auditPath: leadingExerciseAmendment.auditRelativePath,
        auditSha256: leadingExerciseAmendment.auditSha256,
        rejectedPreviewDigest: leadingExerciseAmendment.rejectedPreviewDigest,
        priorQwenJobIds: leadingExerciseAmendment.priorQwenJobIds,
        insertedTarget: leadingExerciseAmendment.insertedTarget,
        shiftedTargets: leadingExerciseAmendment.shiftedTargets,
        suppliedImageSha256: leadingExerciseAmendment.suppliedImageSha256,
        totalQwenCompletions
      }
    } : {})
  };

  const reviewDirectory = await confinedOutputDirectory(rootDir, join("data", "reviews"));
  const reviewPath = join(reviewDirectory, expectedName);
  const reviewRelativePath = join("data", "reviews", expectedName);
  if (await pathExists(reviewPath)) throw new Error(`QWEN_REVIEW_EXISTS: ${reviewRelativePath}`);

  let reviewVerification;
  try {
    reviewVerification = await writeAndVerify(reviewPath, reviewRecord);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(`QWEN_REVIEW_EXISTS: ${reviewRelativePath}`);
    }
    throw error;
  }
  try {
    await writeAndVerify(confinedDraft, reviewed, { replace: true });
  } catch (error) {
    const rollbackErrors = [];
    try {
      await writeFile(confinedDraft, extractedDraftBytes, { flag: "w" });
      const restoredDraftBytes = await readFile(confinedDraft);
      if (!restoredDraftBytes.equals(extractedDraftBytes)) {
        throw new Error(`DRAFT_ROLLBACK_VERIFY_FAILED: ${draftTarget}`);
      }
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    try {
      await rm(reviewPath, { force: true });
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    if (rollbackErrors.length > 0) {
      throw new AggregateError(
        [error, ...rollbackErrors],
        `QWEN_REVIEW_ROLLBACK_FAILED: ${reviewRelativePath}`
      );
    }

    throw error;
  }

  return {
    draftRelativePath: draftTarget,
    reviewRelativePath,
    reviewedDraftSha256: reviewRecord.reviewedDraftSha256,
    reviewSha256: reviewVerification.sha256
  };
}

export async function verifyReviewedSourceDraft({
  rootDir = process.cwd(),
  draftPath,
  inputPath,
  reviewPath
}) {
  if (!draftPath || !inputPath || !reviewPath) {
    throw new Error("PROMOTION_USAGE: draftPath, inputPath, and reviewPath are required");
  }

  const confinedDraft = await confinedExistingPath(
    rootDir,
    join("data", "drafts"),
    draftPath,
    "DRAFT_PATH_INVALID"
  );
  const confinedInput = await confinedExistingPath(
    rootDir,
    "private-inputs",
    inputPath,
    "INPUT_PATH_INVALID"
  );
  const confinedReview = await confinedExistingPath(
    rootDir,
    join("data", "reviews"),
    reviewPath,
    "REVIEW_PATH_INVALID"
  );
  const reviewedDraftBytes = await readFile(confinedDraft);
  const reviewed = await readJson(confinedDraft, "DRAFT");
  const reviewRecord = await readJson(confinedReview, "QWEN_REVIEW");
  validateRoutine(reviewed);

  if (reviewed.status !== "reviewed") {
    throw new Error("PROMOTION_BLOCKED: draft status must be reviewed");
  }
  const expectedDraftName = `${reviewed.source.videoId}--${reviewed.id}.json`;
  if (basename(confinedDraft) !== expectedDraftName) {
    throw new Error(`DRAFT_PATH_INVALID: expected data/drafts/${expectedDraftName}`);
  }
  if (basename(confinedReview) !== expectedDraftName) {
    throw new Error(`REVIEW_PATH_INVALID: expected data/reviews/${expectedDraftName}`);
  }
  const resolvedRoot = await realpath(rootDir);
  if (
    !storedQwenReviewIsValid(reviewRecord, {
      reviewed,
      reviewedDraftBytes,
      inputTarget: workspaceRelativePath(resolvedRoot, confinedInput),
      draftTarget: workspaceRelativePath(resolvedRoot, confinedDraft)
    }) ||
    reviewed.review?.reviewedBy !== Object.values(REVIEWERS).find(([, key]) => key === reviewRecord.reviewer)?.[0] ||
    typeof reviewed.review.notes !== "string" ||
    !reviewed.review.notes.includes(reviewRecord.jobId)
  ) {
    throw new Error(
      "PROMOTION_BLOCKED: draft must match its completed evidence approval record"
    );
  }

  const inputBytes = await readFile(confinedInput);
  const inputSha256 = sha256(inputBytes);
  if (
    inputSha256 !== reviewed.provenance.inputSha256 ||
    inputSha256 !== reviewRecord.inputSha256
  ) {
    throw new Error(
      "INPUT_HASH_MISMATCH: draft and review must match the supplied authorized input"
    );
  }
  if (
    reviewed.provenance.inputType === "manual_observation" &&
    !/(?:\d{1,2}:)?\d{2}:\d{2}/.test(inputBytes.toString("utf8"))
  ) {
    throw new Error("PROMOTION_BLOCKED: manual_observation requires timestamped reviewer notes");
  }

  const registry = await readJson(join(rootDir, "content", "sources.json"), "SOURCE_REGISTRY");
  approvedSource(registry, reviewed);

  return { routine: reviewed, reviewRecord };
}

export async function promoteRoutine(options) {
  const { rootDir = process.cwd() } = options;
  const { routine: reviewed } = await verifyReviewedSourceDraft(options);

  const published = structuredClone(reviewed);
  published.status = "published";
  validateRoutine(published, { publication: true });

  const outputDirectory = await confinedOutputDirectory(rootDir, join("data", "routines"));
  const outputPath = join(outputDirectory, `${published.id}.json`);
  const relativePath = join("data", "routines", `${published.id}.json`);
  if (await pathExists(outputPath)) throw new Error(`PUBLISHED_EXISTS: ${relativePath}`);

  let verification;
  try {
    verification = await writeAndVerify(outputPath, published);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(`PUBLISHED_EXISTS: ${relativePath}`);
    }
    throw error;
  }
  const reread = await readJson(outputPath, "PUBLISHED");
  if (stableJsonStringify(reread) !== stableJsonStringify(published)) {
    throw new Error(`WRITE_VERIFY_FAILED: ${relativePath}`);
  }

  return { relativePath, ...verification };
}

export async function validateRepository({ rootDir = process.cwd(), requirePolicy = false } = {}) {
  const routinesDirectory = join(rootDir, "data", "routines");
  const registry = await readJson(join(rootDir, "content", "sources.json"), "SOURCE_REGISTRY");
  const exerciseMediaRegistry = await readJson(
    join(rootDir, "content", "exercise-media.json"),
    "EXERCISE_MEDIA_REGISTRY"
  );
  const vocabulary = await readJson(join(rootDir, "content", "vocabularies.json"), "VOCABULARY");
  const policy = await readJson(join(rootDir, "content", "catalog-policy.json"), "CATALOG_POLICY");
  let filenames;
  try {
    filenames = (await readdir(routinesDirectory))
      .filter((filename) => filename.endsWith(".json"))
      .sort();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    filenames = [];
  }

  const routines = [];
  const ids = new Set();
  const videoIds = new Map();
  const filenameMismatches = [];
  for (const filename of filenames) {
    const filePath = join(routinesDirectory, filename);
    let routine;
    try {
      routine = await readJson(filePath, "ROUTINE");
      validateRoutine(routine, { publication: true });
    } catch (error) {
      throw new Error(`ROUTINE_INVALID: data/routines/${filename}: ${error.message}`);
    }

    if (filename !== `${routine.id}.json`) filenameMismatches.push({ filename, id: routine.id });
    if (ids.has(routine.id)) throw new Error(`DUPLICATE_ROUTINE_ID: ${routine.id}`);
    ids.add(routine.id);

    const source = approvedSource(registry, routine);
    if (videoIds.has(routine.source.videoId) && source.allowMultipleRoutines !== true) {
      throw new Error(`DUPLICATE_VIDEO_ID: ${routine.source.videoId}`);
    }
    videoIds.set(routine.source.videoId, routine.id);
    validateVocabulary(vocabulary, routine);
    routines.push(routine);
  }

  if (filenameMismatches.length > 0) {
    const { filename, id } = filenameMismatches[0];
    throw new Error(`ROUTINE_FILENAME_MISMATCH: data/routines/${filename} must be ${id}.json`);
  }

  routines.sort((left, right) => {
    const leftTitle = left.title.toLocaleLowerCase("en");
    const rightTitle = right.title.toLocaleLowerCase("en");
    if (leftTitle < rightTitle) return -1;
    if (leftTitle > rightTitle) return 1;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });

  const exerciseMedia = await validateExerciseMedia(rootDir, exerciseMediaRegistry, routines);
  const illustrations = await prepareIllustrationCatalog({ rootDir, routines: exerciseMedia.routines });

  if (requirePolicy) {
    if (policy.status !== "confirmed" || !Number.isInteger(policy.targetPublishedRoutines)) {
      throw new Error("CATALOG_POLICY_UNCONFIRMED: launch target is not confirmed");
    }
    if (routines.length < policy.targetPublishedRoutines) {
      throw new Error(
        `CATALOG_POLICY_SHORTFALL: expected ${policy.targetPublishedRoutines}, found ${routines.length}`
      );
    }
  }

  return {
    routines,
    exerciseMedia,
    illustrations,
    report: {
      routineCount: routines.length,
      formats: [...new Set(routines.flatMap((routine) => routine.blocks.map((block) => block.format)))].sort(),
      policyStatus: policy.status
    }
  };
}

const EXERCISE_MEDIA_APPROVAL_KEYS = [
  "routineId",
  "approvedAt",
  "evidenceRef",
  "approvalMode",
  "images",
  "replaceTargets"
];
const EXERCISE_MEDIA_APPROVAL_IMAGE_KEYS = [
  "blockOrder",
  "exerciseOrder",
  "sourcePath",
  "sha256"
];
const EXERCISE_MEDIA_ROUTINE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXERCISE_MEDIA_REPLACE_TARGET = /^([1-9]\d*)-([1-9]\d*)$/;

function approvalTarget(blockOrder, exerciseOrder) {
  return `${blockOrder}-${exerciseOrder}`;
}

function validExerciseMediaApprovalRequest(request) {
  return (
    exactKeys(request, EXERCISE_MEDIA_APPROVAL_KEYS) &&
    typeof request.routineId === "string" &&
    EXERCISE_MEDIA_ROUTINE_ID.test(request.routineId) &&
    typeof request.approvedAt === "string" &&
    EXERCISE_MEDIA_DATE.test(request.approvedAt) &&
    typeof request.evidenceRef === "string" &&
    request.evidenceRef.length > 0 &&
    request.evidenceRef.length <= 200 &&
    EXERCISE_MEDIA_APPROVAL_MODES.has(request.approvalMode) &&
    Array.isArray(request.images) &&
    request.images.length > 0 &&
    Array.isArray(request.replaceTargets)
  );
}

async function readApprovalSource(rootDir, routineId, image, target) {
  const fullTarget = `${routineId}/${target.replace("-", "/")}`;
  const candidatePrefix = `private-inputs/exercise-media-candidates/${routineId}/`;
  const approvedPrefix = `content/exercise-media-assets/${routineId}/`;
  const prefix = image.sourcePath.startsWith(candidatePrefix)
    ? candidatePrefix
    : image.sourcePath.startsWith(approvedPrefix)
      ? approvedPrefix
      : null;
  const filename = prefix ? image.sourcePath.slice(prefix.length) : "";
  if (
    !prefix ||
    filename.includes("/") ||
    !EXERCISE_MEDIA_FILENAME.test(filename)
  ) {
    throw new Error(`EXERCISE_MEDIA_APPROVAL_PATH_INVALID: ${fullTarget}`);
  }

  let sourcePath;
  try {
    sourcePath = await confinedExistingPath(
      rootDir,
      prefix.slice(0, -1),
      join(rootDir, ...image.sourcePath.split("/")),
      "EXERCISE_MEDIA_APPROVAL_PATH_INVALID"
    );
  } catch {
    throw new Error(`EXERCISE_MEDIA_APPROVAL_PATH_INVALID: ${fullTarget}`);
  }
  const bytes = await readFile(sourcePath);
  if (sha256(bytes) !== image.sha256) {
    throw new Error(`EXERCISE_MEDIA_APPROVAL_HASH_MISMATCH: ${fullTarget}`);
  }
  return { bytes, extension: extname(filename) };
}

async function rollbackExerciseMediaInstallations(installations, renameFile) {
  const failures = [];
  for (const installation of [...installations].reverse()) {
    try {
      if (installation.installed && await pathExists(installation.destinationPath)) {
        await rm(installation.destinationPath, { force: true });
      }
      if (installation.backupPath && await pathExists(installation.backupPath)) {
        await renameFile(installation.backupPath, installation.destinationPath);
      }
      if (
        installation.retiredBackupPath &&
        await pathExists(installation.retiredBackupPath)
      ) {
        await renameFile(installation.retiredBackupPath, installation.retiredPath);
      }
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "exercise media asset rollback failed");
  }
}

async function approveExerciseMediaUnlocked({
  rootDir,
  request,
  renameFile,
  approvedBy,
  contentDirectory,
  routineOverride = null,
  dryRun = false
}) {
  const routinePath = join(rootDir, "data", "routines", `${request.routineId}.json`);
  const routine = routineOverride ?? await readJson(routinePath, "ROUTINE");
  validateRoutine(routine, { publication: true });
  if (routine.id !== request.routineId) {
    throw new Error(`EXERCISE_MEDIA_APPROVAL_ROUTINE_MISMATCH: ${request.routineId}`);
  }

  const registryPath = join(rootDir, "content", "exercise-media.json");
  const registry = await readJson(registryPath, "EXERCISE_MEDIA_REGISTRY");
  if (registry?.registryVersion !== 2 || !Array.isArray(registry.media)) {
    throw new Error(
      "EXERCISE_MEDIA_REGISTRY_INVALID: expected registryVersion 2 and media array"
    );
  }
  const seenRegistryTargets = new Set();
  for (const [index, entry] of registry.media.entries()) {
    if (!validExerciseMediaApprovalRegistryEntry(entry)) {
      throw new Error(`EXERCISE_MEDIA_ENTRY_INVALID: media[${index}]`);
    }
    const target = mediaTarget(entry);
    if (seenRegistryTargets.has(target)) {
      throw new Error(`EXERCISE_MEDIA_DUPLICATE: ${target}`);
    }
    seenRegistryTargets.add(target);
  }

  const seenRequestTargets = new Set();
  const prepared = [];
  for (const [index, image] of request.images.entries()) {
    if (
      !exactKeys(image, EXERCISE_MEDIA_APPROVAL_IMAGE_KEYS) ||
      !Number.isInteger(image.blockOrder) ||
      image.blockOrder < 1 ||
      !Number.isInteger(image.exerciseOrder) ||
      image.exerciseOrder < 1 ||
      typeof image.sourcePath !== "string" ||
      !EXERCISE_MEDIA_HASH.test(image.sha256)
    ) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_IMAGE_INVALID: images[${index}]`);
    }

    const orderedTarget = approvalTarget(image.blockOrder, image.exerciseOrder);
    const fullTarget = `${request.routineId}/${image.blockOrder}/${image.exerciseOrder}`;
    if (seenRequestTargets.has(orderedTarget)) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_DUPLICATE: ${fullTarget}`);
    }
    seenRequestTargets.add(orderedTarget);

    const block = routine.blocks.find(({ order }) => order === image.blockOrder);
    const exercise = block?.exercises.find(({ order }) => order === image.exerciseOrder);
    if (!exercise) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_TARGET_NOT_FOUND: ${fullTarget}`);
    }

    const source = await readApprovalSource(rootDir, request.routineId, image, orderedTarget);
    prepared.push({ ...image, ...source, orderedTarget, fullTarget });
  }

  const replaceTargets = new Set();
  for (const target of request.replaceTargets) {
    if (
      typeof target !== "string" ||
      !EXERCISE_MEDIA_REPLACE_TARGET.test(target) ||
      replaceTargets.has(target) ||
      !seenRequestTargets.has(target)
    ) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_REPLACE_INVALID: ${target}`);
    }
    replaceTargets.add(target);
  }

  const existingByTarget = new Map(
    registry.media.map((entry) => [mediaTarget(entry), entry])
  );
  const replacementFullTargets = new Set();
  for (const image of prepared) {
    const existing = existingByTarget.get(image.fullTarget);
    image.assetPath = `content/exercise-media-assets/${request.routineId}/${image.orderedTarget}${image.extension}`;
    image.previousAssetPath = existing?.assetPath ?? null;
    if (
      await pathExists(join(rootDir, ...image.assetPath.split("/"))) &&
      existing?.assetPath !== image.assetPath
    ) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_ASSET_COLLISION: ${image.fullTarget}`);
    }
    if (existing && !replaceTargets.has(image.orderedTarget)) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_COLLISION: ${image.fullTarget}`);
    }
    if (existing) replacementFullTargets.add(image.fullTarget);
  }
  for (const target of replaceTargets) {
    const normalized = `${request.routineId}/${target.replace("-", "/")}`;
    if (!existingByTarget.has(normalized)) {
      throw new Error(`EXERCISE_MEDIA_APPROVAL_REPLACE_INVALID: ${target}`);
    }
  }

  const entries = registry.media.filter(
    (entry) => !replacementFullTargets.has(mediaTarget(entry))
  );
  for (const image of prepared) {
    entries.push({
      status: "approved",
      routineId: request.routineId,
      videoId: routine.source.videoId,
      blockOrder: image.blockOrder,
      exerciseOrder: image.exerciseOrder,
      assetPath: image.assetPath,
      sha256: image.sha256,
      approvedBy,
      approvedAt: request.approvedAt,
      evidenceRef: request.evidenceRef
    });
  }
  entries.sort((left, right) =>
    left.routineId.localeCompare(right.routineId, "en") ||
    left.blockOrder - right.blockOrder ||
    left.exerciseOrder - right.exerciseOrder
  );

  if (dryRun) {
    return {
      routineId: request.routineId,
      approvedTargets: prepared.map(({ orderedTarget }) => orderedTarget),
      approvedBy,
      registryVersion: 2
    };
  }

  const approvalDirectory = await mkdtemp(
    join(contentDirectory, ".exercise-media-approval-")
  );
  const installations = [];
  let preserveApprovalDirectory = false;
  try {
    for (const image of prepared) {
      const stagedPath = join(approvalDirectory, `${image.orderedTarget}${image.extension}`);
      await writeFile(stagedPath, image.bytes, { flag: "wx" });
      if (sha256(await readFile(stagedPath)) !== image.sha256) {
        throw new Error(`EXERCISE_MEDIA_APPROVAL_WRITE_VERIFY_FAILED: ${image.fullTarget}`);
      }
    }
    const stagedRegistryPath = join(approvalDirectory, "exercise-media.json");
    await writeFile(
      stagedRegistryPath,
      stableJsonStringify({ registryVersion: 2, media: entries }),
      { flag: "wx" }
    );

    const outputDirectory = await confinedOutputDirectory(
      rootDir,
      join("content", "exercise-media-assets", request.routineId)
    );
    for (const image of prepared) {
      const stagedPath = join(approvalDirectory, `${image.orderedTarget}${image.extension}`);
      const destinationPath = join(outputDirectory, `${image.orderedTarget}${image.extension}`);
      const installation = {
        destinationPath,
        backupPath: null,
        retiredPath: image.previousAssetPath && image.previousAssetPath !== image.assetPath
          ? join(rootDir, ...image.previousAssetPath.split("/"))
          : null,
        retiredBackupPath: null,
        installed: false
      };
      installations.push(installation);
      if (installation.retiredPath && await pathExists(installation.retiredPath)) {
        installation.retiredBackupPath = join(
          approvalDirectory,
          `.retired-${basename(installation.retiredPath)}`
        );
        await renameFile(installation.retiredPath, installation.retiredBackupPath);
      }
      if (await pathExists(destinationPath)) {
        installation.backupPath = join(
          approvalDirectory,
          `.previous-${image.orderedTarget}${image.extension}`
        );
        await renameFile(destinationPath, installation.backupPath);
      }
      await renameFile(stagedPath, destinationPath);
      installation.installed = true;
    }
    await renameFile(stagedRegistryPath, registryPath);
  } catch (error) {
    try {
      await rollbackExerciseMediaInstallations(installations, renameFile);
    } catch (rollbackError) {
      preserveApprovalDirectory = true;
      throw new AggregateError(
        [error, rollbackError],
        `EXERCISE_MEDIA_APPROVAL_ROLLBACK_FAILED: ${error.message}`
      );
    }
    throw error;
  } finally {
    if (!preserveApprovalDirectory) {
      await rm(approvalDirectory, { recursive: true, force: true });
    }
  }

  return {
    routineId: request.routineId,
    approvedTargets: prepared
      .map(({ orderedTarget }) => orderedTarget)
      .sort((left, right) => {
        const [leftBlock, leftExercise] = left.split("-").map(Number);
        const [rightBlock, rightExercise] = right.split("-").map(Number);
        return leftBlock - rightBlock || leftExercise - rightExercise;
      }),
    approvedBy,
    registryVersion: 2
  };
}

export async function approveExerciseMedia({
  rootDir = process.cwd(),
  request,
  renameFile = rename
}) {
  if (!validExerciseMediaApprovalRequest(request)) {
    throw new Error("EXERCISE_MEDIA_APPROVAL_INVALID: request shape");
  }
  const approvedBy = EXERCISE_MEDIA_APPROVAL_MODES.get(request.approvalMode);
  const contentDirectory = await confinedOutputDirectory(rootDir, "content");
  const lockPath = join(contentDirectory, ".exercise-media-approval.lock");

  try {
    await mkdir(lockPath);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(
        "EXERCISE_MEDIA_APPROVAL_BUSY: another exercise media approval is in progress"
      );
    }
    throw error;
  }

  try {
    return await approveExerciseMediaUnlocked({
      rootDir,
      request,
      renameFile,
      approvedBy,
      contentDirectory
    });
  } finally {
    await rm(lockPath, { recursive: true, force: true });
  }
}

async function rollbackPromotedPreviewMedia({
  contentDirectory,
  mediaAssetDirectory,
  mediaRegistryPath,
  originalMediaRegistryBytes
}) {
  const rollbackDirectory = await mkdtemp(
    join(contentDirectory, ".prepublish-promotion-rollback-")
  );
  try {
    const stagedRegistryPath = join(rollbackDirectory, "exercise-media.json");
    await writeFile(stagedRegistryPath, originalMediaRegistryBytes, { flag: "wx" });
    deepStrictEqual(await readFile(stagedRegistryPath), originalMediaRegistryBytes);
    await rename(stagedRegistryPath, mediaRegistryPath);
    deepStrictEqual(await readFile(mediaRegistryPath), originalMediaRegistryBytes);
    await rm(mediaAssetDirectory, { recursive: true, force: true });
  } finally {
    await rm(rollbackDirectory, { recursive: true, force: true });
  }
}

export async function promoteApprovedPreview({
  rootDir = process.cwd(),
  projectRoot = rootDir,
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  approvalPath,
  renameFile = rename
}) {
  const verified = await verifyApprovedPrepublishPreview({
    rootDir,
    projectRoot,
    inputPath,
    draftPath,
    reviewPath,
    manifestPath,
    approvalPath
  });
  const { approval, compositeDigest, images, publishedRoutine } = verified;

  const sourceRegistry = await readJson(
    join(rootDir, "content", "sources.json"),
    "SOURCE_REGISTRY"
  );
  const sourceApproval = approvedSource(sourceRegistry, publishedRoutine);
  const vocabulary = await readJson(
    join(rootDir, "content", "vocabularies.json"),
    "VOCABULARY"
  );
  validateVocabulary(vocabulary, publishedRoutine);
  validateRoutine(publishedRoutine, { publication: true });

  const routinesDirectory = await confinedOutputDirectory(rootDir, join("data", "routines"));
  const routinePath = join(routinesDirectory, `${publishedRoutine.id}.json`);
  const routineRelativePath = join("data", "routines", `${publishedRoutine.id}.json`);
  if (await pathExists(routinePath)) {
    throw new Error(`PUBLISHED_EXISTS: ${routineRelativePath}`);
  }
  if (sourceApproval.allowMultipleRoutines !== true) {
    for (const filename of (await readdir(routinesDirectory)).filter((name) => name.endsWith(".json"))) {
      const existing = await readJson(join(routinesDirectory, filename), "ROUTINE");
      if (existing.source?.videoId === publishedRoutine.source.videoId) {
        throw new Error(`DUPLICATE_VIDEO_ID: ${publishedRoutine.source.videoId}`);
      }
    }
  }

  const request = {
    routineId: publishedRoutine.id,
    approvedAt: approval.approvedAt.slice(0, 10),
    evidenceRef: approval.approvalRef,
    approvalMode: "direct_hui",
    images: images.map((image) => ({
      blockOrder: image.blockOrder,
      exerciseOrder: image.exerciseOrder,
      sourcePath: image.candidatePath,
      sha256: image.sha256
    })),
    replaceTargets: []
  };
  const contentDirectory = await confinedOutputDirectory(rootDir, "content");
  const lockPath = join(contentDirectory, ".exercise-media-approval.lock");
  const mediaAssetDirectory = join(
    contentDirectory,
    "exercise-media-assets",
    publishedRoutine.id
  );
  if (await pathExists(mediaAssetDirectory)) {
    throw new Error(`PREPUBLISH_PROMOTION_MEDIA_DIRECTORY_EXISTS: ${publishedRoutine.id}`);
  }
  const mediaRegistryPath = join(contentDirectory, "exercise-media.json");
  try {
    await mkdir(lockPath);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error(
        "EXERCISE_MEDIA_APPROVAL_BUSY: another exercise media approval is in progress"
      );
    }
    throw error;
  }

  let routineWritten = false;
  let mediaInstalled = false;
  let originalMediaRegistryBytes;
  try {
    originalMediaRegistryBytes = await readFile(mediaRegistryPath);
    await approveExerciseMediaUnlocked({
      rootDir,
      request,
      renameFile,
      approvedBy: "Hui",
      contentDirectory,
      routineOverride: publishedRoutine,
      dryRun: true
    });
    await writeAndVerify(routinePath, publishedRoutine);
    routineWritten = true;
    const mediaResult = await approveExerciseMediaUnlocked({
      rootDir,
      request,
      renameFile,
      approvedBy: "Hui",
      contentDirectory,
      routineOverride: publishedRoutine
    });
    mediaInstalled = true;
    const rereadRoutine = await readJson(routinePath, "PUBLISHED");
    if (stableJsonStringify(rereadRoutine) !== stableJsonStringify(publishedRoutine)) {
      throw new Error(`WRITE_VERIFY_FAILED: ${routineRelativePath}`);
    }
    return {
      routineRelativePath,
      approvedTargets: mediaResult.approvedTargets,
      compositeDigest
    };
  } catch (error) {
    const rollbackFailures = [];
    if (mediaInstalled) {
      try {
        await rollbackPromotedPreviewMedia({
          contentDirectory,
          mediaAssetDirectory,
          mediaRegistryPath,
          originalMediaRegistryBytes
        });
      } catch (rollbackError) {
        rollbackFailures.push(rollbackError);
      }
    }
    if (routineWritten) {
      try {
        await rm(routinePath, { force: true });
        await assertRejects(access(routinePath), { code: "ENOENT" });
      } catch (rollbackError) {
        rollbackFailures.push(rollbackError);
      }
    }
    if (!mediaInstalled) {
      await rm(mediaAssetDirectory, { recursive: true, force: true });
    }
    if (rollbackFailures.length > 0) {
      throw new AggregateError(
        [error, ...rollbackFailures],
        `PREPUBLISH_PROMOTION_ROLLBACK_FAILED: ${error.message}`
      );
    }
    throw error;
  } finally {
    await rm(lockPath, { recursive: true, force: true });
  }
}

export async function buildCatalog({ rootDir = process.cwd() } = {}) {
  const { exerciseMedia, illustrations, report } = await validateRepository({ rootDir });
  const catalog = {
    catalogVersion: 4,
    schemaVersion: 3,
    count: exerciseMedia.routines.length,
    routines: exerciseMedia.routines
  };
  await generateExerciseMedia(rootDir, exerciseMedia.assets);
  await writeIllustrationCatalog(rootDir, illustrations);
  const outputDirectory = await confinedOutputDirectory(rootDir, join("public", "data"));
  const outputPath = join(outputDirectory, "catalog.json");
  const verification = await writeAndVerify(outputPath, catalog, { replace: true });
  const relativePath = join("public", "data", "catalog.json");

  return { relativePath, report, ...verification };
}
