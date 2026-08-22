import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import {
  canonicalYouTubeUrl,
  parseExtractionEnvelope,
  stableJsonStringify,
  validateRoutine
} from "./routine-data.mjs";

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

function parseQwenReviewWrapper(wrapperText, { inputTarget, draftTarget, exercises }) {
  const wrapper = parseJsonDocument(wrapperText, "QWEN_REVIEW_INVALID");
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

  const result = parseJsonDocument(wrapper.rawOutput, "QWEN_REVIEW_INVALID");
  const expectedResultKeys = [
    "reviewSchemaVersion",
    "verdict",
    "summary",
    "checks",
    "exerciseChecks",
    "blockedReasons"
  ];
  if (!exactKeys(result, expectedResultKeys) || result.reviewSchemaVersion !== 1) {
    throw new Error("QWEN_REVIEW_INVALID: output does not match review schema version 1");
  }
  if (result.verdict !== "approve") {
    throw new Error("QWEN_REVIEW_BLOCKED: verdict must be approve");
  }
  if (
    typeof result.summary !== "string" ||
    result.summary.length < 1 ||
    result.summary.length > 500
  ) {
    throw new Error("QWEN_REVIEW_INVALID: summary must contain 1 to 500 characters");
  }
  if (
    !exactKeys(result.checks, QWEN_CHECK_NAMES) ||
    QWEN_CHECK_NAMES.some((name) => result.checks[name] !== "supported")
  ) {
    throw new Error("QWEN_REVIEW_BLOCKED: every review check must be supported");
  }
  if (!Array.isArray(result.blockedReasons) || result.blockedReasons.length !== 0) {
    throw new Error("QWEN_REVIEW_BLOCKED: blockedReasons must be empty");
  }
  if (
    !Array.isArray(result.exerciseChecks) ||
    result.exerciseChecks.length !== exercises.length
  ) {
    throw new Error("QWEN_REVIEW_INVALID: exercise checks must match the draft exercises");
  }

  for (const [index, check] of result.exerciseChecks.entries()) {
    const exercise = exercises[index];
    if (
      !exactKeys(check, ["order", "name", "status", "evidenceRef", "note"]) ||
      check.order !== exercise.order ||
      check.name !== exercise.name ||
      check.status !== "supported" ||
      typeof check.evidenceRef !== "string" ||
      check.evidenceRef.length === 0 ||
      typeof check.note !== "string" ||
      check.note.length === 0
    ) {
      throw new Error("QWEN_REVIEW_BLOCKED: every exercise must have supported evidence");
    }
  }

  return { jobId: wrapper.jobId, result };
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
  const hashPattern = /^[a-f0-9]{64}$/;
  const exercises = reviewed.blocks.flatMap((block) => block.exercises);
  if (
    !exactKeys(reviewRecord, expectedKeys) ||
    reviewRecord.reviewSchemaVersion !== 1 ||
    reviewRecord.reviewer !== "qwen-through-cc-suite" ||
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
    reviewRecord.exerciseChecks.length !== exercises.length
  ) {
    return false;
  }

  return reviewRecord.exerciseChecks.every((check, index) => {
    const exercise = exercises[index];
    return (
      exactKeys(check, ["order", "name", "status", "evidenceRef", "note"]) &&
      check.order === exercise.order &&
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
  const exercises = candidate.blocks.flatMap((block) => block.exercises);
  const { jobId, result } = parseQwenReviewWrapper(wrapperText, {
    inputTarget,
    draftTarget,
    exercises
  });

  const reviewed = structuredClone(candidate);
  reviewed.status = "reviewed";
  reviewed.review = {
    reviewedBy: "Qwen through cc-suite",
    reviewedAt,
    sourceMatch: "verified",
    availabilityWarningAcknowledged:
      reviewed.source.availability === "embedding_disabled",
    notes: `Qwen evidence review ${jobId} approved this draft against the authorized input.`
  };
  validateRoutine(reviewed);

  const reviewedDraftBytes = stableJsonStringify(reviewed);
  const reviewRecord = {
    reviewSchemaVersion: 1,
    jobId,
    reviewer: "qwen-through-cc-suite",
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
    blockedReasons: result.blockedReasons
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
    try {
      await rm(reviewPath, { force: true });
      await writeFile(confinedDraft, extractedDraftBytes, { flag: "w" });
      const restoredDraftBytes = await readFile(confinedDraft);
      if (!restoredDraftBytes.equals(extractedDraftBytes)) {
        throw new Error(`DRAFT_ROLLBACK_VERIFY_FAILED: ${draftTarget}`);
      }
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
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

export async function promoteRoutine({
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
    reviewed.review?.reviewedBy !== "Qwen through cc-suite" ||
    typeof reviewed.review.notes !== "string" ||
    !reviewed.review.notes.includes(reviewRecord.jobId)
  ) {
    throw new Error(
      "PROMOTION_BLOCKED: draft must match its completed Qwen approval record"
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
    report: {
      routineCount: routines.length,
      formats: [...new Set(routines.flatMap((routine) => routine.blocks.map((block) => block.format)))].sort(),
      policyStatus: policy.status
    }
  };
}

export async function buildCatalog({ rootDir = process.cwd() } = {}) {
  const { routines, report } = await validateRepository({ rootDir });
  const catalog = {
    catalogVersion: 1,
    schemaVersion: 2,
    count: routines.length,
    routines
  };
  const outputDirectory = await confinedOutputDirectory(rootDir, join("public", "data"));
  const outputPath = join(outputDirectory, "catalog.json");
  const verification = await writeAndVerify(outputPath, catalog, { replace: true });
  const relativePath = join("public", "data", "catalog.json");

  return { relativePath, report, ...verification };
}
