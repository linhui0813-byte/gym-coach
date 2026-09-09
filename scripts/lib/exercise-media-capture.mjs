import { reserveAdditionalCapture } from "./additional-capture.mjs";
import { createHash } from "node:crypto";
import { access, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify, validateRoutine } from "./routine-data.mjs";
import { captureTimestampMatchesEvidence, nativeFrameFitsWithoutUpscale } from "./capture-evidence.mjs";

const ROUTINE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TARGET_ID = /^([1-9]\d*)-([1-9]\d*)$/;
const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CAPTURE_VERSION = "exercise-media-capture-v5";
const DEFAULT_WIDTH = 1920;
const DEFAULT_HEIGHT = 1080;
const MIN_LUMA_MEAN = 5;
const MIN_LUMA_STANDARD_DEVIATION = 5;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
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

function portablePath(path) {
  return path.split(sep).join("/");
}

function exactKeys(value, keys) {
  return Boolean(value) &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());
}

function validateAuthorization({ permissionConfirmed, authorizationRef }) {
  if (permissionConfirmed !== true) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_PERMISSION_REQUIRED");
  }
  if (typeof authorizationRef !== "string" || !AUTHORIZATION_REF.test(authorizationRef)) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_AUTHORIZATION_INVALID");
  }
}

function overrideEntries(overrides) {
  if (overrides === undefined) return [];
  if (!overrides || Array.isArray(overrides) || typeof overrides !== "object") {
    throw new Error("EXERCISE_MEDIA_CAPTURE_OVERRIDES_INVALID");
  }
  return Object.entries(overrides);
}

export function deriveCaptureTargets(routine, overrides = {}) {
  const targets = [];
  for (const block of routine.blocks ?? []) {
    for (const exercise of block.exercises ?? []) {
      const { startSeconds, endSeconds } = exercise.evidence ?? {};
      if (!captureTimestampMatchesEvidence(startSeconds, startSeconds, endSeconds)) continue;
      const target = `${block.order}-${exercise.order}`;
      targets.push({
        target,
        routineId: routine.id,
        videoId: routine.source?.videoId,
        blockOrder: block.order,
        exerciseOrder: exercise.order,
        exerciseName: exercise.name,
        evidenceStartSeconds: startSeconds,
        evidenceEndSeconds: endSeconds,
        requestedSeconds: endSeconds === null ? startSeconds : Math.min(endSeconds, startSeconds + 2),
        timestampSource: "derived"
      });
    }
  }

  if (targets.length === 0) throw new Error("EXERCISE_MEDIA_CAPTURE_NO_TARGETS");
  const byTarget = new Map(targets.map((target) => [target.target, target]));
  for (const [targetId, seconds] of overrideEntries(overrides)) {
    if (!TARGET_ID.test(targetId) || !byTarget.has(targetId)) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_OVERRIDE_UNKNOWN: ${targetId}`);
    }
    if (!Number.isInteger(seconds)) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_OVERRIDE_INVALID: ${targetId}`);
    }
    const target = byTarget.get(targetId);
    if (!captureTimestampMatchesEvidence(seconds, target.evidenceStartSeconds, target.evidenceEndSeconds)) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_OVERRIDE_OUTSIDE_EVIDENCE: ${targetId}`);
    }
    target.requestedSeconds = seconds;
    target.timestampSource = "overridden";
  }
  return targets;
}

function validateFrame(target, frame, { expectedWidth, expectedHeight }) {
  const bytes = Buffer.isBuffer(frame?.pngBytes) ? frame.pngBytes : null;
  if (!bytes || bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_PNG_INVALID: ${target.target}`);
  }
  const computedHash = sha256(bytes);
  if (frame.sha256 !== computedHash) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_HASH_MISMATCH: ${target.target}`);
  }
  if (frame.videoId !== target.videoId) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_VIDEO_MISMATCH: ${target.target}`);
  }
  if (
    !captureTimestampMatchesEvidence(frame.reportedSeconds, target.evidenceStartSeconds, target.evidenceEndSeconds)
  ) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE: ${target.target}`);
  }
  if (frame.width !== expectedWidth || frame.height !== expectedHeight) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_DIMENSIONS_INVALID: ${target.target}`);
  }
  if (
    !nativeFrameFitsWithoutUpscale(frame.decodedVideoWidth, frame.decodedVideoHeight, expectedWidth, expectedHeight)
  ) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_SOURCE_DIMENSIONS_INVALID: ${target.target}`);
  }
  if (
    typeof frame.lumaMean !== "number" ||
    typeof frame.lumaStandardDeviation !== "number" ||
    !Number.isFinite(frame.lumaMean) ||
    !Number.isFinite(frame.lumaStandardDeviation) ||
    frame.lumaMean < MIN_LUMA_MEAN ||
    frame.lumaStandardDeviation < MIN_LUMA_STANDARD_DEVIATION
  ) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: ${target.target}`);
  }
  if (frame.playerState !== "paused") {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_PLAYER_STATE_INVALID: ${target.target}`);
  }
  return { bytes, computedHash };
}

async function readPublishedRoutine(rootDir, routineId) {
  if (typeof routineId !== "string" || !ROUTINE_ID.test(routineId)) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID");
  }
  const routinesDirectory = await realpath(join(rootDir, "data", "routines"));
  let routinePath;
  try {
    routinePath = await realpath(join(routinesDirectory, `${routineId}.json`));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_ROUTINE_NOT_FOUND: ${routineId}`);
    }
    throw error;
  }
  if (!isInside(routinesDirectory, routinePath) || routinePath === routinesDirectory) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID");
  }
  let routine;
  try {
    routine = JSON.parse(await readFile(routinePath, "utf8"));
    validateRoutine(routine, { publication: true });
  } catch (error) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID: ${error.message}`);
  }
  if (routine.id !== routineId || routine.status !== "published") {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID: ${routineId}`);
  }
  return routine;
}

async function confinedExistingPath(rootDir, directory, targetPath, code) {
  const base = await realpath(join(rootDir, directory));
  const target = await realpath(resolve(targetPath));
  if (!isInside(base, target) || target === base) {
    throw new Error(`${code}: path must stay under ${directory}/`);
  }
  return target;
}

async function readReviewedCaptureContext(rootDir, { inputPath, draftPath, reviewPath }) {
  if (!inputPath || !draftPath || !reviewPath) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_REVIEWED_TRIPLE_REQUIRED");
  }
  const [confinedInput, confinedDraft, confinedReview] = await Promise.all([
    confinedExistingPath(rootDir, "private-inputs", inputPath, "EXERCISE_MEDIA_CAPTURE_INPUT_INVALID"),
    confinedExistingPath(rootDir, join("data", "drafts"), draftPath, "EXERCISE_MEDIA_CAPTURE_DRAFT_INVALID"),
    confinedExistingPath(rootDir, join("data", "reviews"), reviewPath, "EXERCISE_MEDIA_CAPTURE_REVIEW_INVALID")
  ]);
  const [inputBytes, draftBytes, reviewBytes] = await Promise.all([
    readFile(confinedInput),
    readFile(confinedDraft),
    readFile(confinedReview)
  ]);
  let routine;
  let review;
  try {
    routine = JSON.parse(draftBytes);
    review = JSON.parse(reviewBytes);
    validateRoutine(routine);
  } catch (error) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_REVIEWED_TRIPLE_INVALID: ${error.message}`);
  }
  if (routine.status !== "reviewed" || !routine.review) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_REVIEWED_TRIPLE_INVALID: draft must be reviewed");
  }
  const inputRelativePath = portablePath(relative(rootDir, confinedInput));
  const draftRelativePath = portablePath(relative(rootDir, confinedDraft));
  const reviewRelativePath = portablePath(relative(rootDir, confinedReview));
  const expectedName = `${routine.source.videoId}--${routine.id}.json`;
  const curator = routine.contentAuthority.mode === "curator_authored";
  const reviewInputPath = curator ? review.specificationPath : review.inputPath;
  const reviewInputSha256 = curator ? review.specificationSha256 : review.inputSha256;
  if (
    basename(confinedDraft) !== expectedName ||
    basename(confinedReview) !== expectedName ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source.videoId ||
    review.draftPath !== draftRelativePath ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    reviewInputPath !== inputRelativePath ||
    reviewInputSha256 !== sha256(inputBytes) ||
    routine.provenance.inputSha256 !== sha256(inputBytes)
  ) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_REVIEWED_TRIPLE_INVALID: hash or identity mismatch");
  }
  return {
    routine,
    reviewRecord: review,
    binding: {
      inputPath: inputRelativePath,
      inputSha256: sha256(inputBytes),
      draftPath: draftRelativePath,
      draftSha256: sha256(draftBytes),
      reviewPath: reviewRelativePath,
      reviewSha256: sha256(reviewBytes)
    }
  };
}

async function readExistingManifest(
  manifestPath,
  routineId,
  videoId,
  binding = null,
  reviewedCorrection = null,
  reviewedAmendment = null
) {
  if (!(await pathExists(manifestPath))) return null;
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    throw new Error("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");
  }
  if (
    ![1, 2, 4, 5].includes(manifest?.captureManifestVersion) ||
    manifest.routineId !== routineId ||
    manifest.videoId !== videoId ||
    !Array.isArray(manifest.entries) ||
    (manifest.captureAttempts !== undefined && !Array.isArray(manifest.captureAttempts))
  ) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");
  }
  if (binding) {
    const correction = manifest.semanticCorrection;
    const correctionManifestValid = manifest.captureManifestVersion !== 4 || (
      exactKeys(correction, [
        "schemaVersion",
        "kind",
        "target",
        "auditPath",
        "auditSha256",
        "originalManifestSha256",
        "originalCandidateArchivePath",
        "reboundAt",
        "captureRemaining",
        "captureStatus",
        "captureInvocation"
      ]) &&
      correction.schemaVersion === 1 &&
      correction.kind === "captured_frame_semantic_correction" &&
      TARGET_ID.test(String(correction.target)) &&
      typeof correction.auditPath === "string" &&
      /^[a-f0-9]{64}$/.test(String(correction.auditSha256)) &&
      /^[a-f0-9]{64}$/.test(String(correction.originalManifestSha256)) &&
      typeof correction.originalCandidateArchivePath === "string" &&
      typeof correction.reboundAt === "string" &&
      Number.isFinite(Date.parse(correction.reboundAt)) &&
      reviewedCorrection?.schemaVersion === 1 &&
      reviewedCorrection.kind === correction.kind &&
      reviewedCorrection.target === correction.target &&
      reviewedCorrection.auditPath === correction.auditPath &&
      reviewedCorrection.auditSha256 === correction.auditSha256 &&
      (
        (manifest.invocationCount === 3 &&
          correction.captureRemaining === true &&
          correction.captureStatus === "pending" &&
          correction.captureInvocation === null) ||
        (manifest.invocationCount === 4 &&
          correction.captureRemaining === false &&
          ["completed", "failed"].includes(correction.captureStatus) &&
          correction.captureInvocation === 4)
      )
    );
    const amendment = manifest.previewAmendment;
    const amendmentManifestValid = manifest.captureManifestVersion !== 5 || (
      exactKeys(amendment, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "rejectedPreviewDigest",
        "originalManifestSha256",
        "originalTargetFourArchivePath",
        "originalTargetFourSha256",
        "reboundAt",
        "suppliedTarget",
        "captureTarget",
        "pendingTargets",
        "captureRemaining",
        "captureStatus",
        "captureInvocation"
      ]) &&
      amendment.schemaVersion === 1 &&
      amendment.kind === "rejected_preview_evidence_amendment" &&
      amendment.suppliedTarget === "1-4" &&
      amendment.captureTarget === "1-5" &&
      /^[a-f0-9]{64}$/.test(String(amendment.auditSha256)) &&
      /^[a-f0-9]{64}$/.test(String(amendment.rejectedPreviewDigest)) &&
      /^[a-f0-9]{64}$/.test(String(amendment.originalManifestSha256)) &&
      /^[a-f0-9]{64}$/.test(String(amendment.originalTargetFourSha256)) &&
      typeof amendment.auditPath === "string" &&
      typeof amendment.originalTargetFourArchivePath === "string" &&
      typeof amendment.reboundAt === "string" &&
      Number.isFinite(Date.parse(amendment.reboundAt)) &&
      Array.isArray(amendment.pendingTargets) &&
      amendment.pendingTargets.every(({ target }) => TARGET_ID.test(String(target))) &&
      reviewedAmendment?.schemaVersion === 1 &&
      reviewedAmendment.kind === amendment.kind &&
      reviewedAmendment.auditPath === amendment.auditPath &&
      reviewedAmendment.auditSha256 === amendment.auditSha256 &&
      reviewedAmendment.rejectedPreviewDigest === amendment.rejectedPreviewDigest &&
      reviewedAmendment.targetFour === amendment.suppliedTarget &&
      reviewedAmendment.targetFive === amendment.captureTarget &&
      reviewedAmendment.totalQwenCompletions === 4 &&
      (
        (manifest.invocationCount === 4 &&
          amendment.captureRemaining === true &&
          amendment.captureStatus === "pending" &&
          amendment.captureInvocation === null) ||
        (manifest.invocationCount === 5 &&
          amendment.captureRemaining === false &&
          ["completed", "failed"].includes(amendment.captureStatus) &&
          amendment.captureInvocation === 5)
      )
    );
    if (
      ![2, 4, 5].includes(manifest.captureManifestVersion) ||
      !Number.isInteger(manifest.invocationCount) ||
      manifest.invocationCount < 1 ||
      manifest.invocationCount > 6 ||
      !correctionManifestValid ||
      !amendmentManifestValid ||
      Object.entries(binding).some(([key, value]) => manifest[key] !== value)
    ) {
      throw new Error("EXERCISE_MEDIA_CAPTURE_MANIFEST_BINDING_MISMATCH");
    }
  } else if (manifest.captureManifestVersion !== 1) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");
  }
  return manifest;
}

function normalizedReplaceTargets(replaceTargets, targets) {
  if (!Array.isArray(replaceTargets)) throw new Error("EXERCISE_MEDIA_CAPTURE_REPLACE_INVALID");
  const validTargets = new Set(targets.map(({ target }) => target));
  const replacements = new Set();
  for (const target of replaceTargets) {
    if (typeof target !== "string" || !TARGET_ID.test(target) || !validTargets.has(target)) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_REPLACE_INVALID: ${target}`);
    }
    if (replacements.has(target)) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_REPLACE_DUPLICATE: ${target}`);
    }
    replacements.add(target);
  }
  return replacements;
}

export class ExerciseMediaCapturePartialError extends Error {
  constructor(failures, result) {
    const details = failures.map(({ target, message }) => `${target} (${message})`).join(", ");
    const unattempted = result.skippedTargets.length > 0
      ? `; unattempted: ${result.skippedTargets.join(", ")}`
      : "";
    super(`EXERCISE_MEDIA_CAPTURE_PARTIAL: ${details}${unattempted}`);
    this.name = "ExerciseMediaCapturePartialError";
    this.result = result;
  }
}

export async function captureExerciseMediaCandidates({
  rootDir = process.cwd(),
  routineId,
  inputPath,
  draftPath,
  reviewPath,
  permissionConfirmed = false,
  authorizationRef,
  overrides = {},
  additionalCaptureAuthorization = null,
  replaceTargets = [],
  capturedAt = new Date().toISOString(),
  captureFrame,
  expectedWidth = DEFAULT_WIDTH,
  expectedHeight = DEFAULT_HEIGHT
}) {
  validateAuthorization({ permissionConfirmed, authorizationRef });
  if (typeof captureFrame !== "function") {
    throw new Error("EXERCISE_MEDIA_CAPTURE_BOUNDARY_REQUIRED");
  }
  if (typeof capturedAt !== "string" || !Number.isFinite(Date.parse(capturedAt))) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const reviewedMode = Boolean(inputPath || draftPath || reviewPath);
  const context = reviewedMode
    ? await readReviewedCaptureContext(resolvedRoot, { inputPath, draftPath, reviewPath })
    : {
        routine: await readPublishedRoutine(resolvedRoot, routineId),
        reviewRecord: null,
        binding: null
      };
  const { routine, binding } = context;
  const targets = deriveCaptureTargets(routine, overrides);
  const replacements = normalizedReplaceTargets(replaceTargets, targets);
  const captureTargets = replacements.size > 0
    ? targets.filter(({ target }) => replacements.has(target))
    : targets;

  const privateInputs = join(resolvedRoot, "private-inputs");
  await mkdir(privateInputs, { recursive: true });
  const confinedPrivateInputs = await realpath(privateInputs);
  if (!isInside(resolvedRoot, confinedPrivateInputs) || confinedPrivateInputs === resolvedRoot) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_OUTPUT_INVALID");
  }
  const candidatesBase = join(confinedPrivateInputs, "exercise-media-candidates");
  await mkdir(candidatesBase, { recursive: true });
  const confinedCandidatesBase = await realpath(candidatesBase);
  if (!isInside(confinedPrivateInputs, confinedCandidatesBase)) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_OUTPUT_INVALID");
  }
  const candidateDirectory = join(confinedCandidatesBase, routine.id);
  await mkdir(candidateDirectory, { recursive: true });
  const confinedCandidateDirectory = await realpath(candidateDirectory);
  if (!isInside(confinedCandidatesBase, confinedCandidateDirectory)) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_OUTPUT_INVALID");
  }
  const manifestPath = join(confinedCandidateDirectory, "manifest.json");
  const existingManifest = await readExistingManifest(
    manifestPath,
    routine.id,
    routine.source.videoId,
    binding,
    context.reviewRecord?.semanticCorrection ?? null
    ,
    context.reviewRecord?.previewAmendment ?? null
  );
  const pendingCorrection = existingManifest?.captureManifestVersion === 4 &&
    existingManifest.semanticCorrection.captureRemaining === true;
  const pendingAmendment = existingManifest?.captureManifestVersion === 5 &&
    existingManifest.previewAmendment.captureRemaining === true;
  if (pendingAmendment) {
    const amendment = existingManifest.previewAmendment;
    const suppliedExists = existingManifest.entries.some(
      ({ target, origin }) => target === amendment.suppliedTarget &&
        origin?.mode === "direct_hui_supplied"
    );
    if (!suppliedExists || amendment.pendingTargets.some(
      ({ target }) => target === amendment.suppliedTarget
    )) {
      throw new Error("EXERCISE_MEDIA_CAPTURE_AMENDMENT_SUPPLIED_TARGET_REQUIRED");
    }
    if (
      replacements.size !== 1 ||
      !replacements.has(amendment.captureTarget) ||
      !amendment.pendingTargets.some(({ target }) => target === amendment.captureTarget)
    ) {
      throw new Error("EXERCISE_MEDIA_CAPTURE_AMENDMENT_TARGET_REQUIRED");
    }
  }
  let additionalCapture = null;
  if (additionalCaptureAuthorization) {
    const correctingCover = additionalCaptureAuthorization.previousInvocationCount === 5 && additionalCaptureAuthorization.reason === "player_cover_overlay";
    const validReplacements = correctingCover
      ? replacements.size === targets.length && existingManifest?.entries.length === targets.length && existingManifest.entries.every(({ target }) => replacements.has(target))
      : replacements.size === 0;
    if (!binding || !existingManifest || !validReplacements || Object.keys(overrides).length > 0) {
      throw new Error("EXERCISE_MEDIA_CAPTURE_ADDITIONAL_AUTHORIZATION_INVALID");
    }
    additionalCapture = await reserveAdditionalCapture(resolvedRoot, manifestPath, additionalCaptureAuthorization, authorizationRef);
  }
  if (binding && existingManifest?.invocationCount >= 3) {
    if (!pendingCorrection && !pendingAmendment && !additionalCapture) {
      throw new Error("EXERCISE_MEDIA_CAPTURE_LIMIT_REACHED");
    }
    if (pendingCorrection) {
      if (
        replacements.size !== 1 ||
        !replacements.has(existingManifest.semanticCorrection.target)
      ) {
        throw new Error("EXERCISE_MEDIA_CAPTURE_CORRECTION_TARGET_REQUIRED");
      }
    }
  }
  const existingEntries = new Map(
    (existingManifest?.entries ?? []).map((entry) => [entry.target, entry])
  );
  const collisions = [];
  for (const target of captureTargets) {
    const outputPath = join(confinedCandidateDirectory, `${target.target}.png`);
    if (existingEntries.has(target.target) || await pathExists(outputPath)) {
      if (!replacements.has(target.target)) collisions.push(target.target);
    }
  }
  if (collisions.length > 0) {
    throw new Error(`EXERCISE_MEDIA_CAPTURE_EXISTS: ${collisions.join(", ")}`);
  }
  for (const replacement of replacements) {
    const outputPath = join(confinedCandidateDirectory, `${replacement}.png`);
    const pendingMissingTarget = pendingCorrection &&
      replacement === existingManifest.semanticCorrection.target;
    const pendingAmendmentTarget = pendingAmendment &&
      replacement === existingManifest.previewAmendment.captureTarget;
    // A failed capture persists the reviewed binding and invocation count but
    // deliberately has no image entry. Its named retry is still a recapture.
    const pendingReviewedTarget = binding && existingManifest?.captureManifestVersion === 2;
    if (
      !pendingMissingTarget &&
      !pendingAmendmentTarget &&
      !pendingReviewedTarget &&
      !existingEntries.has(replacement) &&
      !(await pathExists(outputPath))
    ) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_REPLACE_NOT_FOUND: ${replacement}`);
    }
  }

  const successes = [];
  const failures = [];
  for (const target of captureTargets) {
    try {
      const frame = await captureFrame({ ...target, expectedWidth, expectedHeight });
      const { bytes, computedHash } = validateFrame(target, frame, {
        expectedWidth,
        expectedHeight
      });
      successes.push({
        target,
        bytes,
        entry: {
          target: target.target,
          blockOrder: target.blockOrder,
          exerciseOrder: target.exerciseOrder,
          exerciseName: target.exerciseName,
          evidenceStartSeconds: target.evidenceStartSeconds,
          evidenceEndSeconds: target.evidenceEndSeconds,
          requestedSeconds: target.requestedSeconds,
          reportedSeconds: frame.reportedSeconds,
          timestampSource: target.timestampSource,
          candidatePath: portablePath(relative(
            resolvedRoot,
            join(confinedCandidateDirectory, `${target.target}.png`)
          )),
          sha256: computedHash,
          width: frame.width,
          height: frame.height,
          decodedVideoWidth: frame.decodedVideoWidth,
          decodedVideoHeight: frame.decodedVideoHeight,
          lumaMean: frame.lumaMean,
          lumaStandardDeviation: frame.lumaStandardDeviation
        }
      });
    } catch (error) {
      failures.push({ target: target.target, message: error.message });
      // The first real frame qualifies the capture path without an extra probe.
      // Recheck every later frame too; an unusable frame ends this invocation.
      break;
    }
  }
  const attempted = successes.length + failures.length;
  const skippedTargets = captureTargets.slice(attempted).map(({ target }) => target);

  for (const success of successes) {
    const outputPath = join(confinedCandidateDirectory, `${success.target.target}.png`);
    await writeFile(outputPath, success.bytes, {
      flag: replacements.has(success.target.target) ? "w" : "wx"
    });
    const saved = await readFile(outputPath);
    if (!saved.equals(success.bytes) || sha256(saved) !== success.entry.sha256) {
      throw new Error(`EXERCISE_MEDIA_CAPTURE_WRITE_VERIFY_FAILED: ${success.target.target}`);
    }
    existingEntries.set(success.target.target, success.entry);
  }

  const entries = [...existingEntries.values()].sort((left, right) =>
    left.blockOrder - right.blockOrder || left.exerciseOrder - right.exerciseOrder
  );
  const manifest = {
    captureManifestVersion: binding
      ? (existingManifest?.captureManifestVersion ?? 2)
      : 1,
    captureVersion: CAPTURE_VERSION,
    routineId: routine.id,
    videoId: routine.source.videoId,
    authorizationRef,
    capturedAt,
    ...(binding ? {
      ...binding,
      invocationCount: (existingManifest?.invocationCount ?? 0) + 1
    } : {}),
    ...(pendingCorrection ? {
      semanticCorrection: {
        ...existingManifest.semanticCorrection,
        captureRemaining: false,
        captureStatus: failures.length === 0 ? "completed" : "failed",
        captureInvocation: (existingManifest?.invocationCount ?? 0) + 1
      }
    } : {}),
    ...(pendingAmendment ? {
      previewAmendment: {
        ...existingManifest.previewAmendment,
        pendingTargets: existingManifest.previewAmendment.pendingTargets.filter(
          ({ target }) => !successes.some(({ target: captured }) => captured.target === target)
        ),
        captureRemaining: false,
        captureStatus: failures.length === 0 ? "completed" : "failed",
        captureInvocation: (existingManifest?.invocationCount ?? 0) + 1
      }
    } : {}),
    ...(additionalCapture ? { additionalCapture: { ...additionalCapture, status: failures.length === 0 ? "completed" : "failed" } } : {}),
    captureAttempts: [
      ...(existingManifest?.captureAttempts ?? []),
      {
        capturedAt,
        authorizationRef,
        ...(binding ? { invocationCount: (existingManifest?.invocationCount ?? 0) + 1 } : {}),
        requestedTargets: captureTargets.map(({ target }) => target),
        capturedTargets: successes.map(({ target }) => target.target),
        failures,
        skippedTargets
      }
    ],
    entries
  };
  await writeFile(manifestPath, stableJsonStringify(manifest), "utf8");
  const rereadManifest = JSON.parse(await readFile(manifestPath, "utf8"));
  if (stableJsonStringify(rereadManifest) !== stableJsonStringify(manifest)) {
    throw new Error("EXERCISE_MEDIA_CAPTURE_MANIFEST_WRITE_VERIFY_FAILED");
  }

  const result = {
    status: failures.length === 0 ? "completed" : "partial",
    captured: successes.length,
    failed: failures.length,
    attempted,
    skipped: skippedTargets.length,
    skippedTargets,
    manifestRelativePath: portablePath(relative(resolvedRoot, manifestPath)),
    entries,
    failures
  };
  if (failures.length > 0) throw new ExerciseMediaCapturePartialError(failures, result);
  return result;
}
