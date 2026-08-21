import { createHash } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  readdir,
  realpath,
  writeFile
} from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import {
  canonicalYouTubeUrl,
  parseExtractionEnvelope,
  stableJsonStringify,
  validateRoutine
} from "./routine-data.mjs";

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

export async function promoteRoutine({
  rootDir = process.cwd(),
  draftPath,
  inputPath
}) {
  if (!draftPath || !inputPath) {
    throw new Error("PROMOTION_USAGE: draftPath and inputPath are required");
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
  const reviewed = await readJson(confinedDraft, "DRAFT");
  validateRoutine(reviewed);

  if (reviewed.status !== "reviewed") {
    throw new Error("PROMOTION_BLOCKED: draft status must be reviewed");
  }
  const expectedDraftName = `${reviewed.source.videoId}--${reviewed.id}.json`;
  if (basename(confinedDraft) !== expectedDraftName) {
    throw new Error(`DRAFT_PATH_INVALID: expected data/drafts/${expectedDraftName}`);
  }

  const inputBytes = await readFile(confinedInput);
  const inputSha256 = sha256(inputBytes);
  if (inputSha256 !== reviewed.provenance.inputSha256) {
    throw new Error(
      "INPUT_HASH_MISMATCH: provenance.inputSha256 does not match the supplied authorized input"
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

  const verification = await writeAndVerify(outputPath, published);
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
