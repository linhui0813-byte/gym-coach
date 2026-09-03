import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify, validateRoutine } from "./routine-data.mjs";

export const PREVIEW_AMENDMENT_KIND = "rejected_preview_evidence_amendment";
export const PREVIEW_AMENDMENT_ROOT = join(
  "private-inputs",
  "rejected-preview-evidence-amendments"
);

const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const HASH = /^[a-f0-9]{64}$/;
const TARGET = /^[1-9]\d*-[1-9]\d*$/;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function portablePath(path) {
  return path.split(sep).join("/");
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

async function pathExists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function readJsonBytes(bytes, code) {
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error(code);
  }
}

async function confinedExistingPath(rootDir, directory, targetPath, code) {
  const base = await realpath(join(rootDir, directory));
  const target = await realpath(resolve(targetPath));
  if (target === base || !isInside(base, target)) throw new Error(code);
  return target;
}

function replaceExactlyOnce(text, before, after, code) {
  if (
    typeof before !== "string" ||
    before.length === 0 ||
    typeof after !== "string" ||
    after.length === 0 ||
    before === after
  ) {
    throw new Error(code);
  }
  const first = text.indexOf(before);
  if (first < 0 || text.indexOf(before, first + before.length) >= 0) {
    throw new Error(code);
  }
  return `${text.slice(0, first)}${after}${text.slice(first + before.length)}`;
}

function parseRequest(requestText) {
  let request;
  try {
    request = JSON.parse(requestText);
  } catch {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REQUEST_INVALID");
  }
  const observation = request?.observation;
  const targetFour = request?.targetFour;
  const targetFive = request?.targetFive;
  const fourthExercise = targetFour?.exercise;
  const fifthExercise = targetFive?.exercise;
  if (
    request?.amendmentSchemaVersion !== 1 ||
    !AUTHORIZATION_REF.test(String(request.authorizationRef)) ||
    !HASH.test(String(request.rejectedPreviewDigest)) ||
    !AUTHORIZATION_REF.test(String(observation?.authorizationRef)) ||
    observation?.observedBy !== "cto through Ego Browser" ||
    typeof observation.observedAt !== "string" ||
    !Number.isFinite(Date.parse(observation.observedAt)) ||
    typeof observation.taskSpaceId !== "string" ||
    observation.taskSpaceId.length === 0 ||
    observation.authorizedStartSeconds !== 1309 ||
    typeof observation.coverageEndSeconds !== "number" ||
    observation.coverageEndSeconds !== observation.videoDurationSeconds ||
    observation.coverageEndSeconds < 2169 ||
    observation.ended !== true ||
    observation.screenshots !== "transient_not_persisted" ||
    targetFour?.target !== "1-4" ||
    fourthExercise?.name !== "Seated single-arm high-cable pulldown" ||
    typeof fourthExercise.notes !== "string" ||
    fourthExercise.notes.length === 0 ||
    fourthExercise.perSide !== true ||
    targetFive?.target !== "1-5" ||
    fifthExercise?.order !== 5 ||
    fifthExercise?.name !== "Standing bent-over low-cable rope row" ||
    !Array.isArray(fifthExercise.aliases) ||
    fifthExercise.aliases.length !== 0 ||
    fifthExercise?.prescription?.mode !== "source_only" ||
    fifthExercise.prescription.value !== null ||
    fifthExercise.prescription.unit !== null ||
    fifthExercise.prescription.sets !== null ||
    fifthExercise.prescription.perSide !== false ||
    fifthExercise.restAfterSeconds !== null ||
    typeof fifthExercise.notes !== "string" ||
    fifthExercise.notes.length === 0 ||
    fifthExercise?.evidence?.startSeconds !== 1309 ||
    fifthExercise.evidence.endSeconds !== 1508 ||
    fifthExercise.evidence.confidence !== "high" ||
    !targetFour?.evidenceReplacement?.before?.includes(
      "Standing single-arm high-cable pulldown"
    ) ||
    !targetFour.evidenceReplacement.after.includes(
      "Seated single-arm high-cable pulldown"
    ) ||
    !targetFive?.evidenceAppend?.includes("Standing bent-over low-cable rope row") ||
    !targetFive.evidenceAppend.includes("21:49-22:02") ||
    !targetFive.evidenceAppend.includes("25:08") ||
    typeof request?.structureReplacement?.before !== "string" ||
    typeof request.structureReplacement.after !== "string" ||
    typeof request?.countReplacement?.before !== "string" ||
    typeof request.countReplacement.after !== "string"
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REQUEST_INVALID");
  }
  if (
    JSON.stringify(Object.keys(fifthExercise.prescription).sort()) !==
      JSON.stringify(["mode", "perSide", "sets", "unit", "value"].sort()) ||
    JSON.stringify(Object.keys(fifthExercise.evidence).sort()) !==
      JSON.stringify(["confidence", "endSeconds", "startSeconds"].sort())
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REQUEST_INVALID");
  }
  return request;
}

function validateReviewedChain({
  inputBytes,
  draftBytes,
  routine,
  reviewBytes,
  review,
  correctionBytes,
  correction,
  inputRelativePath,
  draftRelativePath,
  reviewRelativePath,
  correctionRelativePath
}) {
  const correctionMetadata = review.semanticCorrection;
  const jobs = [
    correction.original?.reviewJobId,
    correction.repair?.rejectedReviewJobId,
    review.jobId
  ];
  if (
    routine.status !== "reviewed" ||
    !routine.review ||
    routine.contentAuthority?.mode !== "source_evidenced" ||
    routine.provenance?.inputType !== "manual_observation" ||
    routine.provenance.inputSha256 !== sha256(inputBytes) ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source?.videoId ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    correction.correctionSchemaVersion !== 1 ||
    correction.correctionKind !== "captured_frame_semantic_correction" ||
    correction.routineId !== routine.id ||
    correction.videoId !== routine.source.videoId ||
    correction.target !== "1-4" ||
    correction.corrected?.inputPath !== inputRelativePath ||
    correction.corrected?.inputSha256 !== sha256(inputBytes) ||
    correction.corrected?.draftPath !== draftRelativePath ||
    correction.repair?.schemaVersion !== 1 ||
    correction.repair?.qwenCompletionCount !== 1 ||
    correctionMetadata?.schemaVersion !== 1 ||
    correctionMetadata.kind !== "captured_frame_semantic_correction" ||
    correctionMetadata.auditPath !== correctionRelativePath ||
    correctionMetadata.auditSha256 !== sha256(correctionBytes) ||
    correctionMetadata.target !== "1-4" ||
    correctionMetadata.originalReviewJobId !== correction.original?.reviewJobId ||
    correctionMetadata.totalQwenCompletions !== 3 ||
    review.contractRepair ||
    review.goalCorrection ||
    jobs.some((jobId) => typeof jobId !== "string" || jobId.length === 0) ||
    new Set(jobs).size !== jobs.length
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID");
  }
  return jobs;
}

async function validateCorrectionArchives(rootDir, correction) {
  const checks = [
    [correction.original?.reviewArchivePath, correction.original?.reviewSha256],
    [correction.repair?.rejectedReviewPath, correction.repair?.rejectedReviewSha256]
  ];
  for (const [relativePath, expectedHash] of checks) {
    if (typeof relativePath !== "string" || !HASH.test(String(expectedHash))) {
      throw new Error("REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID");
    }
    const target = await confinedExistingPath(
      rootDir,
      join("private-inputs", "captured-frame-semantic-corrections"),
      join(rootDir, ...relativePath.split("/")),
      "REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID"
    );
    const bytes = await readFile(target);
    if (sha256(bytes) !== expectedHash) {
      throw new Error("REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID");
    }
  }
  const originalReview = readJsonBytes(
    await readFile(join(rootDir, ...correction.original.reviewArchivePath.split("/"))),
    "REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID"
  );
  const rejectedWrapperBytes = await readFile(join(
    rootDir,
    ...correction.repair.rejectedReviewPath.split("/")
  ));
  const rejectedWrapper = readJsonBytes(
    rejectedWrapperBytes,
    "REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID"
  );
  if (
    originalReview.jobId !== correction.original.reviewJobId ||
    originalReview.verdict !== "approve" ||
    rejectedWrapper.jobId !== correction.repair.rejectedReviewJobId ||
    rejectedWrapper.status !== "completed" ||
    rejectedWrapper.targetsVerified !== true ||
    sha256(Buffer.from(stableJsonStringify(readJsonBytes(
      Buffer.from(String(rejectedWrapper.rawOutput)),
      "REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID"
    )))) !==
      correction.repair.rejectedReviewResultSha256
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REVIEW_CHAIN_INVALID");
  }
}

function buildAmendedInput(inputText, request) {
  let amended = replaceExactlyOnce(
    inputText,
    request.targetFour.evidenceReplacement.before,
    request.targetFour.evidenceReplacement.after,
    "REJECTED_PREVIEW_AMENDMENT_EVIDENCE_INVALID"
  );
  const structureHeader = "## Structure and prescription limits";
  amended = replaceExactlyOnce(
    amended,
    structureHeader,
    `${request.targetFive.evidenceAppend}\n\n${structureHeader}`,
    "REJECTED_PREVIEW_AMENDMENT_EVIDENCE_INVALID"
  );
  amended = replaceExactlyOnce(
    amended,
    request.structureReplacement.before,
    request.structureReplacement.after,
    "REJECTED_PREVIEW_AMENDMENT_EVIDENCE_INVALID"
  );
  amended = replaceExactlyOnce(
    amended,
    request.countReplacement.before,
    request.countReplacement.after,
    "REJECTED_PREVIEW_AMENDMENT_EVIDENCE_INVALID"
  );
  const observationLine = [
    `- Second bounded observation authorization reference: ${request.observation.authorizationRef}`,
    `- Second bounded observation: ${request.observation.observedBy} in Ego Browser task space ${request.observation.taskSpaceId} covered 21:49 through the exact 36:09 end (${request.observation.videoDurationSeconds} seconds); screenshots were transient and not persisted.`
  ].join("\n");
  amended = replaceExactlyOnce(
    amended,
    "## Ordered factual observations",
    `${observationLine}\n\n## Ordered factual observations`,
    "REJECTED_PREVIEW_AMENDMENT_EVIDENCE_INVALID"
  );
  return amended;
}

function buildAmendedDraft(routine, request, amendedInputBytes) {
  const amended = structuredClone(routine);
  const block = amended.blocks.find(({ order }) => order === 1);
  const fourth = block?.exercises?.find(({ order }) => order === 4);
  if (
    !block ||
    block.exercises.length !== 4 ||
    fourth?.name !== "Standing single-arm high-cable pulldown" ||
    fourth.prescription?.perSide !== true ||
    block.exercises.some(({ order }) => order === 5)
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_DRAFT_SCOPE_INVALID");
  }
  fourth.name = request.targetFour.exercise.name;
  fourth.notes = request.targetFour.exercise.notes;
  fourth.prescription.perSide = request.targetFour.exercise.perSide;
  block.exercises.push(structuredClone(request.targetFive.exercise));
  if (typeof block.formatConfig?.description === "string") {
    block.formatConfig.description = block.formatConfig.description
      .replace("Four exercises", "Five exercises")
      .replace("four exercises", "five exercises");
  }
  if (typeof amended.summary === "string" && amended.summary.includes("four-exercise")) {
    amended.summary = amended.summary ===
      "A source-observed four-exercise back workout using rope pulldowns, wide-grip lat pulldowns, a chest-supported row, and a single-arm high-cable pulldown."
      ? "A source-observed five-exercise back workout using rope pulldowns, wide-grip lat pulldowns, a chest-supported row, a single-arm high-cable pulldown, and a bent-over low-cable rope row."
      : amended.summary.replace("four-exercise", "five-exercise");
  }
  if (Array.isArray(amended.provenance?.warnings)) {
    amended.provenance.warnings = amended.provenance.warnings.map((warning) =>
      warning
        .replaceAll("all four exercises", "all five exercises")
        .replaceAll("four observed back exercises", "five observed back exercises")
        .replaceAll("four ordered exercises", "five ordered exercises")
    );
  }
  amended.status = "draft";
  amended.review = null;
  amended.provenance.inputSha256 = sha256(amendedInputBytes);
  validateRoutine(amended);
  return amended;
}

export async function prepareRejectedPreviewEvidenceAmendment({
  rootDir = process.cwd(),
  inputPath,
  draftPath,
  reviewPath,
  correctionPath,
  manifestPath,
  previewPath,
  requestText,
  amendedAt = new Date().toISOString()
}) {
  const request = parseRequest(requestText);
  if (typeof amendedAt !== "string" || !Number.isFinite(Date.parse(amendedAt))) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [input, draft, reviewFile, correctionFile, manifestFile, previewFile] =
    await Promise.all([
      confinedExistingPath(resolvedRoot, "private-inputs", inputPath,
        "REJECTED_PREVIEW_AMENDMENT_INPUT_INVALID"),
      confinedExistingPath(resolvedRoot, join("data", "drafts"), draftPath,
        "REJECTED_PREVIEW_AMENDMENT_DRAFT_INVALID"),
      confinedExistingPath(resolvedRoot, join("data", "reviews"), reviewPath,
        "REJECTED_PREVIEW_AMENDMENT_REVIEW_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "captured-frame-semantic-corrections"), correctionPath,
        "REJECTED_PREVIEW_AMENDMENT_CORRECTION_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
        "REJECTED_PREVIEW_AMENDMENT_MANIFEST_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "prepublish-previews"), previewPath,
        "REJECTED_PREVIEW_AMENDMENT_PREVIEW_INVALID")
    ]);
  const [inputBytes, draftBytes, reviewBytes, correctionBytes, manifestBytes, previewBytes] =
    await Promise.all([
      readFile(input), readFile(draft), readFile(reviewFile), readFile(correctionFile),
      readFile(manifestFile), readFile(previewFile)
    ]);
  const routine = readJsonBytes(draftBytes, "REJECTED_PREVIEW_AMENDMENT_DRAFT_INVALID");
  const review = readJsonBytes(reviewBytes, "REJECTED_PREVIEW_AMENDMENT_REVIEW_INVALID");
  const correction = readJsonBytes(
    correctionBytes,
    "REJECTED_PREVIEW_AMENDMENT_CORRECTION_INVALID"
  );
  const manifest = readJsonBytes(manifestBytes, "REJECTED_PREVIEW_AMENDMENT_MANIFEST_INVALID");
  const preview = readJsonBytes(previewBytes, "REJECTED_PREVIEW_AMENDMENT_PREVIEW_INVALID");
  validateRoutine(routine);
  const inputRelativePath = portablePath(relative(resolvedRoot, input));
  const draftRelativePath = portablePath(relative(resolvedRoot, draft));
  const reviewRelativePath = portablePath(relative(resolvedRoot, reviewFile));
  const correctionRelativePath = portablePath(relative(resolvedRoot, correctionFile));
  if (
    basename(draft) !== `${routine.source?.videoId}--${routine.id}.json` ||
    basename(reviewFile) !== basename(draft)
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_IDENTITY_INVALID");
  }
  const priorJobs = validateReviewedChain({
    inputBytes,
    draftBytes,
    routine,
    reviewBytes,
    review,
    correctionBytes,
    correction,
    inputRelativePath,
    draftRelativePath,
    reviewRelativePath,
    correctionRelativePath
  });
  await validateCorrectionArchives(resolvedRoot, correction);
  if (
    manifest.captureManifestVersion !== 4 ||
    manifest.invocationCount !== 4 ||
    manifest.routineId !== routine.id ||
    manifest.videoId !== routine.source.videoId ||
    manifest.inputPath !== inputRelativePath ||
    manifest.inputSha256 !== sha256(inputBytes) ||
    manifest.draftPath !== draftRelativePath ||
    manifest.draftSha256 !== sha256(draftBytes) ||
    manifest.reviewPath !== reviewRelativePath ||
    manifest.reviewSha256 !== sha256(reviewBytes) ||
    manifest.semanticCorrection?.captureRemaining !== false ||
    manifest.semanticCorrection?.captureStatus !== "completed" ||
    manifest.semanticCorrection?.captureInvocation !== 4 ||
    manifest.semanticCorrection?.auditPath !== correctionRelativePath ||
    manifest.semanticCorrection?.auditSha256 !== sha256(correctionBytes) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length !== 4
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_MANIFEST_INVALID");
  }
  if (
    preview.prepublishManifestVersion !== 1 ||
    preview.state !== "AWAITING_HUI_PREVIEW_APPROVAL" ||
    preview.routineId !== routine.id ||
    preview.videoId !== routine.source.videoId ||
    preview.inputPath !== inputRelativePath ||
    preview.inputSha256 !== sha256(inputBytes) ||
    preview.draftPath !== draftRelativePath ||
    preview.draftSha256 !== sha256(draftBytes) ||
    preview.reviewPath !== reviewRelativePath ||
    preview.reviewSha256 !== sha256(reviewBytes) ||
    preview.candidateManifestPath !== portablePath(relative(resolvedRoot, manifestFile)) ||
    preview.candidateManifestSha256 !== sha256(manifestBytes) ||
    preview.compositeDigest !== request.rejectedPreviewDigest
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_PREVIEW_INVALID");
  }
  const amendmentDirectory = join(resolvedRoot, PREVIEW_AMENDMENT_ROOT, routine.id);
  if (await pathExists(amendmentDirectory)) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_LIMIT_REACHED");
  }
  const amendedInputBytes = Buffer.from(buildAmendedInput(inputBytes.toString("utf8"), request));
  const amended = buildAmendedDraft(routine, request, amendedInputBytes);
  const amendedDraftBytes = Buffer.from(stableJsonStringify(amended));
  const amendmentBase = portablePath(join(PREVIEW_AMENDMENT_ROOT, routine.id));
  const audit = {
    amendmentSchemaVersion: 1,
    amendmentKind: PREVIEW_AMENDMENT_KIND,
    authorizationRef: request.authorizationRef,
    amendedAt,
    routineId: routine.id,
    videoId: routine.source.videoId,
    observation: structuredClone(request.observation),
    qwenHistory: {
      completionCount: 3,
      jobIds: priorJobs
    },
    original: {
      inputPath: inputRelativePath,
      inputSha256: sha256(inputBytes),
      inputArchivePath: `${amendmentBase}/original-input.md`,
      draftPath: draftRelativePath,
      draftSha256: sha256(draftBytes),
      draftArchivePath: `${amendmentBase}/original-draft.json`,
      reviewPath: reviewRelativePath,
      reviewSha256: sha256(reviewBytes),
      reviewArchivePath: `${amendmentBase}/original-review.json`,
      correctionPath: correctionRelativePath,
      correctionSha256: sha256(correctionBytes),
      mediaManifestPath: portablePath(relative(resolvedRoot, manifestFile)),
      mediaManifestSha256: sha256(manifestBytes),
      mediaManifestArchivePath: `${amendmentBase}/original-media-manifest.json`,
      previewManifestPath: portablePath(relative(resolvedRoot, previewFile)),
      previewManifestSha256: sha256(previewBytes),
      previewManifestArchivePath: `${amendmentBase}/rejected-preview-manifest.json`,
      rejectedPreviewDigest: preview.compositeDigest
    },
    amended: {
      inputPath: `${amendmentBase}/amended-input.md`,
      inputSha256: sha256(amendedInputBytes),
      draftPath: draftRelativePath,
      draftSha256: sha256(amendedDraftBytes),
      draftArchivePath: `${amendmentBase}/amended-draft.json`
    },
    changes: {
      targetFour: structuredClone(request.targetFour),
      targetFive: structuredClone(request.targetFive),
      structureReplacement: structuredClone(request.structureReplacement),
      countReplacement: structuredClone(request.countReplacement)
    }
  };
  await mkdir(dirname(amendmentDirectory), { recursive: true });
  const staging = await mkdtemp(join(dirname(amendmentDirectory), `.${routine.id}-amendment-`));
  const stagedFiles = [
    ["original-input.md", inputBytes],
    ["original-draft.json", draftBytes],
    ["original-review.json", reviewBytes],
    ["original-media-manifest.json", manifestBytes],
    ["rejected-preview-manifest.json", previewBytes],
    ["second-observation.json", Buffer.from(stableJsonStringify(request.observation))],
    ["amended-input.md", amendedInputBytes],
    ["amended-draft.json", amendedDraftBytes],
    ["amendment.json", Buffer.from(stableJsonStringify(audit))]
  ];
  try {
    for (const [name, bytes] of stagedFiles) {
      await writeFile(join(staging, name), bytes, { flag: "wx" });
    }
    await rename(staging, amendmentDirectory);
    await rm(reviewFile);
    await writeFile(draft, amendedDraftBytes, { flag: "w" });
  } catch (error) {
    await writeFile(draft, draftBytes, { flag: "w" }).catch(() => {});
    if (!(await pathExists(reviewFile))) {
      await writeFile(reviewFile, reviewBytes, { flag: "wx" }).catch(() => {});
    }
    await rm(staging, { recursive: true, force: true }).catch(() => {});
    await rm(amendmentDirectory, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
  return {
    targetFour: request.targetFour.target,
    targetFive: request.targetFive.target,
    amendmentRelativePath: `${amendmentBase}/amendment.json`,
    amendedInputRelativePath: audit.amended.inputPath,
    draftRelativePath,
    rejectedPreviewDigest: preview.compositeDigest,
    qwenCompletionCount: 3
  };
}

export async function readPreparedRejectedPreviewEvidenceAmendment({
  rootDir = process.cwd(),
  amendmentPath,
  inputPath,
  inputBytes,
  draftPath,
  draftBytes,
  candidate
}) {
  const resolvedRoot = await realpath(rootDir);
  const auditFile = await confinedExistingPath(
    resolvedRoot,
    PREVIEW_AMENDMENT_ROOT,
    amendmentPath,
    "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
  );
  if (basename(auditFile) !== "amendment.json") {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  const auditBytes = await readFile(auditFile);
  const audit = readJsonBytes(auditBytes, "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  const auditRelativePath = portablePath(relative(resolvedRoot, auditFile));
  const amendmentBase = portablePath(join(PREVIEW_AMENDMENT_ROOT, candidate.id));
  const inputRelativePath = portablePath(relative(resolvedRoot, inputPath));
  const draftRelativePath = portablePath(relative(resolvedRoot, draftPath));
  if (
    audit.amendmentSchemaVersion !== 1 ||
    audit.amendmentKind !== PREVIEW_AMENDMENT_KIND ||
    audit.routineId !== candidate.id ||
    audit.videoId !== candidate.source?.videoId ||
    auditRelativePath !== `${amendmentBase}/amendment.json` ||
    audit.amended?.inputPath !== inputRelativePath ||
    audit.amended.inputPath !== `${amendmentBase}/amended-input.md` ||
    audit.amended.inputSha256 !== sha256(inputBytes) ||
    audit.amended.draftPath !== draftRelativePath ||
    audit.amended.draftSha256 !== sha256(draftBytes) ||
    audit.amended.draftArchivePath !== `${amendmentBase}/amended-draft.json` ||
    candidate.status !== "draft" ||
    candidate.review !== null ||
    candidate.contentAuthority?.mode !== "source_evidenced" ||
    candidate.provenance?.inputType !== "manual_observation" ||
    candidate.provenance.inputSha256 !== sha256(inputBytes) ||
    audit.qwenHistory?.completionCount !== 3 ||
    !Array.isArray(audit.qwenHistory.jobIds) ||
    audit.qwenHistory.jobIds.length !== 3 ||
    new Set(audit.qwenHistory.jobIds).size !== 3 ||
    audit.qwenHistory.jobIds.some((jobId) => typeof jobId !== "string" || jobId.length === 0) ||
    !HASH.test(String(audit.original?.rejectedPreviewDigest))
  ) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  const archiveChecks = [
    [audit.original.inputArchivePath, audit.original.inputSha256],
    [audit.original.draftArchivePath, audit.original.draftSha256],
    [audit.original.reviewArchivePath, audit.original.reviewSha256],
    [audit.original.mediaManifestArchivePath, audit.original.mediaManifestSha256],
    [audit.original.previewManifestArchivePath, audit.original.previewManifestSha256],
    [audit.amended.draftArchivePath, audit.amended.draftSha256]
  ];
  const archiveBytes = new Map();
  for (const [relativePath, expectedHash] of archiveChecks) {
    if (
      typeof relativePath !== "string" ||
      !relativePath.startsWith(`${amendmentBase}/`) ||
      !HASH.test(String(expectedHash))
    ) {
      throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
    }
    const file = await confinedExistingPath(
      resolvedRoot,
      PREVIEW_AMENDMENT_ROOT,
      join(resolvedRoot, ...relativePath.split("/")),
      "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
    );
    const bytes = await readFile(file);
    if (sha256(bytes) !== expectedHash) {
      throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
    }
    archiveBytes.set(relativePath, bytes);
  }
  const correctionFile = await confinedExistingPath(
    resolvedRoot,
    join("private-inputs", "captured-frame-semantic-corrections"),
    join(resolvedRoot, ...String(audit.original.correctionPath).split("/")),
    "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
  );
  if (sha256(await readFile(correctionFile)) !== audit.original.correctionSha256) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  const archivedReview = readJsonBytes(
    archiveBytes.get(audit.original.reviewArchivePath),
    "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
  );
  const archivedPreview = readJsonBytes(
    archiveBytes.get(audit.original.previewManifestArchivePath),
    "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
  );
  if (
    archivedReview.jobId !== audit.qwenHistory.jobIds[2] ||
    archivedReview.verdict !== "approve" ||
    archivedReview.semanticCorrection?.totalQwenCompletions !== 3 ||
    archivedPreview.compositeDigest !== audit.original.rejectedPreviewDigest ||
    !archiveBytes.get(audit.amended.draftArchivePath).equals(draftBytes)
  ) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  const originalRoutine = readJsonBytes(
    archiveBytes.get(audit.original.draftArchivePath),
    "QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID"
  );
  const syntheticRequest = {
    observation: audit.observation,
    targetFour: audit.changes?.targetFour,
    targetFive: audit.changes?.targetFive,
    structureReplacement: audit.changes?.structureReplacement,
    countReplacement: audit.changes?.countReplacement
  };
  let expectedInputBytes;
  let expectedDraft;
  try {
    expectedInputBytes = Buffer.from(buildAmendedInput(
      archiveBytes.get(audit.original.inputArchivePath).toString("utf8"),
      syntheticRequest
    ));
    expectedDraft = buildAmendedDraft(originalRoutine, syntheticRequest, expectedInputBytes);
  } catch {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  if (
    !expectedInputBytes.equals(inputBytes) ||
    stableJsonStringify(expectedDraft) !== stableJsonStringify(candidate)
  ) {
    throw new Error("QWEN_REVIEW_PREVIEW_AMENDMENT_INVALID");
  }
  return {
    audit,
    auditRelativePath,
    auditSha256: sha256(auditBytes),
    priorQwenJobIds: [...audit.qwenHistory.jobIds],
    priorQwenCompletionCount: audit.qwenHistory.completionCount,
    rejectedPreviewDigest: audit.original.rejectedPreviewDigest,
    targetFour: audit.changes.targetFour.target,
    targetFive: audit.changes.targetFive.target
  };
}

function pendingTargetFor(routine, target, candidateDirectory, rootDir) {
  const [blockOrderText, exerciseOrderText] = target.split("-");
  const blockOrder = Number(blockOrderText);
  const exerciseOrder = Number(exerciseOrderText);
  const exercise = routine.blocks
    .find(({ order }) => order === blockOrder)
    ?.exercises.find(({ order }) => order === exerciseOrder);
  if (!exercise) throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_DRAFT_INVALID");
  return {
    target,
    blockOrder,
    exerciseOrder,
    exerciseName: exercise.name,
    evidenceStartSeconds: exercise.evidence.startSeconds,
    evidenceEndSeconds: exercise.evidence.endSeconds,
    candidatePath: portablePath(relative(rootDir, join(candidateDirectory, `${target}.png`)))
  };
}

export async function rebindRejectedPreviewEvidenceAmendment({
  rootDir = process.cwd(),
  amendmentPath,
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  reboundAt = new Date().toISOString()
}) {
  if (typeof reboundAt !== "string" || !Number.isFinite(Date.parse(reboundAt))) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [auditFile, input, draft, reviewFile, manifestFile] = await Promise.all([
    confinedExistingPath(resolvedRoot, PREVIEW_AMENDMENT_ROOT, amendmentPath,
      "REJECTED_PREVIEW_AMENDMENT_REBIND_AUDIT_INVALID"),
    confinedExistingPath(resolvedRoot, PREVIEW_AMENDMENT_ROOT, inputPath,
      "REJECTED_PREVIEW_AMENDMENT_REBIND_INPUT_INVALID"),
    confinedExistingPath(resolvedRoot, join("data", "drafts"), draftPath,
      "REJECTED_PREVIEW_AMENDMENT_REBIND_DRAFT_INVALID"),
    confinedExistingPath(resolvedRoot, join("data", "reviews"), reviewPath,
      "REJECTED_PREVIEW_AMENDMENT_REBIND_REVIEW_INVALID"),
    confinedExistingPath(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
      "REJECTED_PREVIEW_AMENDMENT_REBIND_MANIFEST_INVALID")
  ]);
  const [auditBytes, inputBytes, draftBytes, reviewBytes, manifestBytes] = await Promise.all([
    readFile(auditFile), readFile(input), readFile(draft), readFile(reviewFile), readFile(manifestFile)
  ]);
  const audit = readJsonBytes(auditBytes, "REJECTED_PREVIEW_AMENDMENT_REBIND_AUDIT_INVALID");
  const routine = readJsonBytes(draftBytes, "REJECTED_PREVIEW_AMENDMENT_REBIND_DRAFT_INVALID");
  const review = readJsonBytes(reviewBytes, "REJECTED_PREVIEW_AMENDMENT_REBIND_REVIEW_INVALID");
  const manifest = readJsonBytes(manifestBytes, "REJECTED_PREVIEW_AMENDMENT_REBIND_MANIFEST_INVALID");
  validateRoutine(routine);
  const auditRelativePath = portablePath(relative(resolvedRoot, auditFile));
  const inputRelativePath = portablePath(relative(resolvedRoot, input));
  const draftRelativePath = portablePath(relative(resolvedRoot, draft));
  const reviewRelativePath = portablePath(relative(resolvedRoot, reviewFile));
  const reviewedAmendment = review.previewAmendment;
  if (
    audit.amendmentSchemaVersion !== 1 ||
    audit.amendmentKind !== PREVIEW_AMENDMENT_KIND ||
    audit.amended?.inputPath !== inputRelativePath ||
    audit.amended.inputSha256 !== sha256(inputBytes) ||
    audit.amended.draftPath !== draftRelativePath ||
    routine.status !== "reviewed" ||
    routine.contentAuthority?.mode !== "source_evidenced" ||
    routine.provenance?.inputSha256 !== sha256(inputBytes) ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source?.videoId ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.extractedDraftSha256 !== audit.amended.draftSha256 ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    reviewedAmendment?.schemaVersion !== 1 ||
    reviewedAmendment.kind !== PREVIEW_AMENDMENT_KIND ||
    reviewedAmendment.auditPath !== auditRelativePath ||
    reviewedAmendment.auditSha256 !== sha256(auditBytes) ||
    reviewedAmendment.rejectedPreviewDigest !== audit.original?.rejectedPreviewDigest ||
    reviewedAmendment.totalQwenCompletions !== 4 ||
    reviewedAmendment.targetFour !== "1-4" ||
    reviewedAmendment.targetFive !== "1-5"
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_REVIEW_INVALID");
  }
  if (
    manifest.captureManifestVersion === 5 ||
    await pathExists(join(dirname(auditFile), "original-target-1-4.png"))
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_LIMIT_REACHED");
  }
  const archivedManifestPath = await confinedExistingPath(
    resolvedRoot,
    PREVIEW_AMENDMENT_ROOT,
    join(resolvedRoot, ...audit.original.mediaManifestArchivePath.split("/")),
    "REJECTED_PREVIEW_AMENDMENT_REBIND_MANIFEST_INVALID"
  );
  const archivedManifestBytes = await readFile(archivedManifestPath);
  if (
    manifest.captureManifestVersion !== 4 ||
    manifest.invocationCount !== 4 ||
    manifest.routineId !== routine.id ||
    manifest.videoId !== routine.source.videoId ||
    sha256(manifestBytes) !== audit.original.mediaManifestSha256 ||
    !manifestBytes.equals(archivedManifestBytes) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length !== 4
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_MANIFEST_INVALID");
  }
  const candidateDirectory = dirname(manifestFile);
  const entryByTarget = new Map();
  for (const entry of manifest.entries) {
    if (!TARGET.test(String(entry.target)) || entryByTarget.has(entry.target)) {
      throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_MANIFEST_INVALID");
    }
    const candidateFile = await confinedExistingPath(
      resolvedRoot,
      join("private-inputs", "exercise-media-candidates", routine.id),
      join(resolvedRoot, ...String(entry.candidatePath).split("/")),
      "REJECTED_PREVIEW_AMENDMENT_REBIND_CANDIDATE_INVALID"
    );
    if (dirname(candidateFile) !== candidateDirectory || sha256(await readFile(candidateFile)) !== entry.sha256) {
      throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_CANDIDATE_INVALID");
    }
    entryByTarget.set(entry.target, { entry, candidateFile });
  }
  const invalidated = entryByTarget.get("1-4");
  if (!invalidated) throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_CANDIDATE_INVALID");
  for (const target of ["1-1", "1-2", "1-3"]) {
    const routineName = routine.blocks[0].exercises.find(
      ({ order }) => `1-${order}` === target
    )?.name;
    if (entryByTarget.get(target)?.entry.exerciseName !== routineName) {
      throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_CANDIDATE_INVALID");
    }
  }
  const preservedEntries = manifest.entries.filter(({ target }) => target !== "1-4");
  const archiveRelativePath = portablePath(join(
    PREVIEW_AMENDMENT_ROOT,
    routine.id,
    "original-target-1-4.png"
  ));
  const archivePath = join(dirname(auditFile), "original-target-1-4.png");
  const { semanticCorrection: _semanticCorrection, ...baseManifest } = manifest;
  const nextManifest = {
    ...baseManifest,
    captureManifestVersion: 5,
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    entries: preservedEntries,
    previewAmendment: {
      schemaVersion: 1,
      kind: PREVIEW_AMENDMENT_KIND,
      auditPath: auditRelativePath,
      auditSha256: sha256(auditBytes),
      rejectedPreviewDigest: audit.original.rejectedPreviewDigest,
      originalManifestSha256: sha256(manifestBytes),
      originalTargetFourArchivePath: archiveRelativePath,
      originalTargetFourSha256: invalidated.entry.sha256,
      reboundAt,
      suppliedTarget: "1-4",
      captureTarget: "1-5",
      pendingTargets: [
        pendingTargetFor(routine, "1-4", candidateDirectory, resolvedRoot),
        pendingTargetFor(routine, "1-5", candidateDirectory, resolvedRoot)
      ],
      captureRemaining: true,
      captureStatus: "pending",
      captureInvocation: null
    }
  };
  const temporaryManifest = join(candidateDirectory, ".manifest.preview-amendment.json");
  const invalidatedBytes = await readFile(invalidated.candidateFile);
  await writeFile(temporaryManifest, stableJsonStringify(nextManifest), { flag: "wx" });
  try {
    await rename(invalidated.candidateFile, archivePath);
    await rename(temporaryManifest, manifestFile);
  } catch (error) {
    await rm(temporaryManifest, { force: true }).catch(() => {});
    if (await pathExists(archivePath)) {
      await rename(archivePath, invalidated.candidateFile).catch(() => {});
    }
    await writeFile(manifestFile, manifestBytes, { flag: "w" }).catch(() => {});
    throw error;
  }
  if (
    sha256(await readFile(archivePath)) !== sha256(invalidatedBytes) ||
    stableJsonStringify(readJsonBytes(
      await readFile(manifestFile),
      "REJECTED_PREVIEW_AMENDMENT_REBIND_WRITE_VERIFY_FAILED"
    )) !== stableJsonStringify(nextManifest)
  ) {
    throw new Error("REJECTED_PREVIEW_AMENDMENT_REBIND_WRITE_VERIFY_FAILED");
  }
  return {
    manifestRelativePath: portablePath(relative(resolvedRoot, manifestFile)),
    originalTargetFourArchivePath: archiveRelativePath,
    preserved: preservedEntries.length,
    invocationCount: nextManifest.invocationCount
  };
}
