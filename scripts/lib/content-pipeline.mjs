// Read-only validation of the reviewed routine and artwork inputs for Android.
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { prepareIllustrationCatalog } from "./illustration-catalog.mjs";
import { canonicalYouTubeUrl, validateRoutine } from "./routine-data.mjs";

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

export async function validateRepository({ rootDir = process.cwd() } = {}) {
  const content = (name) => readJson(join(rootDir, "content", name + ".json"), name);
  const blacklist = await content("exercise-blacklist");
  const artwork = await content("exercise-illustrations");
  const registry = await content("sources");
  const vocabulary = await content("vocabularies");
  const routinesDirectory = join(rootDir, "data", "routines");
  const filenames = (await readdir(routinesDirectory)).filter(name => name.endsWith(".json")).sort();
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

  const illustrations = await prepareIllustrationCatalog({ rootDir, routines, registry: artwork, blacklist });
  return { routines, illustrations, blacklist };
}
