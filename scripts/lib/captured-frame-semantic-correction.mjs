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

const TARGET = /^[1-9]\d*-[1-9]\d*$/;
const HASH = /^[a-f0-9]{64}$/;
const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const CORRECTION_KIND = "captured_frame_semantic_correction";
const CORRECTION_ROOT = join("private-inputs", "captured-frame-semantic-corrections");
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

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function portablePath(path) {
  return path.split(sep).join("/");
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

function exactKeys(value, keys) {
  return Boolean(value) &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());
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

async function rollbackRebindTransaction({
  manifestPath,
  manifestBytes,
  candidatePath,
  candidateBytes,
  archivePath,
  temporaryManifest
}) {
  const failures = [];
  const attempt = async (operation) => {
    try {
      await operation();
    } catch (error) {
      failures.push(error);
    }
  };

  await attempt(() => writeFile(manifestPath, manifestBytes, { flag: "w" }));
  await attempt(async () => {
    if (await pathExists(archivePath)) {
      await rename(archivePath, candidatePath);
    }
  });
  await attempt(() => rm(temporaryManifest, { force: true }));
  await attempt(async () => {
    if (!(await readFile(manifestPath)).equals(manifestBytes)) {
      throw new Error(
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_ROLLBACK_VERIFY_FAILED"
      );
    }
  });
  await attempt(async () => {
    if (!(await readFile(candidatePath)).equals(candidateBytes)) {
      throw new Error(
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_ROLLBACK_VERIFY_FAILED"
      );
    }
  });
  await attempt(async () => {
    if (await pathExists(archivePath)) {
      throw new Error(
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_ARCHIVE_ROLLBACK_VERIFY_FAILED"
      );
    }
  });
  return failures;
}

function parseRequest(requestText) {
  let request;
  try {
    const text = String(requestText).trim();
    if (!text.startsWith("{") || !text.endsWith("}")) throw new Error();
    request = JSON.parse(text);
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REQUEST_INVALID");
  }
  if (
    !exactKeys(request, [
      "correctionSchemaVersion",
      "authorizationRef",
      "target",
      "frame",
      "evidenceReplacement",
      "exercise"
    ]) ||
    request.correctionSchemaVersion !== 1 ||
    !AUTHORIZATION_REF.test(String(request.authorizationRef)) ||
    !TARGET.test(String(request.target)) ||
    !exactKeys(request.frame, ["sha256", "reportedSeconds"]) ||
    !HASH.test(String(request.frame.sha256)) ||
    typeof request.frame.reportedSeconds !== "number" ||
    !Number.isFinite(request.frame.reportedSeconds) ||
    !exactKeys(request.evidenceReplacement, ["before", "after"]) ||
    typeof request.evidenceReplacement.before !== "string" ||
    request.evidenceReplacement.before.length === 0 ||
    typeof request.evidenceReplacement.after !== "string" ||
    request.evidenceReplacement.after.length === 0 ||
    request.evidenceReplacement.before === request.evidenceReplacement.after ||
    !exactKeys(request.exercise, ["name", "notes", "perSide"]) ||
    typeof request.exercise.name !== "string" ||
    request.exercise.name.length === 0 ||
    !(
      request.exercise.notes === null ||
      (typeof request.exercise.notes === "string" && request.exercise.notes.length > 0)
    ) ||
    typeof request.exercise.perSide !== "boolean"
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REQUEST_INVALID");
  }
  return request;
}

function parseRepairRequest(requestText) {
  let request;
  try {
    const text = String(requestText).trim();
    if (!text.startsWith("{") || !text.endsWith("}")) throw new Error();
    request = JSON.parse(text);
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_REQUEST_INVALID");
  }
  if (
    !exactKeys(request, [
      "repairSchemaVersion",
      "authorizationRef",
      "target",
      "frame",
      "evidenceReplacement",
      "exercise"
    ]) ||
    request.repairSchemaVersion !== 1 ||
    !AUTHORIZATION_REF.test(String(request.authorizationRef)) ||
    !TARGET.test(String(request.target)) ||
    !exactKeys(request.frame, ["sha256", "reportedSeconds"]) ||
    !HASH.test(String(request.frame.sha256)) ||
    typeof request.frame.reportedSeconds !== "number" ||
    !Number.isFinite(request.frame.reportedSeconds) ||
    !exactKeys(request.evidenceReplacement, ["before", "after"]) ||
    typeof request.evidenceReplacement.before !== "string" ||
    request.evidenceReplacement.before.length === 0 ||
    typeof request.evidenceReplacement.after !== "string" ||
    request.evidenceReplacement.after.length === 0 ||
    request.evidenceReplacement.before === request.evidenceReplacement.after ||
    !exactKeys(request.exercise, ["name", "notes", "perSide"]) ||
    typeof request.exercise.name !== "string" ||
    request.exercise.name.length === 0 ||
    !(
      request.exercise.notes === null ||
      (typeof request.exercise.notes === "string" && request.exercise.notes.length > 0)
    ) ||
    typeof request.exercise.perSide !== "boolean"
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_REQUEST_INVALID");
  }
  return request;
}

function parseExactJsonDocument(text, code) {
  const trimmed = String(text).trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) throw new Error(code);
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new Error(code);
  }
}

function validateRejectedCorrectionWrapper({
  wrapperText,
  inputTarget,
  draftTarget,
  exercises,
  targetIndex,
  originalExerciseName,
  correctedExerciseName,
  originalQwenJobIds,
  code = "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_REVIEW_INELIGIBLE"
}) {
  let wrapper;
  let result;
  try {
    wrapper = parseExactJsonDocument(wrapperText, code);
    if (
      wrapper.status !== "completed" ||
      wrapper.targetsVerified !== true ||
      typeof wrapper.jobId !== "string" ||
      wrapper.jobId.length === 0 ||
      wrapper.jobId.length > 120 ||
      originalQwenJobIds.includes(wrapper.jobId) ||
      !Array.isArray(wrapper.attempts) ||
      wrapper.attempts.length === 0
    ) {
      throw new Error(code);
    }
    const lastAttempt = wrapper.attempts.at(-1);
    const toolCalls = wrapper.attempts.flatMap((attempt) =>
      Array.isArray(attempt?.toolCalls) ? attempt.toolCalls : []
    );
    const authorizedTargets = new Set([inputTarget, draftTarget]);
    if (
      lastAttempt?.outcome !== "completed" ||
      lastAttempt.toolBoundaryVerified !== true ||
      toolCalls.length !== 2 ||
      toolCalls.some(
        (call) => call?.name !== "read_file" || !authorizedTargets.has(call.path)
      ) ||
      new Set(toolCalls.map(({ path }) => path)).size !== 2
    ) {
      throw new Error(code);
    }
    result = parseExactJsonDocument(wrapper.rawOutput, code);
    if (
      !exactKeys(result, [
        "reviewSchemaVersion",
        "verdict",
        "summary",
        "checks",
        "exerciseChecks",
        "blockedReasons"
      ]) ||
      result.reviewSchemaVersion !== 2 ||
      result.verdict !== "reject" ||
      typeof result.summary !== "string" ||
      result.summary.length === 0 ||
      !exactKeys(result.checks, QWEN_CHECK_NAMES) ||
      result.checks.exerciseIdentity !== "unsupported" ||
      QWEN_CHECK_NAMES.some(
        (name) => name !== "exerciseIdentity" && result.checks[name] !== "supported"
      ) ||
      !Array.isArray(result.exerciseChecks) ||
      result.exerciseChecks.length !== exercises.length ||
      !Array.isArray(result.blockedReasons) ||
      result.blockedReasons.length === 0 ||
      result.blockedReasons.some(
        (reason) => typeof reason !== "string" || reason.length === 0
      )
    ) {
      throw new Error(code);
    }
    for (const [index, check] of result.exerciseChecks.entries()) {
      const expectedStatus = index === targetIndex ? "unsupported" : "supported";
      if (
        !exactKeys(check, ["name", "status", "evidenceRef", "note"]) ||
        check.name !== exercises[index].name ||
        check.status !== expectedStatus ||
        typeof check.evidenceRef !== "string" ||
        check.evidenceRef.length === 0 ||
        typeof check.note !== "string" ||
        check.note.length === 0
      ) {
        throw new Error(code);
      }
    }
    const explanation = [
      result.summary,
      ...result.blockedReasons,
      result.exerciseChecks[targetIndex].note
    ].join(" ");
    if (
      !/(?:inconsisten|contradict)/i.test(explanation) ||
      !explanation.includes(originalExerciseName) ||
      !explanation.includes(correctedExerciseName)
    ) {
      throw new Error(code);
    }
  } catch (error) {
    if (error?.message === code) throw error;
    throw new Error(code);
  }
  const wrapperBytes = Buffer.from(stableJsonStringify(wrapper));
  return {
    wrapper,
    wrapperBytes,
    jobId: wrapper.jobId,
    resultSha256: sha256(Buffer.from(stableJsonStringify(result)))
  };
}

async function confinedFile(rootDir, directory, path, code) {
  const base = await realpath(join(rootDir, directory));
  let target;
  try {
    target = await realpath(resolve(path));
  } catch (error) {
    throw new Error(`${code}: ${error.code ?? "read error"}`);
  }
  if (target === base || !isInside(base, target)) throw new Error(code);
  return target;
}

function readJsonBytes(bytes, code) {
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error(code);
  }
}

function qwenCompletionMetadata(review) {
  const repairIds = review.contractRepair?.repairJobIds ?? [];
  const goalCorrection = review.goalCorrection;
  if (
    typeof review.jobId !== "string" ||
    review.jobId.length === 0 ||
    !Array.isArray(repairIds) ||
    repairIds.length > 2 ||
    repairIds.some((jobId) => typeof jobId !== "string" || jobId.length === 0) ||
    (goalCorrection && (
      !exactKeys(goalCorrection, [
        "schemaVersion",
        "initialReviewJobId",
        "initialReviewSha256",
        "totalQwenCompletions"
      ]) ||
      goalCorrection.schemaVersion !== 1 ||
      typeof goalCorrection.initialReviewJobId !== "string" ||
      goalCorrection.initialReviewJobId.length === 0 ||
      goalCorrection.initialReviewJobId === review.jobId ||
      !HASH.test(String(goalCorrection.initialReviewSha256)) ||
      goalCorrection.totalQwenCompletions !== 2 + repairIds.length ||
      goalCorrection.totalQwenCompletions > 4
    ))
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEW_INVALID");
  }
  const jobIds = [
    review.jobId,
    ...repairIds,
    ...(goalCorrection ? [goalCorrection.initialReviewJobId] : [])
  ];
  if (new Set(jobIds).size !== jobIds.length) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEW_INVALID");
  }
  return { count: jobIds.length, jobIds };
}

function qwenCompletionCount(review) {
  return qwenCompletionMetadata(review).count;
}

function findExercise(routine, target) {
  const [blockOrder, exerciseOrder] = target.split("-").map(Number);
  const block = routine.blocks.find(({ order }) => order === blockOrder);
  const exercise = block?.exercises.find(({ order }) => order === exerciseOrder);
  if (!exercise) throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_TARGET_INVALID");
  return { blockOrder, exerciseOrder, exercise };
}

function validateReviewedTriple({
  resolvedRoot,
  inputPath,
  inputBytes,
  draftPath,
  draftBytes,
  routine,
  reviewPath,
  reviewBytes,
  review
}) {
  const inputRelativePath = portablePath(relative(resolvedRoot, inputPath));
  const draftRelativePath = portablePath(relative(resolvedRoot, draftPath));
  const reviewRelativePath = portablePath(relative(resolvedRoot, reviewPath));
  const expectedName = `${routine.source?.videoId}--${routine.id}.json`;
  if (
    routine.status !== "reviewed" ||
    routine.contentAuthority?.mode !== "source_evidenced" ||
    routine.provenance?.inputType !== "manual_observation" ||
    routine.provenance.inputSha256 !== sha256(inputBytes) ||
    basename(draftPath) !== expectedName ||
    basename(reviewPath) !== expectedName ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source.videoId ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.reviewedDraftSha256 !== sha256(draftBytes)
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEWED_TRIPLE_INVALID");
  }
  const reviewCompletionCount = qwenCompletionCount(review);
  if (review.goalCorrection) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_GOAL_CORRECTION_CONFLICT");
  }
  return {
    inputRelativePath,
    draftRelativePath,
    reviewRelativePath,
    qwenCompletionCount: reviewCompletionCount,
    reviewJobId: review.jobId,
    inputSha256: sha256(inputBytes),
    draftSha256: sha256(draftBytes),
    reviewSha256: sha256(reviewBytes)
  };
}

async function validateManifest({
  resolvedRoot,
  manifestPath,
  manifestBytes,
  manifest,
  routine,
  binding,
  request
}) {
  const manifestRelativePath = portablePath(relative(resolvedRoot, manifestPath));
  const expectedManifestPath = portablePath(join(
    "private-inputs",
    "exercise-media-candidates",
    routine.id,
    "manifest.json"
  ));
  if (
    manifestRelativePath !== expectedManifestPath ||
    manifest.captureManifestVersion !== 2 ||
    manifest.routineId !== routine.id ||
    manifest.videoId !== routine.source.videoId ||
    manifest.invocationCount !== 3 ||
    manifest.inputPath !== binding.inputRelativePath ||
    manifest.inputSha256 !== binding.inputSha256 ||
    manifest.draftPath !== binding.draftRelativePath ||
    manifest.draftSha256 !== binding.draftSha256 ||
    manifest.reviewPath !== binding.reviewRelativePath ||
    manifest.reviewSha256 !== binding.reviewSha256 ||
    !Array.isArray(manifest.entries)
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID");
  }
  const entry = manifest.entries.find(({ target }) => target === request.target);
  if (!entry) throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_TARGET_INVALID");
  const { blockOrder, exerciseOrder, exercise } = findExercise(routine, request.target);
  const expectedCandidatePath = portablePath(join(
    "private-inputs",
    "exercise-media-candidates",
    routine.id,
    `${request.target}.png`
  ));
  if (
    entry.blockOrder !== blockOrder ||
    entry.exerciseOrder !== exerciseOrder ||
    entry.exerciseName !== exercise.name ||
    entry.evidenceStartSeconds !== exercise.evidence.startSeconds ||
    entry.evidenceEndSeconds !== exercise.evidence.endSeconds ||
    entry.candidatePath !== expectedCandidatePath
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID");
  }
  const candidatePath = await confinedFile(
    resolvedRoot,
    join("private-inputs", "exercise-media-candidates", routine.id),
    join(resolvedRoot, ...String(entry.candidatePath).split("/")),
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_FRAME_INVALID"
  );
  const candidateBytes = await readFile(candidatePath);
  if (
    entry.sha256 !== sha256(candidateBytes) ||
    request.frame.sha256 !== entry.sha256 ||
    request.frame.reportedSeconds !== entry.reportedSeconds ||
    typeof entry.reportedSeconds !== "number" ||
    entry.reportedSeconds < entry.evidenceStartSeconds ||
    entry.reportedSeconds > entry.evidenceEndSeconds
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_FRAME_MISMATCH");
  }
  return {
    manifestRelativePath,
    manifestSha256: sha256(manifestBytes),
    candidatePath: portablePath(relative(resolvedRoot, candidatePath)),
    candidateSha256: sha256(candidateBytes),
    entry
  };
}

function replaceExactlyOnce(text, before, after) {
  const first = text.indexOf(before);
  if (first === -1 || text.indexOf(before, first + before.length) !== -1) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_EVIDENCE_MISMATCH");
  }
  return `${text.slice(0, first)}${after}${text.slice(first + before.length)}`;
}

export async function prepareCapturedFrameSemanticCorrection({
  rootDir = process.cwd(),
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  requestText,
  correctedAt = new Date().toISOString()
}) {
  const request = parseRequest(requestText);
  if (typeof correctedAt !== "string" || !Number.isFinite(Date.parse(correctedAt))) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [confinedInput, confinedDraft, confinedReview, confinedManifest] = await Promise.all([
    confinedFile(resolvedRoot, "private-inputs", inputPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_INPUT_INVALID"),
    confinedFile(resolvedRoot, join("data", "drafts"), draftPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_DRAFT_INVALID"),
    confinedFile(resolvedRoot, join("data", "reviews"), reviewPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEW_INVALID"),
    confinedFile(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID")
  ]);
  const [inputBytes, draftBytes, reviewBytes, manifestBytes] = await Promise.all([
    readFile(confinedInput),
    readFile(confinedDraft),
    readFile(confinedReview),
    readFile(confinedManifest)
  ]);
  const routine = readJsonBytes(draftBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_DRAFT_INVALID");
  const review = readJsonBytes(reviewBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEW_INVALID");
  const manifest = readJsonBytes(manifestBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID");
  validateRoutine(routine);
  const binding = validateReviewedTriple({
    resolvedRoot,
    inputPath: confinedInput,
    inputBytes,
    draftPath: confinedDraft,
    draftBytes,
    routine,
    reviewPath: confinedReview,
    reviewBytes,
    review
  });
  const frame = await validateManifest({
    resolvedRoot,
    manifestPath: confinedManifest,
    manifestBytes,
    manifest,
    routine,
    binding,
    request
  });
  const { blockOrder, exerciseOrder, exercise } = findExercise(routine, request.target);
  if (
    exercise.name === request.exercise.name &&
    exercise.notes === request.exercise.notes &&
    exercise.prescription.perSide === request.exercise.perSide
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_NO_CHANGE");
  }

  const correctedInputText = replaceExactlyOnce(
    inputBytes.toString("utf8"),
    request.evidenceReplacement.before,
    request.evidenceReplacement.after
  );
  const correctedInputBytes = Buffer.from(correctedInputText);
  const corrected = structuredClone(routine);
  const correctedExercise = corrected.blocks
    .find(({ order }) => order === blockOrder)
    .exercises.find(({ order }) => order === exerciseOrder);
  correctedExercise.name = request.exercise.name;
  correctedExercise.notes = request.exercise.notes;
  correctedExercise.prescription.perSide = request.exercise.perSide;
  corrected.status = "draft";
  corrected.review = null;
  corrected.provenance.inputSha256 = sha256(correctedInputBytes);
  validateRoutine(corrected);
  const correctedDraftBytes = Buffer.from(stableJsonStringify(corrected));

  const correctionRoot = join(resolvedRoot, CORRECTION_ROOT);
  await mkdir(correctionRoot, { recursive: true });
  const confinedCorrectionRoot = await realpath(correctionRoot);
  const correctionDirectory = join(confinedCorrectionRoot, routine.id);
  if (await pathExists(correctionDirectory)) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_LIMIT_REACHED");
  }
  const correctionRelativePath = portablePath(join(CORRECTION_ROOT, routine.id, "correction.json"));
  const correctedInputRelativePath = portablePath(join(CORRECTION_ROOT, routine.id, "corrected-input.md"));
  const inputArchiveRelativePath = portablePath(join(CORRECTION_ROOT, routine.id, "original-input.md"));
  const draftArchiveRelativePath = portablePath(join(CORRECTION_ROOT, routine.id, "original-draft.json"));
  const reviewArchiveRelativePath = portablePath(join(CORRECTION_ROOT, routine.id, "original-review.json"));
  const correctedDraftArchiveRelativePath = portablePath(join(
    CORRECTION_ROOT,
    routine.id,
    "corrected-draft.json"
  ));
  const audit = {
    correctionSchemaVersion: 1,
    correctionKind: CORRECTION_KIND,
    authorizationRef: request.authorizationRef,
    correctedAt,
    routineId: routine.id,
    videoId: routine.source.videoId,
    target: request.target,
    frame: {
      manifestPath: frame.manifestRelativePath,
      manifestSha256: frame.manifestSha256,
      candidatePath: frame.candidatePath,
      sha256: frame.candidateSha256,
      reportedSeconds: frame.entry.reportedSeconds,
      evidenceStartSeconds: frame.entry.evidenceStartSeconds,
      evidenceEndSeconds: frame.entry.evidenceEndSeconds
    },
    original: {
      inputPath: binding.inputRelativePath,
      inputSha256: binding.inputSha256,
      inputArchivePath: inputArchiveRelativePath,
      draftPath: binding.draftRelativePath,
      draftSha256: binding.draftSha256,
      draftArchivePath: draftArchiveRelativePath,
      reviewPath: binding.reviewRelativePath,
      reviewSha256: binding.reviewSha256,
      reviewArchivePath: reviewArchiveRelativePath,
      reviewJobId: binding.reviewJobId,
      qwenCompletionCount: binding.qwenCompletionCount
    },
    corrected: {
      inputPath: correctedInputRelativePath,
      inputSha256: sha256(correctedInputBytes),
      draftPath: binding.draftRelativePath,
      draftSha256: sha256(correctedDraftBytes),
      draftArchivePath: correctedDraftArchiveRelativePath
    },
    changes: {
      evidenceReplacement: request.evidenceReplacement,
      exercise: {
        before: {
          name: exercise.name,
          notes: exercise.notes,
          perSide: exercise.prescription.perSide
        },
        after: request.exercise
      }
    }
  };
  const stagingDirectory = await mkdtemp(join(confinedCorrectionRoot, `.${routine.id}-`));
  try {
    await Promise.all([
      writeFile(join(stagingDirectory, "original-input.md"), inputBytes, { flag: "wx" }),
      writeFile(join(stagingDirectory, "original-draft.json"), draftBytes, { flag: "wx" }),
      writeFile(join(stagingDirectory, "corrected-input.md"), correctedInputBytes, { flag: "wx" }),
      writeFile(join(stagingDirectory, "corrected-draft.json"), correctedDraftBytes, { flag: "wx" }),
      writeFile(join(stagingDirectory, "correction.json"), stableJsonStringify(audit), {
        encoding: "utf8",
        flag: "wx"
      })
    ]);
    await rename(stagingDirectory, correctionDirectory);
  } catch (error) {
    await rm(stagingDirectory, { recursive: true, force: true });
    throw error;
  }

  const archivedReviewPath = join(correctionDirectory, "original-review.json");
  try {
    await rename(confinedReview, archivedReviewPath);
  } catch (error) {
    await rm(correctionDirectory, { recursive: true, force: true });
    throw error;
  }
  try {
    await writeFile(confinedDraft, correctedDraftBytes, { flag: "w" });
    if (
      sha256(await readFile(confinedDraft)) !== audit.corrected.draftSha256 ||
      sha256(await readFile(join(correctionDirectory, "corrected-input.md"))) !==
        audit.corrected.inputSha256 ||
      sha256(await readFile(archivedReviewPath)) !== audit.original.reviewSha256
    ) {
      throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_WRITE_VERIFY_FAILED");
    }
  } catch (error) {
    const rollbackErrors = [];
    try {
      await writeFile(confinedDraft, draftBytes, { flag: "w" });
      if (!Buffer.from(await readFile(confinedDraft)).equals(draftBytes)) {
        throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_DRAFT_ROLLBACK_VERIFY_FAILED");
      }
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    try {
      await rename(archivedReviewPath, confinedReview);
      if (!Buffer.from(await readFile(confinedReview)).equals(reviewBytes)) {
        throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REVIEW_ROLLBACK_VERIFY_FAILED");
      }
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    if (rollbackErrors.length > 0) {
      throw new AggregateError(
        [error, ...rollbackErrors],
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_ROLLBACK_FAILED"
      );
    }
    await rm(correctionDirectory, { recursive: true, force: true });
    throw error;
  }

  return {
    target: request.target,
    correctionRelativePath,
    correctedInputRelativePath,
    draftRelativePath: binding.draftRelativePath,
    archivedReviewRelativePath: reviewArchiveRelativePath
  };
}

export async function repairCapturedFrameSemanticCorrection({
  rootDir = process.cwd(),
  correctionPath,
  manifestPath,
  draftPath,
  rejectedWrapperText,
  requestText,
  repairedAt = new Date().toISOString()
}) {
  const request = parseRepairRequest(requestText);
  if (typeof repairedAt !== "string" || !Number.isFinite(Date.parse(repairedAt))) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [confinedCorrection, confinedManifest, confinedDraft] = await Promise.all([
    confinedFile(
      resolvedRoot,
      CORRECTION_ROOT,
      correctionPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
    ),
    confinedFile(
      resolvedRoot,
      join("private-inputs", "exercise-media-candidates"),
      manifestPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_MANIFEST_INVALID"
    ),
    confinedFile(
      resolvedRoot,
      join("data", "drafts"),
      draftPath,
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_DRAFT_INVALID"
    )
  ]);
  if (basename(confinedCorrection) !== "correction.json") {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID");
  }
  const correctionBytes = await readFile(confinedCorrection);
  const audit = readJsonBytes(
    correctionBytes,
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
  );
  if (Object.hasOwn(audit, "repair")) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_LIMIT_REACHED");
  }
  const correctionDirectory = dirname(confinedCorrection);
  const correctedInputPath = await confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    join(resolvedRoot, ...String(audit.corrected?.inputPath).split("/")),
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
  );
  const [correctedInputBytes, currentDraftBytes] = await Promise.all([
    readFile(correctedInputPath),
    readFile(confinedDraft)
  ]);
  const currentCandidate = readJsonBytes(
    currentDraftBytes,
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_DRAFT_INVALID"
  );
  validateRoutine(currentCandidate);
  const prepared = await readPreparedCapturedFrameSemanticCorrection({
    rootDir: resolvedRoot,
    correctionPath: confinedCorrection,
    inputPath: correctedInputPath,
    inputBytes: correctedInputBytes,
    draftPath: confinedDraft,
    draftBytes: currentDraftBytes,
    candidate: currentCandidate
  });
  if (
    await realpath(confinedManifest) !==
      await realpath(join(resolvedRoot, ...audit.frame.manifestPath.split("/"))) ||
    request.target !== audit.target ||
    request.frame.sha256 !== audit.frame.sha256 ||
    request.frame.reportedSeconds !== audit.frame.reportedSeconds ||
    stableJsonStringify(request.exercise) !==
      stableJsonStringify(audit.changes.exercise.after)
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
  }

  let expectedReplacement;
  try {
    expectedReplacement = replaceExactlyOnce(
      request.evidenceReplacement.before,
      audit.changes.evidenceReplacement.before,
      audit.changes.evidenceReplacement.after
    );
    expectedReplacement = replaceExactlyOnce(
      expectedReplacement,
      audit.changes.exercise.before.name,
      audit.changes.exercise.after.name
    );
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
  }
  if (expectedReplacement !== request.evidenceReplacement.after) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
  }

  const originalInputPath = await confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    join(resolvedRoot, ...audit.original.inputArchivePath.split("/")),
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
  );
  const originalDraftPath = await confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    join(resolvedRoot, ...audit.original.draftArchivePath.split("/")),
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
  );
  const [originalInputBytes, originalDraftBytes] = await Promise.all([
    readFile(originalInputPath),
    readFile(originalDraftPath)
  ]);
  let repairedInputText;
  try {
    repairedInputText = replaceExactlyOnce(
      originalInputBytes.toString("utf8"),
      request.evidenceReplacement.before,
      request.evidenceReplacement.after
    );
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
  }
  const repairedInputBytes = Buffer.from(repairedInputText);
  if (repairedInputBytes.equals(correctedInputBytes)) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
  }

  const originalCandidate = readJsonBytes(
    originalDraftBytes,
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_AUDIT_INVALID"
  );
  const repairedCandidate = structuredClone(originalCandidate);
  const { blockOrder, exerciseOrder } = findExercise(repairedCandidate, request.target);
  const repairedExercise = repairedCandidate.blocks
    .find(({ order }) => order === blockOrder)
    .exercises.find(({ order }) => order === exerciseOrder);
  repairedExercise.name = request.exercise.name;
  repairedExercise.notes = request.exercise.notes;
  repairedExercise.prescription.perSide = request.exercise.perSide;
  repairedCandidate.status = "draft";
  repairedCandidate.review = null;
  repairedCandidate.provenance.inputSha256 = sha256(repairedInputBytes);
  validateRoutine(repairedCandidate);
  const repairedDraftBytes = Buffer.from(stableJsonStringify(repairedCandidate));
  const targetIndex = repairedCandidate.blocks
    .flatMap((block) => block.exercises.map((exercise) => ({
      key: `${block.order}-${exercise.order}`,
      exercise
    })))
    .findIndex(({ key }) => key === request.target);
  const rejected = validateRejectedCorrectionWrapper({
    wrapperText: rejectedWrapperText,
    inputTarget: audit.corrected.inputPath,
    draftTarget: audit.corrected.draftPath,
    exercises: currentCandidate.blocks.flatMap(({ exercises }) => exercises),
    targetIndex,
    originalExerciseName: audit.changes.exercise.before.name,
    correctedExerciseName: audit.changes.exercise.after.name,
    originalQwenJobIds: prepared.originalQwenJobIds
  });

  const repairRelativeBase = portablePath(relative(resolvedRoot, correctionDirectory));
  const repairPaths = {
    initialCorrectionPath: `${repairRelativeBase}/initial-correction.json`,
    initialCorrectedInputPath: `${repairRelativeBase}/initial-corrected-input.md`,
    initialCorrectedDraftPath: `${repairRelativeBase}/initial-corrected-draft.json`,
    rejectedReviewPath: `${repairRelativeBase}/rejected-review.json`
  };
  const finalPaths = Object.fromEntries(Object.entries(repairPaths).map(([key, value]) => [
    key,
    join(resolvedRoot, ...value.split("/"))
  ]));
  if ((await Promise.all(Object.values(finalPaths).map(pathExists))).some(Boolean)) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_LIMIT_REACHED");
  }

  const nextAudit = {
    ...audit,
    corrected: {
      ...audit.corrected,
      inputSha256: sha256(repairedInputBytes),
      draftSha256: sha256(repairedDraftBytes)
    },
    changes: {
      evidenceReplacement: request.evidenceReplacement,
      exercise: {
        before: audit.changes.exercise.before,
        after: request.exercise
      }
    },
    repair: {
      schemaVersion: 1,
      authorizationRef: request.authorizationRef,
      repairedAt,
      ...repairPaths,
      initialCorrectionSha256: sha256(correctionBytes),
      initialCorrectedInputSha256: sha256(correctedInputBytes),
      initialCorrectedDraftSha256: sha256(currentDraftBytes),
      rejectedReviewSha256: sha256(rejected.wrapperBytes),
      rejectedReviewResultSha256: rejected.resultSha256,
      rejectedReviewJobId: rejected.jobId,
      qwenCompletionCount: 1
    }
  };
  const nextAuditBytes = Buffer.from(stableJsonStringify(nextAudit));
  const correctedDraftArchivePath = join(
    resolvedRoot,
    ...audit.corrected.draftArchivePath.split("/")
  );
  const archiveWrites = [
    [finalPaths.initialCorrectionPath, correctionBytes],
    [finalPaths.initialCorrectedInputPath, correctedInputBytes],
    [finalPaths.initialCorrectedDraftPath, currentDraftBytes],
    [finalPaths.rejectedReviewPath, rejected.wrapperBytes]
  ];
  try {
    for (const [path, bytes] of archiveWrites) {
      await writeFile(path, bytes, { flag: "wx" });
    }
    await writeFile(confinedCorrection, nextAuditBytes, { flag: "w" });
    await writeFile(correctedInputPath, repairedInputBytes, { flag: "w" });
    await writeFile(correctedDraftArchivePath, repairedDraftBytes, { flag: "w" });
    await writeFile(confinedDraft, repairedDraftBytes, { flag: "w" });
    const verified = await Promise.all([
      readFile(confinedCorrection),
      readFile(correctedInputPath),
      readFile(correctedDraftArchivePath),
      readFile(confinedDraft),
      ...archiveWrites.map(([path]) => readFile(path))
    ]);
    if (
      !verified[0].equals(nextAuditBytes) ||
      !verified[1].equals(repairedInputBytes) ||
      !verified[2].equals(repairedDraftBytes) ||
      !verified[3].equals(repairedDraftBytes) ||
      archiveWrites.some(([, bytes], index) => !verified[index + 4].equals(bytes))
    ) {
      throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_WRITE_VERIFY_FAILED");
    }
  } catch (error) {
    const rollbackFailures = [];
    const restore = async (path, bytes) => {
      try {
        await writeFile(path, bytes, { flag: "w" });
        if (!(await readFile(path)).equals(bytes)) {
          throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_ROLLBACK_VERIFY_FAILED");
        }
      } catch (rollbackError) {
        rollbackFailures.push(rollbackError);
      }
    };
    await restore(confinedCorrection, correctionBytes);
    await restore(correctedInputPath, correctedInputBytes);
    await restore(correctedDraftArchivePath, currentDraftBytes);
    await restore(confinedDraft, currentDraftBytes);
    for (const [path] of archiveWrites) {
      try {
        await rm(path, { force: true });
      } catch (rollbackError) {
        rollbackFailures.push(rollbackError);
      }
    }
    if (rollbackFailures.length > 0) {
      throw new AggregateError(
        [error, ...rollbackFailures],
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_ROLLBACK_FAILED"
      );
    }
    throw error;
  }

  return {
    target: request.target,
    correctionRelativePath: portablePath(relative(resolvedRoot, confinedCorrection)),
    correctedInputRelativePath: audit.corrected.inputPath,
    draftRelativePath: audit.corrected.draftPath,
    rejectedReviewJobId: rejected.jobId
  };
}

async function validateRepairAuditHistory({ resolvedRoot, audit, correctionPath }) {
  if (!Object.hasOwn(audit, "repair")) {
    return { additionalQwenCompletions: 0, rejectedReviewJobIds: [] };
  }
  const repair = audit.repair;
  const base = portablePath(join(CORRECTION_ROOT, audit.routineId));
  if (
    !exactKeys(repair, [
      "schemaVersion",
      "authorizationRef",
      "repairedAt",
      "initialCorrectionPath",
      "initialCorrectionSha256",
      "initialCorrectedInputPath",
      "initialCorrectedInputSha256",
      "initialCorrectedDraftPath",
      "initialCorrectedDraftSha256",
      "rejectedReviewPath",
      "rejectedReviewSha256",
      "rejectedReviewResultSha256",
      "rejectedReviewJobId",
      "qwenCompletionCount"
    ]) ||
    repair.schemaVersion !== 1 ||
    !AUTHORIZATION_REF.test(String(repair.authorizationRef)) ||
    typeof repair.repairedAt !== "string" ||
    !Number.isFinite(Date.parse(repair.repairedAt)) ||
    repair.initialCorrectionPath !== `${base}/initial-correction.json` ||
    repair.initialCorrectedInputPath !== `${base}/initial-corrected-input.md` ||
    repair.initialCorrectedDraftPath !== `${base}/initial-corrected-draft.json` ||
    repair.rejectedReviewPath !== `${base}/rejected-review.json` ||
    !HASH.test(String(repair.initialCorrectionSha256)) ||
    !HASH.test(String(repair.initialCorrectedInputSha256)) ||
    !HASH.test(String(repair.initialCorrectedDraftSha256)) ||
    !HASH.test(String(repair.rejectedReviewSha256)) ||
    !HASH.test(String(repair.rejectedReviewResultSha256)) ||
    typeof repair.rejectedReviewJobId !== "string" ||
    repair.rejectedReviewJobId.length === 0 ||
    repair.qwenCompletionCount !== 1 ||
    portablePath(relative(resolvedRoot, correctionPath)) !== `${base}/correction.json`
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const paths = await Promise.all([
    repair.initialCorrectionPath,
    repair.initialCorrectedInputPath,
    repair.initialCorrectedDraftPath,
    repair.rejectedReviewPath
  ].map((path) => confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    join(resolvedRoot, ...path.split("/")),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  )));
  const [initialCorrectionBytes, initialInputBytes, initialDraftBytes, rejectedBytes] =
    await Promise.all(paths.map((path) => readFile(path)));
  if (
    sha256(initialCorrectionBytes) !== repair.initialCorrectionSha256 ||
    sha256(initialInputBytes) !== repair.initialCorrectedInputSha256 ||
    sha256(initialDraftBytes) !== repair.initialCorrectedDraftSha256 ||
    sha256(rejectedBytes) !== repair.rejectedReviewSha256
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const initialAudit = readJsonBytes(
    initialCorrectionBytes,
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const initialCandidate = readJsonBytes(
    initialDraftBytes,
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  try {
    validateRoutine(initialCandidate);
  } catch {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  if (
    Object.hasOwn(initialAudit, "repair") ||
    initialAudit.correctionSchemaVersion !== 1 ||
    initialAudit.correctionKind !== CORRECTION_KIND ||
    initialAudit.routineId !== audit.routineId ||
    initialAudit.videoId !== audit.videoId ||
    initialAudit.target !== audit.target ||
    stableJsonStringify(initialAudit.frame) !== stableJsonStringify(audit.frame) ||
    stableJsonStringify(initialAudit.original) !== stableJsonStringify(audit.original) ||
    initialAudit.corrected?.inputPath !== audit.corrected.inputPath ||
    initialAudit.corrected?.draftPath !== audit.corrected.draftPath ||
    initialAudit.corrected?.inputSha256 !== sha256(initialInputBytes) ||
    initialAudit.corrected?.draftSha256 !== sha256(initialDraftBytes) ||
    stableJsonStringify(initialAudit.changes.exercise.before) !==
      stableJsonStringify(audit.changes.exercise.before) ||
    stableJsonStringify(initialAudit.changes.exercise.after) !==
      stableJsonStringify(audit.changes.exercise.after)
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  let expectedAfter;
  try {
    expectedAfter = replaceExactlyOnce(
      audit.changes.evidenceReplacement.before,
      initialAudit.changes.evidenceReplacement.before,
      initialAudit.changes.evidenceReplacement.after
    );
    expectedAfter = replaceExactlyOnce(
      expectedAfter,
      initialAudit.changes.exercise.before.name,
      initialAudit.changes.exercise.after.name
    );
  } catch {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  if (expectedAfter !== audit.changes.evidenceReplacement.after) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const archivedReviewPath = await confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    join(resolvedRoot, ...audit.original.reviewArchivePath.split("/")),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const archivedReview = readJsonBytes(
    await readFile(archivedReviewPath),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const originalQwenJobIds = qwenCompletionMetadata(archivedReview).jobIds;
  const targetIndex = initialCandidate.blocks
    .flatMap((block) => block.exercises.map((exercise) => ({
      key: `${block.order}-${exercise.order}`,
      exercise
    })))
    .findIndex(({ key }) => key === audit.target);
  if (targetIndex < 0) throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  const rejected = validateRejectedCorrectionWrapper({
    wrapperText: rejectedBytes.toString("utf8"),
    inputTarget: initialAudit.corrected.inputPath,
    draftTarget: initialAudit.corrected.draftPath,
    exercises: initialCandidate.blocks.flatMap(({ exercises }) => exercises),
    targetIndex,
    originalExerciseName: initialAudit.changes.exercise.before.name,
    correctedExerciseName: initialAudit.changes.exercise.after.name,
    originalQwenJobIds,
    code: "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  });
  if (
    rejected.jobId !== repair.rejectedReviewJobId ||
    rejected.resultSha256 !== repair.rejectedReviewResultSha256
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  return {
    additionalQwenCompletions: 1,
    rejectedReviewJobIds: [rejected.jobId]
  };
}

export async function readPreparedCapturedFrameSemanticCorrection({
  rootDir = process.cwd(),
  correctionPath,
  inputPath,
  inputBytes,
  draftPath,
  draftBytes,
  candidate
}) {
  const resolvedRoot = await realpath(rootDir);
  const confinedCorrection = await confinedFile(
    resolvedRoot,
    CORRECTION_ROOT,
    correctionPath,
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  if (basename(confinedCorrection) !== "correction.json") {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const auditBytes = await readFile(confinedCorrection);
  const audit = readJsonBytes(auditBytes, "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  const inputRelativePath = portablePath(relative(resolvedRoot, inputPath));
  const draftRelativePath = portablePath(relative(resolvedRoot, draftPath));
  const auditRelativePath = portablePath(relative(resolvedRoot, confinedCorrection));
  const correctionBase = portablePath(join(CORRECTION_ROOT, candidate.id));
  const expectedKeys = [
    "correctionSchemaVersion",
    "correctionKind",
    "authorizationRef",
    "correctedAt",
    "routineId",
    "videoId",
    "target",
    "frame",
    "original",
    "corrected",
    "changes"
  ];
  if (Object.hasOwn(audit, "repair")) expectedKeys.push("repair");
  if (
    !exactKeys(audit, expectedKeys) ||
    audit.correctionSchemaVersion !== 1 ||
    audit.correctionKind !== CORRECTION_KIND ||
    !AUTHORIZATION_REF.test(String(audit.authorizationRef)) ||
    typeof audit.correctedAt !== "string" ||
    !Number.isFinite(Date.parse(audit.correctedAt)) ||
    audit.routineId !== candidate.id ||
    audit.videoId !== candidate.source.videoId ||
    !TARGET.test(String(audit.target)) ||
    auditRelativePath !== `${correctionBase}/correction.json` ||
    !exactKeys(audit.frame, [
      "manifestPath",
      "manifestSha256",
      "candidatePath",
      "sha256",
      "reportedSeconds",
      "evidenceStartSeconds",
      "evidenceEndSeconds"
    ]) ||
    audit.frame.manifestPath !==
      `private-inputs/exercise-media-candidates/${candidate.id}/manifest.json` ||
    audit.frame.candidatePath !==
      `private-inputs/exercise-media-candidates/${candidate.id}/${audit.target}.png` ||
    !HASH.test(String(audit.frame.manifestSha256)) ||
    !HASH.test(String(audit.frame.sha256)) ||
    typeof audit.frame.reportedSeconds !== "number" ||
    audit.frame.reportedSeconds < audit.frame.evidenceStartSeconds ||
    audit.frame.reportedSeconds > audit.frame.evidenceEndSeconds ||
    !exactKeys(audit.original, [
      "inputPath",
      "inputSha256",
      "inputArchivePath",
      "draftPath",
      "draftSha256",
      "draftArchivePath",
      "reviewPath",
      "reviewSha256",
      "reviewArchivePath",
      "reviewJobId",
      "qwenCompletionCount"
    ]) ||
    audit.original.inputArchivePath !== `${correctionBase}/original-input.md` ||
    audit.original.draftArchivePath !== `${correctionBase}/original-draft.json` ||
    audit.original.reviewArchivePath !== `${correctionBase}/original-review.json` ||
    audit.original.draftPath !== draftRelativePath ||
    audit.original.reviewPath !==
      `data/reviews/${candidate.source.videoId}--${candidate.id}.json` ||
    !HASH.test(String(audit.original.inputSha256)) ||
    !HASH.test(String(audit.original.draftSha256)) ||
    !HASH.test(String(audit.original.reviewSha256)) ||
    typeof audit.original.reviewJobId !== "string" ||
    audit.original.reviewJobId.length === 0 ||
    !exactKeys(audit.corrected, [
      "inputPath",
      "inputSha256",
      "draftPath",
      "draftSha256",
      "draftArchivePath"
    ]) ||
    audit.corrected?.inputPath !== inputRelativePath ||
    audit.corrected.inputPath !== `${correctionBase}/corrected-input.md` ||
    audit.corrected?.inputSha256 !== sha256(inputBytes) ||
    audit.corrected?.draftPath !== draftRelativePath ||
    audit.corrected?.draftSha256 !== sha256(draftBytes) ||
    audit.corrected.draftArchivePath !== `${correctionBase}/corrected-draft.json` ||
    !exactKeys(audit.changes, ["evidenceReplacement", "exercise"]) ||
    !exactKeys(audit.changes.evidenceReplacement, ["before", "after"]) ||
    typeof audit.changes.evidenceReplacement.before !== "string" ||
    typeof audit.changes.evidenceReplacement.after !== "string" ||
    !exactKeys(audit.changes.exercise, ["before", "after"]) ||
    !exactKeys(audit.changes.exercise.before, ["name", "notes", "perSide"]) ||
    !exactKeys(audit.changes.exercise.after, ["name", "notes", "perSide"]) ||
    candidate.provenance.inputSha256 !== sha256(inputBytes) ||
    candidate.status !== "draft" ||
    candidate.review !== null ||
    candidate.contentAuthority.mode !== "source_evidenced" ||
    !Number.isInteger(audit.original?.qwenCompletionCount) ||
    audit.original.qwenCompletionCount < 1 ||
    audit.original.qwenCompletionCount > 3
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const archiveChecks = [
    [audit.original.inputArchivePath, audit.original.inputSha256],
    [audit.original.draftArchivePath, audit.original.draftSha256],
    [audit.original.reviewArchivePath, audit.original.reviewSha256],
    [audit.corrected.draftArchivePath, audit.corrected.draftSha256]
  ];
  const archiveBytes = new Map();
  for (const [archivePath, expectedSha256] of archiveChecks) {
    const archived = await confinedFile(
      resolvedRoot,
      CORRECTION_ROOT,
      join(resolvedRoot, ...String(archivePath).split("/")),
      "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
    );
    const bytes = await readFile(archived);
    if (!HASH.test(String(expectedSha256)) || sha256(bytes) !== expectedSha256) {
      throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
    }
    archiveBytes.set(archivePath, bytes);
  }
  const archivedReview = readJsonBytes(
    archiveBytes.get(audit.original.reviewArchivePath),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const originalDraftBytes = archiveBytes.get(audit.original.draftArchivePath);
  const originalInputBytes = archiveBytes.get(audit.original.inputArchivePath);
  const originalDraft = readJsonBytes(
    originalDraftBytes,
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  try {
    validateRoutine(originalDraft);
  } catch {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  if (
    archivedReview.jobId !== audit.original.reviewJobId ||
    qwenCompletionCount(archivedReview) !== audit.original.qwenCompletionCount ||
    originalDraft.status !== "reviewed" ||
    originalDraft.contentAuthority?.mode !== "source_evidenced" ||
    originalDraft.provenance?.inputType !== "manual_observation" ||
    originalDraft.provenance.inputSha256 !== audit.original.inputSha256 ||
    originalDraft.id !== candidate.id ||
    originalDraft.source.videoId !== candidate.source.videoId ||
    archivedReview.verdict !== "approve" ||
    archivedReview.inputPath !== audit.original.inputPath ||
    archivedReview.inputSha256 !== audit.original.inputSha256 ||
    archivedReview.draftPath !== audit.original.draftPath ||
    archivedReview.reviewedDraftSha256 !== audit.original.draftSha256
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const repairHistory = await validateRepairAuditHistory({
    resolvedRoot,
    audit,
    correctionPath: confinedCorrection
  });
  let expectedInputBytes;
  try {
    expectedInputBytes = Buffer.from(replaceExactlyOnce(
      originalInputBytes.toString("utf8"),
      audit.changes.evidenceReplacement.before,
      audit.changes.evidenceReplacement.after
    ));
  } catch {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const { blockOrder, exerciseOrder, exercise: originalExercise } = findExercise(
    originalDraft,
    audit.target
  );
  const expected = structuredClone(originalDraft);
  const expectedExercise = expected.blocks
    .find(({ order }) => order === blockOrder)
    .exercises.find(({ order }) => order === exerciseOrder);
  expectedExercise.name = audit.changes.exercise.after.name;
  expectedExercise.notes = audit.changes.exercise.after.notes;
  expectedExercise.prescription.perSide = audit.changes.exercise.after.perSide;
  expected.status = "draft";
  expected.review = null;
  expected.provenance.inputSha256 = sha256(expectedInputBytes);
  const { exercise } = findExercise(candidate, audit.target);
  if (
    !expectedInputBytes.equals(inputBytes) ||
    !archiveBytes.get(audit.corrected.draftArchivePath).equals(draftBytes) ||
    stableJsonStringify(expected) !== stableJsonStringify(candidate) ||
    originalExercise.name !== audit.changes.exercise.before.name ||
    originalExercise.notes !== audit.changes.exercise.before.notes ||
    originalExercise.prescription.perSide !== audit.changes.exercise.before.perSide ||
    exercise.name !== audit.changes?.exercise?.after?.name ||
    exercise.notes !== audit.changes?.exercise?.after?.notes ||
    exercise.prescription.perSide !== audit.changes?.exercise?.after?.perSide
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  const manifestPath = await confinedFile(
    resolvedRoot,
    join("private-inputs", "exercise-media-candidates"),
    join(resolvedRoot, ...audit.frame.manifestPath.split("/")),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const manifestBytes = await readFile(manifestPath);
  const manifest = readJsonBytes(
    manifestBytes,
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  const entry = manifest.entries?.find(({ target }) => target === audit.target);
  const candidatePath = await confinedFile(
    resolvedRoot,
    join("private-inputs", "exercise-media-candidates", candidate.id),
    join(resolvedRoot, ...audit.frame.candidatePath.split("/")),
    "QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID"
  );
  if (
    sha256(manifestBytes) !== audit.frame.manifestSha256 ||
    manifest.captureManifestVersion !== 2 ||
    manifest.invocationCount !== 3 ||
    manifest.inputPath !== audit.original.inputPath ||
    manifest.inputSha256 !== audit.original.inputSha256 ||
    manifest.draftPath !== audit.original.draftPath ||
    manifest.draftSha256 !== audit.original.draftSha256 ||
    manifest.reviewPath !== audit.original.reviewPath ||
    manifest.reviewSha256 !== audit.original.reviewSha256 ||
    entry?.candidatePath !== audit.frame.candidatePath ||
    entry.sha256 !== audit.frame.sha256 ||
    entry.reportedSeconds !== audit.frame.reportedSeconds ||
    entry.evidenceStartSeconds !== audit.frame.evidenceStartSeconds ||
    entry.evidenceEndSeconds !== audit.frame.evidenceEndSeconds ||
    sha256(await readFile(candidatePath)) !== audit.frame.sha256
  ) {
    throw new Error("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
  }
  return {
    audit,
    auditRelativePath,
    auditSha256: sha256(auditBytes),
    originalQwenJobIds: [
      ...qwenCompletionMetadata(archivedReview).jobIds,
      ...repairHistory.rejectedReviewJobIds
    ],
    priorQwenCompletionCount:
      audit.original.qwenCompletionCount + repairHistory.additionalQwenCompletions,
    originalReviewJobId: audit.original.reviewJobId,
    target: audit.target
  };
}

export async function rebindCapturedFrameSemanticCorrection({
  rootDir = process.cwd(),
  correctionPath,
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  reboundAt = new Date().toISOString()
}) {
  if (typeof reboundAt !== "string" || !Number.isFinite(Date.parse(reboundAt))) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [confinedCorrection, confinedInput, confinedDraft, confinedReview, confinedManifest] =
    await Promise.all([
      confinedFile(resolvedRoot, CORRECTION_ROOT, correctionPath,
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_AUDIT_INVALID"),
      confinedFile(resolvedRoot, "private-inputs", inputPath,
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_INPUT_INVALID"),
      confinedFile(resolvedRoot, join("data", "drafts"), draftPath,
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_DRAFT_INVALID"),
      confinedFile(resolvedRoot, join("data", "reviews"), reviewPath,
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID"),
      confinedFile(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_INVALID")
    ]);
  const [auditBytes, inputBytes, draftBytes, reviewBytes, manifestBytes] = await Promise.all([
    readFile(confinedCorrection),
    readFile(confinedInput),
    readFile(confinedDraft),
    readFile(confinedReview),
    readFile(confinedManifest)
  ]);
  const audit = readJsonBytes(auditBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_AUDIT_INVALID");
  const routine = readJsonBytes(draftBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_DRAFT_INVALID");
  const review = readJsonBytes(reviewBytes, "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID");
  const manifest = readJsonBytes(
    manifestBytes,
    "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_INVALID"
  );
  if (manifest.captureManifestVersion === 4) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_LIMIT_REACHED");
  }
  validateRoutine(routine);
  let repairHistory;
  try {
    repairHistory = await validateRepairAuditHistory({
      resolvedRoot,
      audit,
      correctionPath: confinedCorrection
    });
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_AUDIT_INVALID");
  }
  const inputRelativePath = portablePath(relative(resolvedRoot, confinedInput));
  const draftRelativePath = portablePath(relative(resolvedRoot, confinedDraft));
  const reviewRelativePath = portablePath(relative(resolvedRoot, confinedReview));
  const auditRelativePath = portablePath(relative(resolvedRoot, confinedCorrection));
  const auditSha256 = sha256(auditBytes);
  const expectedName = `${routine.source?.videoId}--${routine.id}.json`;
  const semanticCorrection = review.semanticCorrection;
  let currentQwenCompletions;
  try {
    currentQwenCompletions = qwenCompletionCount(review);
  } catch {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID");
  }
  if (
    audit.correctionSchemaVersion !== 1 ||
    audit.correctionKind !== CORRECTION_KIND ||
    audit.routineId !== routine.id ||
    audit.videoId !== routine.source.videoId ||
    audit.corrected?.inputPath !== inputRelativePath ||
    audit.corrected?.inputSha256 !== sha256(inputBytes) ||
    audit.corrected?.draftPath !== draftRelativePath ||
    routine.status !== "reviewed" ||
    routine.contentAuthority?.mode !== "source_evidenced" ||
    routine.provenance?.inputSha256 !== sha256(inputBytes) ||
    basename(confinedDraft) !== expectedName ||
    basename(confinedReview) !== expectedName ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source.videoId ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.extractedDraftSha256 !== audit.corrected.draftSha256 ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    semanticCorrection?.schemaVersion !== 1 ||
    semanticCorrection.kind !== CORRECTION_KIND ||
    semanticCorrection.auditPath !== auditRelativePath ||
    semanticCorrection.auditSha256 !== auditSha256 ||
    semanticCorrection.target !== audit.target ||
    semanticCorrection.originalReviewJobId !== audit.original?.reviewJobId ||
    semanticCorrection.totalQwenCompletions !==
      audit.original?.qwenCompletionCount +
        repairHistory.additionalQwenCompletions + currentQwenCompletions ||
    semanticCorrection.totalQwenCompletions > 4
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID");
  }
  const { exercise } = findExercise(routine, audit.target);
  if (
    exercise.name !== audit.changes?.exercise?.after?.name ||
    exercise.notes !== audit.changes?.exercise?.after?.notes ||
    exercise.prescription.perSide !== audit.changes?.exercise?.after?.perSide
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_DRAFT_INVALID");
  }
  if (
    manifest.captureManifestVersion !== 2 ||
    manifest.routineId !== routine.id ||
    manifest.videoId !== routine.source.videoId ||
    manifest.inputPath !== audit.original?.inputPath ||
    manifest.inputSha256 !== audit.original?.inputSha256 ||
    manifest.draftPath !== audit.original?.draftPath ||
    manifest.draftSha256 !== audit.original?.draftSha256 ||
    manifest.reviewPath !== audit.original?.reviewPath ||
    manifest.reviewSha256 !== audit.original?.reviewSha256 ||
    portablePath(relative(resolvedRoot, confinedManifest)) !== audit.frame?.manifestPath ||
    sha256(manifestBytes) !== audit.frame?.manifestSha256 ||
    manifest.invocationCount !== 3 ||
    !Array.isArray(manifest.entries)
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_INVALID");
  }
  const candidateDirectory = dirname(confinedManifest);
  const entryByTarget = new Map();
  for (const entry of manifest.entries) {
    if (!TARGET.test(String(entry.target)) || entryByTarget.has(entry.target)) {
      throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_INVALID");
    }
    const candidatePath = await confinedFile(
      resolvedRoot,
      join("private-inputs", "exercise-media-candidates", routine.id),
      join(resolvedRoot, ...String(entry.candidatePath).split("/")),
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_INVALID"
    );
    if (dirname(candidatePath) !== candidateDirectory || sha256(await readFile(candidatePath)) !== entry.sha256) {
      throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_INVALID");
    }
    entryByTarget.set(entry.target, { entry, candidatePath });
  }
  const correctedTarget = entryByTarget.get(audit.target);
  if (
    !correctedTarget ||
    correctedTarget.entry.sha256 !== audit.frame.sha256 ||
    correctedTarget.entry.candidatePath !== audit.frame.candidatePath
  ) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_INVALID");
  }
  const targetExerciseKeys = new Map(
    routine.blocks.flatMap((block) => block.exercises.map((item) => [
      `${block.order}-${item.order}`,
      item.name
    ]))
  );
  const preservedEntries = manifest.entries.filter(({ target }) => target !== audit.target);
  if (preservedEntries.some((entry) => targetExerciseKeys.get(entry.target) !== entry.exerciseName)) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_INVALID");
  }
  const originalCandidateArchivePath = portablePath(join(
    CORRECTION_ROOT,
    routine.id,
    "original-candidate.png"
  ));
  const confinedArchivePath = join(dirname(confinedCorrection), "original-candidate.png");
  if (await pathExists(confinedArchivePath)) {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_LIMIT_REACHED");
  }
  const originalCandidateBytes = await readFile(correctedTarget.candidatePath);
  const nextManifest = {
    ...manifest,
    captureManifestVersion: 4,
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    entries: preservedEntries,
    semanticCorrection: {
      schemaVersion: 1,
      kind: CORRECTION_KIND,
      target: audit.target,
      auditPath: auditRelativePath,
      auditSha256,
      originalManifestSha256: sha256(manifestBytes),
      originalCandidateArchivePath,
      reboundAt,
      captureRemaining: true,
      captureStatus: "pending",
      captureInvocation: null
    }
  };
  const temporaryManifest = join(candidateDirectory, ".manifest.semantic-correction.json");
  await writeFile(temporaryManifest, stableJsonStringify(nextManifest), { flag: "wx" });
  try {
    await rename(correctedTarget.candidatePath, confinedArchivePath);
    await rename(temporaryManifest, confinedManifest);
  } catch (error) {
    const rollbackFailures = await rollbackRebindTransaction({
      manifestPath: confinedManifest,
      manifestBytes,
      candidatePath: correctedTarget.candidatePath,
      candidateBytes: originalCandidateBytes,
      archivePath: confinedArchivePath,
      temporaryManifest
    });
    if (rollbackFailures.length > 0) {
      throw new AggregateError(
        [error, ...rollbackFailures],
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_ROLLBACK_FAILED"
      );
    }
    throw error;
  }
  try {
    if (
      sha256(await readFile(confinedArchivePath)) !== audit.frame.sha256 ||
      stableJsonStringify(readJsonBytes(
        await readFile(confinedManifest),
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_WRITE_VERIFY_FAILED"
      )) !== stableJsonStringify(nextManifest)
    ) {
      throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_WRITE_VERIFY_FAILED");
    }
  } catch (error) {
    const rollbackFailures = await rollbackRebindTransaction({
      manifestPath: confinedManifest,
      manifestBytes,
      candidatePath: correctedTarget.candidatePath,
      candidateBytes: originalCandidateBytes,
      archivePath: confinedArchivePath,
      temporaryManifest
    });
    if (rollbackFailures.length > 0) {
      throw new AggregateError(
        [error, ...rollbackFailures],
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_ROLLBACK_FAILED"
      );
    }
    throw error;
  }
  return {
    target: audit.target,
    manifestRelativePath: portablePath(relative(resolvedRoot, confinedManifest)),
    originalCandidateArchivePath,
    preserved: preservedEntries.length,
    invocationCount: nextManifest.invocationCount
  };
}
