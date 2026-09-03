import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify, validateRoutine } from "./routine-data.mjs";

export const LEADING_EXERCISE_AMENDMENT_KIND =
  "rejected_preview_leading_exercise_amendment";
export const LEADING_EXERCISE_AMENDMENT_ROOT =
  "private-inputs/rejected-preview-leading-exercise-amendments";

const ROUTINE_ID =
  "the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw";
const VIDEO_ID = "lfXhMCOfMqw";
const REJECTED_PREVIEW_DIGEST =
  "ddc818a83099affb1c97327974cebdab7ea92f5ee16e91b73a39502cf3cd491a";
const CALF_IMAGE = {
  target: "1-1",
  sha256: "a8d0031c3813d0625bff7cd87317209f5087149ebe115f7e925e2d50e12faaf5",
  width: 905,
  height: 589
};
const CURL_IMAGE = {
  target: "1-2",
  sha256: "5630a0805fde545684b989d44ae9b44dc78975b749a020f6b4e308df9bbbd0ef",
  width: 914,
  height: 597
};
const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const HASH = /^[a-f0-9]{64}$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

function parseJsonBytes(bytes, code) {
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error(code);
  }
}

async function confinedExistingPath(rootDir, directory, targetPath, code) {
  try {
    const base = await realpath(join(rootDir, directory));
    const target = await realpath(resolve(targetPath));
    if (target === base || !isInside(base, target)) throw new Error(code);
    return target;
  } catch (error) {
    if (error.message === code) throw error;
    throw new Error(code);
  }
}

function parsePngDimensions(bytes, code) {
  if (
    bytes.length < 24 ||
    !bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR"
  ) {
    throw new Error(code);
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function exactKeys(value, expected) {
  if (!value || Array.isArray(value) || typeof value !== "object") return false;
  return JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
}

function replaceExactlyOnce(text, before, after, code) {
  if (
    typeof text !== "string" ||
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

function sameImage(actual, expected) {
  return exactKeys(actual, ["target", "sha256", "width", "height"]) &&
    actual.target === expected.target &&
    actual.sha256 === expected.sha256 &&
    actual.width === expected.width &&
    actual.height === expected.height;
}

export function validateLeadingExerciseAmendmentRequest(
  request,
  expectedSuppliedImages = {
    standingMachineCalfRaise: CALF_IMAGE,
    standingSingleLegCurl: CURL_IMAGE
  }
) {
  const observation = request?.observation;
  if (
    !exactKeys(request, [
      "amendmentSchemaVersion",
      "authorizationRef",
      "rejectedPreviewDigest",
      "observation",
      "suppliedImages"
    ]) ||
    request.amendmentSchemaVersion !== 1 ||
    !AUTHORIZATION_REF.test(String(request.authorizationRef)) ||
    request.rejectedPreviewDigest !== REJECTED_PREVIEW_DIGEST ||
    !exactKeys(observation, [
      "authorizationRef",
      "observedBy",
      "observedOn",
      "taskSpaceId",
      "authorizedStartSeconds",
      "coverageEndSeconds",
      "videoDurationSeconds",
      "ended",
      "screenshots"
    ]) ||
    !AUTHORIZATION_REF.test(String(observation.authorizationRef)) ||
    observation.observedBy !== "cto through Ego Browser" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(String(observation.observedOn)) ||
    observation.taskSpaceId !== "14" ||
    observation.authorizedStartSeconds !== 44 ||
    observation.coverageEndSeconds !== 90 ||
    observation.videoDurationSeconds !== 676.861 ||
    observation.ended !== true ||
    observation.screenshots !== "transient_not_persisted" ||
    !exactKeys(request.suppliedImages, [
      "standingMachineCalfRaise",
      "standingSingleLegCurl"
    ]) ||
    !sameImage(
      request.suppliedImages.standingMachineCalfRaise,
      expectedSuppliedImages.standingMachineCalfRaise
    ) ||
    !sameImage(
      request.suppliedImages.standingSingleLegCurl,
      expectedSuppliedImages.standingSingleLegCurl
    )
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID");
  }
  return structuredClone(request);
}

function requestObject(value, expectedSuppliedImages) {
  if (typeof value !== "string") {
    return validateLeadingExerciseAmendmentRequest(value, expectedSuppliedImages);
  }
  try {
    return validateLeadingExerciseAmendmentRequest(
      JSON.parse(value),
      expectedSuppliedImages
    );
  } catch (error) {
    if (error.message === "LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID") throw error;
    throw new Error("LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID");
  }
}

export function buildLeadingExerciseAmendedInput(
  inputText,
  requestValue,
  expectedSuppliedImages
) {
  const request = requestObject(requestValue, expectedSuppliedImages);
  const observationLines = [
    `- Second bounded observation authorization reference: ${request.observation.authorizationRef}`,
    `- Second bounded observation: ${request.observation.observedBy} in Ego Browser task space ${request.observation.taskSpaceId} covered 00:44-01:30 around the reported transition; the exact source duration remained ${request.observation.videoDurationSeconds} seconds, playback state was ended, and screenshots were transient and not persisted.`
  ].join("\n");
  const newExerciseNote = "- Approximately 00:47-00:59: Keone performs a standing machine calf raise. He stands with his forefeet on the platform and his shoulders under the machine pads, raises his heels, and lowers them under control. The video does not state target sets, target repetitions, or rest for this exercise.";
  let amended = replaceExactlyOnce(
    inputText,
    "## Timestamped factual notes",
    `${observationLines}\n\n## Timestamped factual notes\n\n${newExerciseNote}`,
    "LEADING_EXERCISE_AMENDMENT_EVIDENCE_INVALID"
  );
  amended = replaceExactlyOnce(
    amended,
    "- Approximately 00:58-03:45: Keone performs a standing single-leg curl",
    "- Approximately 01:03-03:45: Keone performs a standing single-leg curl",
    "LEADING_EXERCISE_AMENDMENT_EVIDENCE_INVALID"
  );
  const originalOrder = [
    "1. Standing single-leg curl.",
    "2. Seated leg extension.",
    "3. Belt squat.",
    "4. Seated machine hip adduction.",
    "5. Single-leg 45-degree leg press.",
    "6. Plate-loaded seated calf raise."
  ].join("\n");
  const amendedOrder = [
    "1. Standing machine calf raise.",
    "2. Standing single-leg curl.",
    "3. Seated leg extension.",
    "4. Belt squat.",
    "5. Seated machine hip adduction.",
    "6. Single-leg 45-degree leg press.",
    "7. Plate-loaded seated calf raise."
  ].join("\n");
  return replaceExactlyOnce(
    amended,
    originalOrder,
    amendedOrder,
    "LEADING_EXERCISE_AMENDMENT_EVIDENCE_INVALID"
  );
}

function leadingExercise() {
  return {
    aliases: [],
    evidence: {
      confidence: "high",
      endSeconds: 59,
      startSeconds: 47
    },
    name: "Standing machine calf raise",
    notes: "Stand with the forefeet on the platform and the shoulders under the machine pads; raise the heels, then lower them under control.",
    order: 1,
    prescription: {
      mode: "source_only",
      perSide: false,
      sets: null,
      unit: null,
      value: null
    },
    restAfterSeconds: null
  };
}

export function buildLeadingExerciseAmendedDraft(
  routine,
  requestValue,
  amendedInputBytes,
  expectedSuppliedImages
) {
  requestObject(requestValue, expectedSuppliedImages);
  const amended = structuredClone(routine);
  const block = amended.blocks?.find(({ order }) => order === 1);
  const expectedNames = [
    "Standing single-leg curl",
    "Seated leg extension",
    "Belt squat",
    "Seated machine hip adduction",
    "Single-leg 45-degree leg press",
    "Plate-loaded seated calf raise"
  ];
  if (
    amended.id !== ROUTINE_ID ||
    amended.source?.videoId !== VIDEO_ID ||
    amended.status !== "reviewed" ||
    !amended.review ||
    amended.contentAuthority?.mode !== "source_evidenced" ||
    amended.provenance?.inputType !== "manual_observation" ||
    !block ||
    block.exercises?.length !== 6 ||
    block.exercises.some(({ order, name }, index) =>
      order !== index + 1 || name !== expectedNames[index]
    ) ||
    block.exercises[0].evidence?.startSeconds !== 58 ||
    block.exercises[0].evidence?.endSeconds !== 225
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_DRAFT_SCOPE_INVALID");
  }
  const shifted = block.exercises.map((exercise, index) => ({
    ...structuredClone(exercise),
    order: exercise.order + 1,
    ...(index === 0 ? {
      evidence: { ...structuredClone(exercise.evidence), startSeconds: 63 }
    } : {})
  }));
  block.exercises = [leadingExercise(), ...shifted];
  if (typeof block.formatConfig?.description === "string") {
    block.formatConfig.description = block.formatConfig.description
      .replaceAll("Six exercises", "Seven exercises")
      .replaceAll("six exercises", "seven exercises");
  }
  amended.summary =
    "A source-observed seven-exercise leg session progressing through standing calf raise, single-leg curl, leg extension, belt squat, hip adduction, single-leg leg press, and seated calf raise.";
  if (typeof amended.difficulty?.notes === "string") {
    amended.difficulty.notes = amended.difficulty.notes
      .replaceAll("Six machine-based movements", "Seven machine-based movements")
      .replaceAll("six machine-based movements", "seven machine-based movements");
  }
  amended.status = "draft";
  amended.review = null;
  amended.provenance.inputSha256 = sha256(amendedInputBytes);
  validateRoutine(amended);
  return amended;
}

export function serializeLeadingExerciseAmendedDraft(
  routine,
  request,
  amendedInputBytes,
  expectedSuppliedImages
) {
  return stableJsonStringify(
    buildLeadingExerciseAmendedDraft(
      routine,
      request,
      amendedInputBytes,
      expectedSuppliedImages
    )
  );
}

async function readBoundCandidateTree({
  rootDir,
  directory,
  manifest,
  code
}) {
  const names = await readdir(directory);
  const expectedNames = new Set([
    "manifest.json",
    ...manifest.entries.map(({ target }) => `${target}.png`)
  ]);
  if (
    names.length !== expectedNames.size ||
    names.some((name) => !expectedNames.has(name))
  ) {
    throw new Error(code);
  }
  const files = new Map();
  for (const entry of manifest.entries) {
    const file = join(directory, `${entry.target}.png`);
    const bytes = await readFile(file);
    if (sha256(bytes) !== entry.sha256) throw new Error(code);
    files.set(`${entry.target}.png`, bytes);
  }
  files.set("manifest.json", await readFile(join(directory, "manifest.json")));
  return files;
}

function treeDigest(files) {
  const description = [...files]
    .map(([name, bytes]) => ({ name, sha256: sha256(bytes), size: bytes.length }))
    .sort((left, right) => left.name.localeCompare(right.name));
  return sha256(Buffer.from(stableJsonStringify(description)));
}

async function writeTree(directory, files) {
  await mkdir(directory, { recursive: true });
  for (const [name, bytes] of files) {
    await writeFile(join(directory, name), bytes, { flag: "wx" });
  }
}

export async function prepareRejectedPreviewLeadingExerciseAmendment({
  rootDir = process.cwd(),
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  previewPath,
  rollbackPath,
  suppliedCalfPath,
  requestText,
  expectedSuppliedImages,
  amendedAt = new Date().toISOString()
}) {
  let request;
  try {
    request = validateLeadingExerciseAmendmentRequest(
      JSON.parse(requestText),
      expectedSuppliedImages
    );
  } catch (error) {
    if (error.message === "LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID") throw error;
    throw new Error("LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID");
  }
  if (typeof amendedAt !== "string" || !Number.isFinite(Date.parse(amendedAt))) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [input, draft, reviewFile, manifestFile, previewFile, rollbackDirectory] =
    await Promise.all([
      confinedExistingPath(resolvedRoot, "private-inputs", inputPath,
        "LEADING_EXERCISE_AMENDMENT_INPUT_INVALID"),
      confinedExistingPath(resolvedRoot, join("data", "drafts"), draftPath,
        "LEADING_EXERCISE_AMENDMENT_DRAFT_INVALID"),
      confinedExistingPath(resolvedRoot, join("data", "reviews"), reviewPath,
        "LEADING_EXERCISE_AMENDMENT_REVIEW_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
        "LEADING_EXERCISE_AMENDMENT_MANIFEST_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "prepublish-previews"), previewPath,
        "LEADING_EXERCISE_AMENDMENT_PREVIEW_INVALID"),
      confinedExistingPath(resolvedRoot, join("private-inputs", "exercise-media-candidates"), rollbackPath,
        "LEADING_EXERCISE_AMENDMENT_ROLLBACK_INVALID")
    ]);
  let suppliedCalf;
  try {
    suppliedCalf = await realpath(resolve(suppliedCalfPath));
  } catch {
    throw new Error("LEADING_EXERCISE_AMENDMENT_SUPPLIED_IMAGE_INVALID");
  }
  const [
    inputBytes,
    draftBytes,
    reviewBytes,
    manifestBytes,
    previewBytes,
    rollbackManifestBytes,
    suppliedCalfBytes
  ] = await Promise.all([
    readFile(input),
    readFile(draft),
    readFile(reviewFile),
    readFile(manifestFile),
    readFile(previewFile),
    readFile(join(rollbackDirectory, "manifest.json")),
    readFile(suppliedCalf)
  ]);
  const routine = parseJsonBytes(draftBytes, "LEADING_EXERCISE_AMENDMENT_DRAFT_INVALID");
  const review = parseJsonBytes(reviewBytes, "LEADING_EXERCISE_AMENDMENT_REVIEW_INVALID");
  const manifest = parseJsonBytes(manifestBytes, "LEADING_EXERCISE_AMENDMENT_MANIFEST_INVALID");
  const preview = parseJsonBytes(previewBytes, "LEADING_EXERCISE_AMENDMENT_PREVIEW_INVALID");
  const rollbackManifest = parseJsonBytes(
    rollbackManifestBytes,
    "LEADING_EXERCISE_AMENDMENT_ROLLBACK_INVALID"
  );
  validateRoutine(routine);
  const inputRelativePath = portablePath(relative(resolvedRoot, input));
  const draftRelativePath = portablePath(relative(resolvedRoot, draft));
  const reviewRelativePath = portablePath(relative(resolvedRoot, reviewFile));
  const manifestRelativePath = portablePath(relative(resolvedRoot, manifestFile));
  const previewRelativePath = portablePath(relative(resolvedRoot, previewFile));
  const rollbackRelativePath = portablePath(relative(resolvedRoot, rollbackDirectory));
  if (
    routine.id !== ROUTINE_ID ||
    routine.source?.videoId !== VIDEO_ID ||
    basename(draft) !== `${VIDEO_ID}--${ROUTINE_ID}.json` ||
    basename(reviewFile) !== basename(draft) ||
    routine.status !== "reviewed" ||
    !routine.review ||
    routine.contentAuthority?.mode !== "source_evidenced" ||
    routine.provenance?.inputType !== "manual_observation" ||
    routine.provenance.inputSha256 !== sha256(inputBytes) ||
    review.verdict !== "approve" ||
    review.jobId?.length < 1 ||
    review.routineId !== ROUTINE_ID ||
    review.videoId !== VIDEO_ID ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    review.goalCorrection ||
    review.semanticCorrection ||
    review.contractRepair ||
    review.previewAmendment ||
    review.leadingExerciseAmendment
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REVIEW_CHAIN_INVALID");
  }
  if (
    manifest.captureManifestVersion !== 3 ||
    manifest.invocationCount !== 2 ||
    manifest.routineId !== ROUTINE_ID ||
    manifest.videoId !== VIDEO_ID ||
    manifest.inputPath !== inputRelativePath ||
    manifest.inputSha256 !== sha256(inputBytes) ||
    manifest.draftPath !== draftRelativePath ||
    manifest.draftSha256 !== sha256(draftBytes) ||
    manifest.reviewPath !== reviewRelativePath ||
    manifest.reviewSha256 !== sha256(reviewBytes) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length !== 6 ||
    manifest.entries.some(({ target }, index) => target !== `1-${index + 1}`) ||
    manifest.entries[0].sha256 !== request.suppliedImages.standingSingleLegCurl.sha256 ||
    manifest.entries[0].width !== request.suppliedImages.standingSingleLegCurl.width ||
    manifest.entries[0].height !== request.suppliedImages.standingSingleLegCurl.height ||
    manifest.entries[0].origin?.mode !== "direct_hui_supplied" ||
    !Array.isArray(manifest.huiReplacementBatches) ||
    manifest.huiReplacementBatches.length !== 1
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_MANIFEST_INVALID");
  }
  if (
    rollbackManifest.captureManifestVersion !== 2 ||
    rollbackManifest.invocationCount !== 2 ||
    rollbackManifest.routineId !== ROUTINE_ID ||
    rollbackManifest.videoId !== VIDEO_ID ||
    !Array.isArray(rollbackManifest.entries) ||
    rollbackManifest.entries.length !== 6 ||
    rollbackManifest.entries.some(({ target }, index) => target !== `1-${index + 1}`)
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_ROLLBACK_INVALID");
  }
  if (
    preview.prepublishManifestVersion !== 1 ||
    preview.state !== "AWAITING_HUI_PREVIEW_APPROVAL" ||
    preview.routineId !== ROUTINE_ID ||
    preview.videoId !== VIDEO_ID ||
    preview.inputPath !== inputRelativePath ||
    preview.inputSha256 !== sha256(inputBytes) ||
    preview.draftPath !== draftRelativePath ||
    preview.draftSha256 !== sha256(draftBytes) ||
    preview.reviewPath !== reviewRelativePath ||
    preview.reviewSha256 !== sha256(reviewBytes) ||
    preview.candidateManifestPath !== manifestRelativePath ||
    preview.candidateManifestSha256 !== sha256(manifestBytes) ||
    preview.compositeDigest !== request.rejectedPreviewDigest
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_PREVIEW_INVALID");
  }
  const calfDimensions = parsePngDimensions(
    suppliedCalfBytes,
    "LEADING_EXERCISE_AMENDMENT_SUPPLIED_IMAGE_INVALID"
  );
  if (
    sha256(suppliedCalfBytes) !== request.suppliedImages.standingMachineCalfRaise.sha256 ||
    calfDimensions.width !== request.suppliedImages.standingMachineCalfRaise.width ||
    calfDimensions.height !== request.suppliedImages.standingMachineCalfRaise.height
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_SUPPLIED_IMAGE_INVALID");
  }
  const candidateDirectory = dirname(manifestFile);
  const currentCandidateFiles = await readBoundCandidateTree({
    rootDir: resolvedRoot,
    directory: candidateDirectory,
    manifest,
    code: "LEADING_EXERCISE_AMENDMENT_CANDIDATES_INVALID"
  });
  const rollbackCandidateFiles = await readBoundCandidateTree({
    rootDir: resolvedRoot,
    directory: rollbackDirectory,
    manifest: rollbackManifest,
    code: "LEADING_EXERCISE_AMENDMENT_ROLLBACK_INVALID"
  });
  const amendmentDirectory = join(
    resolvedRoot,
    LEADING_EXERCISE_AMENDMENT_ROOT,
    ROUTINE_ID
  );
  if (await pathExists(amendmentDirectory)) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_LIMIT_REACHED");
  }
  const amendedInputBytes = Buffer.from(
    buildLeadingExerciseAmendedInput(
      inputBytes.toString("utf8"),
      request,
      expectedSuppliedImages
    )
  );
  const amendedDraftBytes = Buffer.from(
    serializeLeadingExerciseAmendedDraft(
      routine,
      request,
      amendedInputBytes,
      expectedSuppliedImages
    )
  );
  const amendmentBase = portablePath(join(LEADING_EXERCISE_AMENDMENT_ROOT, ROUTINE_ID));
  const audit = {
    amendmentSchemaVersion: 1,
    amendmentKind: LEADING_EXERCISE_AMENDMENT_KIND,
    authorizationRef: request.authorizationRef,
    amendedAt,
    routineId: ROUTINE_ID,
    videoId: VIDEO_ID,
    observation: structuredClone(request.observation),
    suppliedImages: structuredClone(request.suppliedImages),
    qwenHistory: {
      completionCount: 1,
      jobIds: [review.jobId]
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
      mediaManifestPath: manifestRelativePath,
      mediaManifestSha256: sha256(manifestBytes),
      mediaManifestArchivePath: `${amendmentBase}/original-candidates/manifest.json`,
      candidatesArchivePath: `${amendmentBase}/original-candidates`,
      candidatesTreeSha256: treeDigest(currentCandidateFiles),
      previewManifestPath: previewRelativePath,
      previewManifestSha256: sha256(previewBytes),
      previewManifestArchivePath: `${amendmentBase}/rejected-preview-manifest.json`,
      rejectedPreviewDigest: preview.compositeDigest,
      replacementRollbackPath: rollbackRelativePath,
      replacementRollbackArchivePath: `${amendmentBase}/prior-replacement-rollback`,
      replacementRollbackTreeSha256: treeDigest(rollbackCandidateFiles)
    },
    amended: {
      inputPath: `${amendmentBase}/amended-input.md`,
      inputSha256: sha256(amendedInputBytes),
      draftPath: draftRelativePath,
      draftSha256: sha256(amendedDraftBytes),
      draftArchivePath: `${amendmentBase}/amended-draft.json`
    },
    changes: {
      insertedTarget: "1-1",
      shiftedTargets: ["1-1", "1-6"],
      curlEvidenceStart: { before: 58, after: 63 }
    }
  };
  await mkdir(dirname(amendmentDirectory), { recursive: true });
  const staging = await mkdtemp(join(dirname(amendmentDirectory), `.${ROUTINE_ID}-amendment-`));
  try {
    await Promise.all([
      writeFile(join(staging, "original-input.md"), inputBytes, { flag: "wx" }),
      writeFile(join(staging, "original-draft.json"), draftBytes, { flag: "wx" }),
      writeFile(join(staging, "original-review.json"), reviewBytes, { flag: "wx" }),
      writeFile(join(staging, "rejected-preview-manifest.json"), previewBytes, { flag: "wx" }),
      writeFile(join(staging, "second-observation.json"), stableJsonStringify(request.observation), { flag: "wx" }),
      writeFile(join(staging, "supplied-standing-machine-calf-raise.png"), suppliedCalfBytes, { flag: "wx" }),
      writeFile(join(staging, "amended-input.md"), amendedInputBytes, { flag: "wx" }),
      writeFile(join(staging, "amended-draft.json"), amendedDraftBytes, { flag: "wx" }),
      writeFile(join(staging, "amendment.json"), stableJsonStringify(audit), { flag: "wx" }),
      writeTree(join(staging, "original-candidates"), currentCandidateFiles),
      writeTree(join(staging, "prior-replacement-rollback"), rollbackCandidateFiles)
    ]);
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
    amendmentRelativePath: `${amendmentBase}/amendment.json`,
    amendedInputRelativePath: audit.amended.inputPath,
    draftRelativePath,
    rejectedPreviewDigest: preview.compositeDigest,
    qwenCompletionCount: 1
  };
}

async function readArchiveFile(rootDir, amendmentBase, relativePath, expectedHash) {
  if (
    typeof relativePath !== "string" ||
    !relativePath.startsWith(`${amendmentBase}/`) ||
    !HASH.test(String(expectedHash))
  ) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  const file = await confinedExistingPath(
    rootDir,
    LEADING_EXERCISE_AMENDMENT_ROOT,
    join(rootDir, ...relativePath.split("/")),
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  const bytes = await readFile(file);
  if (sha256(bytes) !== expectedHash) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  return bytes;
}

export async function readPreparedRejectedPreviewLeadingExerciseAmendment({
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
    LEADING_EXERCISE_AMENDMENT_ROOT,
    amendmentPath,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  if (basename(auditFile) !== "amendment.json") {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  const auditBytes = await readFile(auditFile);
  const audit = parseJsonBytes(
    auditBytes,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  const auditRelativePath = portablePath(relative(resolvedRoot, auditFile));
  const amendmentBase = portablePath(join(
    LEADING_EXERCISE_AMENDMENT_ROOT,
    candidate.id
  ));
  const inputRelativePath = portablePath(relative(resolvedRoot, inputPath));
  const draftRelativePath = portablePath(relative(resolvedRoot, draftPath));
  if (
    audit.amendmentSchemaVersion !== 1 ||
    audit.amendmentKind !== LEADING_EXERCISE_AMENDMENT_KIND ||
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
    audit.qwenHistory?.completionCount !== 1 ||
    !Array.isArray(audit.qwenHistory.jobIds) ||
    audit.qwenHistory.jobIds.length !== 1 ||
    typeof audit.qwenHistory.jobIds[0] !== "string" ||
    audit.qwenHistory.jobIds[0].length === 0 ||
    audit.changes?.insertedTarget !== "1-1" ||
    JSON.stringify(audit.changes?.shiftedTargets) !== JSON.stringify(["1-1", "1-6"]) ||
    audit.changes?.curlEvidenceStart?.before !== 58 ||
    audit.changes?.curlEvidenceStart?.after !== 63 ||
    !HASH.test(String(audit.original?.rejectedPreviewDigest))
  ) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  const [
    originalInputBytes,
    originalDraftBytes,
    originalReviewBytes,
    originalManifestBytes,
    originalPreviewBytes,
    archivedAmendedDraftBytes,
    suppliedCalfBytes
  ] = await Promise.all([
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.original.inputArchivePath, audit.original.inputSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.original.draftArchivePath, audit.original.draftSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.original.reviewArchivePath, audit.original.reviewSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.original.mediaManifestArchivePath, audit.original.mediaManifestSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.original.previewManifestArchivePath, audit.original.previewManifestSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      audit.amended.draftArchivePath, audit.amended.draftSha256),
    readArchiveFile(resolvedRoot, amendmentBase,
      `${amendmentBase}/supplied-standing-machine-calf-raise.png`,
      audit.suppliedImages?.standingMachineCalfRaise?.sha256)
  ]);
  const originalReview = parseJsonBytes(
    originalReviewBytes,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  const originalPreview = parseJsonBytes(
    originalPreviewBytes,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  const originalManifest = parseJsonBytes(
    originalManifestBytes,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  if (
    originalReview.verdict !== "approve" ||
    originalReview.jobId !== audit.qwenHistory.jobIds[0] ||
    originalPreview.compositeDigest !== audit.original.rejectedPreviewDigest ||
    originalManifest.captureManifestVersion !== 3 ||
    originalManifest.invocationCount !== 2 ||
    originalManifest.entries?.[0]?.sha256 !==
      audit.suppliedImages?.standingSingleLegCurl?.sha256 ||
    parsePngDimensions(
      suppliedCalfBytes,
      "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
    ).width !== audit.suppliedImages.standingMachineCalfRaise.width ||
    !archivedAmendedDraftBytes.equals(draftBytes)
  ) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  const originalRoutine = parseJsonBytes(
    originalDraftBytes,
    "QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID"
  );
  const request = {
    amendmentSchemaVersion: audit.amendmentSchemaVersion,
    authorizationRef: audit.authorizationRef,
    rejectedPreviewDigest: audit.original.rejectedPreviewDigest,
    observation: audit.observation,
    suppliedImages: audit.suppliedImages
  };
  let expectedInputBytes;
  let expectedDraft;
  try {
    expectedInputBytes = Buffer.from(buildLeadingExerciseAmendedInput(
      originalInputBytes.toString("utf8"),
      request,
      audit.suppliedImages
    ));
    expectedDraft = buildLeadingExerciseAmendedDraft(
      originalRoutine,
      request,
      expectedInputBytes,
      audit.suppliedImages
    );
  } catch {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  if (
    !expectedInputBytes.equals(inputBytes) ||
    stableJsonStringify(expectedDraft) !== stableJsonStringify(candidate)
  ) {
    throw new Error("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
  return {
    audit,
    auditRelativePath,
    auditSha256: sha256(auditBytes),
    priorQwenJobIds: [...audit.qwenHistory.jobIds],
    priorQwenCompletionCount: audit.qwenHistory.completionCount,
    rejectedPreviewDigest: audit.original.rejectedPreviewDigest,
    insertedTarget: audit.changes.insertedTarget,
    shiftedTargets: [...audit.changes.shiftedTargets],
    suppliedImageSha256: audit.suppliedImages.standingMachineCalfRaise.sha256
  };
}

function cropForDimensions(width, height) {
  return width * 9 === height * 16
    ? { kind: "full_frame", aspectRatio: "16:9" }
    : {
        kind: "css_object_fit_cover",
        aspectRatio: "16:9",
        objectPosition: "50% 50%"
      };
}

export async function rebindRejectedPreviewLeadingExerciseAmendment({
  rootDir = process.cwd(),
  amendmentPath,
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  reboundAt = new Date().toISOString()
}) {
  if (typeof reboundAt !== "string" || !Number.isFinite(Date.parse(reboundAt))) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const [auditFile, input, draft, reviewFile, manifestFile] = await Promise.all([
    confinedExistingPath(resolvedRoot, LEADING_EXERCISE_AMENDMENT_ROOT, amendmentPath,
      "LEADING_EXERCISE_AMENDMENT_REBIND_AUDIT_INVALID"),
    confinedExistingPath(resolvedRoot, LEADING_EXERCISE_AMENDMENT_ROOT, inputPath,
      "LEADING_EXERCISE_AMENDMENT_REBIND_INPUT_INVALID"),
    confinedExistingPath(resolvedRoot, join("data", "drafts"), draftPath,
      "LEADING_EXERCISE_AMENDMENT_REBIND_DRAFT_INVALID"),
    confinedExistingPath(resolvedRoot, join("data", "reviews"), reviewPath,
      "LEADING_EXERCISE_AMENDMENT_REBIND_REVIEW_INVALID"),
    confinedExistingPath(resolvedRoot, join("private-inputs", "exercise-media-candidates"), manifestPath,
      "LEADING_EXERCISE_AMENDMENT_REBIND_MANIFEST_INVALID")
  ]);
  const [auditBytes, inputBytes, draftBytes, reviewBytes, manifestBytes] = await Promise.all([
    readFile(auditFile),
    readFile(input),
    readFile(draft),
    readFile(reviewFile),
    readFile(manifestFile)
  ]);
  const audit = parseJsonBytes(auditBytes,
    "LEADING_EXERCISE_AMENDMENT_REBIND_AUDIT_INVALID");
  const routine = parseJsonBytes(draftBytes,
    "LEADING_EXERCISE_AMENDMENT_REBIND_DRAFT_INVALID");
  const review = parseJsonBytes(reviewBytes,
    "LEADING_EXERCISE_AMENDMENT_REBIND_REVIEW_INVALID");
  const manifest = parseJsonBytes(manifestBytes,
    "LEADING_EXERCISE_AMENDMENT_REBIND_MANIFEST_INVALID");
  validateRoutine(routine);
  const auditRelativePath = portablePath(relative(resolvedRoot, auditFile));
  const inputRelativePath = portablePath(relative(resolvedRoot, input));
  const draftRelativePath = portablePath(relative(resolvedRoot, draft));
  const reviewRelativePath = portablePath(relative(resolvedRoot, reviewFile));
  const reviewedAmendment = review.leadingExerciseAmendment;
  if (
    audit.amendmentSchemaVersion !== 1 ||
    audit.amendmentKind !== LEADING_EXERCISE_AMENDMENT_KIND ||
    audit.amended?.inputPath !== inputRelativePath ||
    audit.amended.inputSha256 !== sha256(inputBytes) ||
    audit.amended.draftPath !== draftRelativePath ||
    routine.status !== "reviewed" ||
    routine.review === null ||
    routine.id !== audit.routineId ||
    routine.source?.videoId !== audit.videoId ||
    routine.provenance?.inputSha256 !== sha256(inputBytes) ||
    routine.blocks?.[0]?.exercises?.length !== 7 ||
    review.verdict !== "approve" ||
    review.routineId !== routine.id ||
    review.videoId !== routine.source.videoId ||
    review.inputPath !== inputRelativePath ||
    review.inputSha256 !== sha256(inputBytes) ||
    review.draftPath !== draftRelativePath ||
    review.extractedDraftSha256 !== audit.amended.draftSha256 ||
    review.reviewedDraftSha256 !== sha256(draftBytes) ||
    reviewedAmendment?.schemaVersion !== 1 ||
    reviewedAmendment.kind !== LEADING_EXERCISE_AMENDMENT_KIND ||
    reviewedAmendment.auditPath !== auditRelativePath ||
    reviewedAmendment.auditSha256 !== sha256(auditBytes) ||
    reviewedAmendment.rejectedPreviewDigest !== audit.original?.rejectedPreviewDigest ||
    reviewedAmendment.insertedTarget !== "1-1" ||
    JSON.stringify(reviewedAmendment.shiftedTargets) !== JSON.stringify(["1-1", "1-6"]) ||
    reviewedAmendment.suppliedImageSha256 !==
      audit.suppliedImages?.standingMachineCalfRaise?.sha256 ||
    reviewedAmendment.totalQwenCompletions < 2 ||
    reviewedAmendment.totalQwenCompletions > 4
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_REVIEW_INVALID");
  }
  const archivedManifest = await readArchiveFile(
    resolvedRoot,
    portablePath(join(LEADING_EXERCISE_AMENDMENT_ROOT, routine.id)),
    audit.original.mediaManifestArchivePath,
    audit.original.mediaManifestSha256
  );
  if (
    manifest.captureManifestVersion !== 3 ||
    manifest.invocationCount !== 2 ||
    manifest.routineId !== routine.id ||
    manifest.videoId !== routine.source.videoId ||
    sha256(manifestBytes) !== audit.original.mediaManifestSha256 ||
    !manifestBytes.equals(archivedManifest) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length !== 6
  ) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_MANIFEST_INVALID");
  }
  const candidateDirectory = dirname(manifestFile);
  const currentFiles = await readBoundCandidateTree({
    rootDir: resolvedRoot,
    directory: candidateDirectory,
    manifest,
    code: "LEADING_EXERCISE_AMENDMENT_REBIND_CANDIDATE_INVALID"
  });
  const suppliedCalfBytes = await readArchiveFile(
    resolvedRoot,
    portablePath(join(LEADING_EXERCISE_AMENDMENT_ROOT, routine.id)),
    `${portablePath(join(LEADING_EXERCISE_AMENDMENT_ROOT, routine.id))}/supplied-standing-machine-calf-raise.png`,
    audit.suppliedImages.standingMachineCalfRaise.sha256
  );
  const exercises = routine.blocks[0].exercises;
  const candidateRelativeDirectory = portablePath(relative(resolvedRoot, candidateDirectory));
  const suppliedEntry = {
    target: "1-1",
    blockOrder: 1,
    exerciseOrder: 1,
    exerciseName: exercises[0].name,
    evidenceStartSeconds: exercises[0].evidence.startSeconds,
    evidenceEndSeconds: exercises[0].evidence.endSeconds,
    candidatePath: `${candidateRelativeDirectory}/1-1.png`,
    sha256: sha256(suppliedCalfBytes),
    width: audit.suppliedImages.standingMachineCalfRaise.width,
    height: audit.suppliedImages.standingMachineCalfRaise.height,
    crop: cropForDimensions(
      audit.suppliedImages.standingMachineCalfRaise.width,
      audit.suppliedImages.standingMachineCalfRaise.height
    ),
    origin: {
      mode: "direct_hui_supplied",
      suppliedBy: "Hui",
      authorizationRef: audit.authorizationRef,
      suppliedAt: audit.amendedAt
    }
  };
  const shiftedEntries = manifest.entries.map((entry, index) => {
    const exercise = exercises[index + 1];
    const target = `1-${index + 2}`;
    return {
      ...structuredClone(entry),
      target,
      blockOrder: 1,
      exerciseOrder: index + 2,
      exerciseName: exercise.name,
      evidenceStartSeconds: exercise.evidence.startSeconds,
      evidenceEndSeconds: exercise.evidence.endSeconds,
      candidatePath: `${candidateRelativeDirectory}/${target}.png`
    };
  });
  const rollbackRelativePath = `${candidateRelativeDirectory}.before-leading-exercise-amendment-${sha256(manifestBytes).slice(0, 12)}`;
  const rollbackDirectory = join(resolvedRoot, ...rollbackRelativePath.split("/"));
  if (await pathExists(rollbackDirectory)) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_LIMIT_REACHED");
  }
  const nextManifest = {
    ...manifest,
    captureManifestVersion: 6,
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    entries: [suppliedEntry, ...shiftedEntries],
    leadingExerciseAmendment: {
      schemaVersion: 1,
      kind: LEADING_EXERCISE_AMENDMENT_KIND,
      auditPath: auditRelativePath,
      auditSha256: sha256(auditBytes),
      rejectedPreviewDigest: audit.original.rejectedPreviewDigest,
      originalManifestSha256: sha256(manifestBytes),
      originalCandidatesArchivePath: audit.original.candidatesArchivePath,
      originalCandidatesTreeSha256: audit.original.candidatesTreeSha256,
      insertedTarget: "1-1",
      shiftedTargets: ["1-1", "1-6"],
      suppliedCalfSha256: suppliedEntry.sha256,
      suppliedCurlSha256: shiftedEntries[0].sha256,
      originalInvocationCount: manifest.invocationCount,
      captureInvocationAdded: false,
      reboundAt
    }
  };
  const staging = await mkdtemp(join(dirname(candidateDirectory), `.${routine.id}-leading-rebind-`));
  try {
    await writeFile(join(staging, "1-1.png"), suppliedCalfBytes, { flag: "wx" });
    for (const [index, entry] of shiftedEntries.entries()) {
      await writeFile(
        join(staging, `${entry.target}.png`),
        currentFiles.get(`1-${index + 1}.png`),
        { flag: "wx" }
      );
    }
    await writeFile(join(staging, "manifest.json"), stableJsonStringify(nextManifest), {
      flag: "wx"
    });
    await rename(candidateDirectory, rollbackDirectory);
    try {
      await rename(staging, candidateDirectory);
    } catch (error) {
      await rename(rollbackDirectory, candidateDirectory).catch(() => {});
      throw error;
    }
  } catch (error) {
    await rm(staging, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
  const writtenManifestBytes = await readFile(manifestFile);
  const writtenManifest = parseJsonBytes(
    writtenManifestBytes,
    "LEADING_EXERCISE_AMENDMENT_REBIND_WRITE_VERIFY_FAILED"
  );
  if (stableJsonStringify(writtenManifest) !== stableJsonStringify(nextManifest)) {
    throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_WRITE_VERIFY_FAILED");
  }
  for (const entry of nextManifest.entries) {
    if (sha256(await readFile(join(candidateDirectory, `${entry.target}.png`))) !== entry.sha256) {
      throw new Error("LEADING_EXERCISE_AMENDMENT_REBIND_WRITE_VERIFY_FAILED");
    }
  }
  return {
    manifestRelativePath: portablePath(relative(resolvedRoot, manifestFile)),
    rollbackRelativePath,
    preserved: shiftedEntries.length,
    invocationCount: nextManifest.invocationCount
  };
}
