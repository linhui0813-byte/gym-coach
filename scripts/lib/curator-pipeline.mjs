import { createHash } from "node:crypto";
import { access, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import {
  canonicalYouTubeUrl,
  stableJsonStringify,
  validateRoutine
} from "./routine-data.mjs";

const REVIEW_CHECKS = [
  "sourceBoundary",
  "specificationIdentity",
  "routineMapping",
  "exerciseOrder",
  "prescriptions",
  "movementCues",
  "safety",
  "disclosure"
];
const ALLOWED_SOURCE_CLAIMS = [
  "exercise identity",
  "exercise order",
  "demonstration timestamp",
  "directly observed movement cue"
];
const EXCLUDED_SOURCE_CLAIMS = [
  "creator-prescribed sets",
  "creator-prescribed repetitions",
  "creator-prescribed rest",
  "creator-prescribed routine structure",
  "creator-prescribed duration",
  "creator-prescribed training goal"
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function exactKeys(value, expected) {
  return Boolean(
    value &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort())
  );
}

function parseJsonDocument(bytes, code) {
  const text = String(bytes).trim();
  if (!text.startsWith("{") || !text.endsWith("}")) {
    throw new Error(`${code}: expected exactly one JSON document`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${code}: expected exactly one JSON document`);
  }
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
  const output = join(root, directory);
  await mkdir(output, { recursive: true });
  const confined = await realpath(output);
  if (!isInside(root, confined) || confined === root) {
    throw new Error(`CURATOR_OUTPUT_PATH_INVALID: ${directory}/ escaped the workspace`);
  }
  return confined;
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

function workspaceRelative(rootDir, path) {
  return relative(resolve(rootDir), resolve(path)).split(sep).join("/");
}

function assertString(value, label, maxLength = 500) {
  if (typeof value !== "string" || value.length < 1 || value.length > maxLength) {
    throw new Error(`CURATOR_SPEC_INVALID: ${label} must be a non-empty string`);
  }
}

function assertInteger(value, label, minimum = 1, maximum = 1000) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`CURATOR_SPEC_INVALID: ${label} must be an integer from ${minimum} to ${maximum}`);
  }
}

function assertSequential(items, label) {
  if (!items.every((item, index) => item.order === index + 1)) {
    throw new Error(`CURATOR_SPEC_INVALID: ${label} orders must be sequential from 1`);
  }
}

function validateCuratorSpec(specification) {
  if (!exactKeys(specification, [
    "curatorSpecVersion",
    "status",
    "routineId",
    "authorship",
    "intendedAudience",
    "publicDisclosure",
    "programmingBasis",
    "demonstrationSource",
    "routine"
  ])) {
    throw new Error("CURATOR_SPEC_INVALID: root fields do not match curator specification version 1, 2, or 3");
  }
  if (![1, 2, 3].includes(specification.curatorSpecVersion) || specification.status !== "proposed") {
    throw new Error("CURATOR_SPEC_INVALID: specification must be proposed version 1, 2, or 3");
  }
  const sourceOnlyProjection = specification.curatorSpecVersion === 3;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(specification.routineId)) {
    throw new Error("CURATOR_SPEC_INVALID: routineId must be a safe slug");
  }
  if (!exactKeys(specification.authorship, [
    "mode", "authoredBy", "authoredAt", "requestedBy", "requestRef", "approvalStatus"
  ])) {
    throw new Error("CURATOR_SPEC_INVALID: authorship fields are invalid");
  }
  if (
    specification.authorship.mode !== "curator_authored" ||
    specification.authorship.authoredBy !== "cto" ||
    specification.authorship.requestedBy !== "Hui" ||
    specification.authorship.approvalStatus !== "pending_hui_approval" ||
    Number.isNaN(Date.parse(specification.authorship.authoredAt))
  ) {
    throw new Error("CURATOR_SPEC_INVALID: authorship must remain pending curator authority by cto for Hui");
  }
  assertString(specification.authorship.requestRef, "authorship.requestRef", 200);
  if (!exactKeys(specification.intendedAudience, [
    "population", "notPersonalized", "notACompleteWeeklyProgram"
  ]) || specification.intendedAudience.notPersonalized !== true ||
    specification.intendedAudience.notACompleteWeeklyProgram !== true) {
    throw new Error("CURATOR_SPEC_INVALID: intended audience must be general and non-personalized");
  }
  assertString(specification.intendedAudience.population, "intendedAudience.population", 180);
  assertString(specification.publicDisclosure, "publicDisclosure", 400);
  if (!Array.isArray(specification.programmingBasis) || (
    sourceOnlyProjection
      ? specification.programmingBasis.length !== 0
      : specification.programmingBasis.length < 1
  )) {
    throw new Error(sourceOnlyProjection
      ? "CURATOR_SPEC_INVALID: version 3 programmingBasis must be empty"
      : "CURATOR_SPEC_INVALID: programmingBasis must contain at least one source");
  }
  for (const [index, basis] of specification.programmingBasis.entries()) {
    if (!exactKeys(basis, ["title", "url", "usedFor"])) {
      throw new Error(`CURATOR_SPEC_INVALID: programmingBasis[${index}] fields are invalid`);
    }
    assertString(basis.title, `programmingBasis[${index}].title`, 240);
    assertString(basis.usedFor, `programmingBasis[${index}].usedFor`, 400);
    if (!/^https:\/\//.test(basis.url)) {
      throw new Error(`CURATOR_SPEC_INVALID: programmingBasis[${index}].url must use HTTPS`);
    }
  }

  const source = specification.demonstrationSource;
  if (!exactKeys(source, [
    "platform", "videoId", "url", "videoTitle", "channelName",
    "authorizedObservationPath", "authorizedObservationSha256", "allowedClaims", "excludedClaims"
  ])) {
    throw new Error("CURATOR_SPEC_INVALID: demonstrationSource fields are invalid");
  }
  if (
    source.platform !== "youtube" ||
    !/^[A-Za-z0-9_-]{11}$/.test(source.videoId) ||
    source.url !== canonicalYouTubeUrl(source.videoId) ||
    source.authorizedObservationPath !== `private-inputs/${source.videoId}--manual-observation.md` ||
    !/^[a-f0-9]{64}$/.test(source.authorizedObservationSha256) ||
    JSON.stringify(source.allowedClaims) !== JSON.stringify(ALLOWED_SOURCE_CLAIMS) ||
    JSON.stringify(source.excludedClaims) !== JSON.stringify(EXCLUDED_SOURCE_CLAIMS)
  ) {
    throw new Error("CURATOR_SPEC_INVALID: demonstration source boundary is invalid");
  }
  assertString(source.videoTitle, "demonstrationSource.videoTitle", 200);
  assertString(source.channelName, "demonstrationSource.channelName", 120);

  const routine = specification.routine;
  if (!exactKeys(routine, [
    "title", "summary", "durationMinutes", "durationBasis", "difficulty", "workoutType",
    "goals", "muscleGroups", "equipment", "sessionVolume", "blocks", "safetyDisclosure"
  ])) {
    throw new Error("CURATOR_SPEC_INVALID: routine fields are invalid");
  }
  assertString(routine.title, "routine.title", 120);
  assertString(routine.summary, "routine.summary", 400);
  if (sourceOnlyProjection) {
    if (routine.durationMinutes !== null || routine.durationBasis !== null) {
      throw new Error("CURATOR_SPEC_INVALID: version 3 duration fields must be null");
    }
  } else {
    assertInteger(routine.durationMinutes, "routine.durationMinutes", 1, 600);
    assertString(routine.durationBasis, "routine.durationBasis", 400);
  }
  assertString(routine.safetyDisclosure, "routine.safetyDisclosure", 281);
  if (!exactKeys(routine.difficulty, ["level", "basis", "notes"]) ||
    !["beginner", "intermediate", "advanced"].includes(routine.difficulty.level) ||
    routine.difficulty.basis !== "curator_rubric") {
    throw new Error("CURATOR_SPEC_INVALID: difficulty must use curator_rubric");
  }
  assertString(routine.difficulty.notes, "routine.difficulty.notes", 240);
  for (const key of ["goals", "muscleGroups", "equipment"]) {
    const minimumLength = sourceOnlyProjection && key === "goals" ? 0 : 1;
    if (!Array.isArray(routine[key]) || routine[key].length < minimumLength || new Set(routine[key]).size !== routine[key].length) {
      throw new Error(`CURATOR_SPEC_INVALID: routine.${key} must contain unique values`);
    }
  }
  const expectedVolumeFields = specification.curatorSpecVersion === 1
    ? ["totalSets", "directBicepsSets", "directTricepsSets"]
    : ["totalSets"];
  if (!exactKeys(routine.sessionVolume, expectedVolumeFields)) {
    throw new Error("CURATOR_SPEC_INVALID: sessionVolume fields are invalid");
  }
  if (sourceOnlyProjection && routine.sessionVolume.totalSets !== null) {
    throw new Error("CURATOR_SPEC_INVALID: version 3 sessionVolume.totalSets must be null");
  }
  if (!Array.isArray(routine.blocks) || routine.blocks.length < 1) {
    throw new Error("CURATOR_SPEC_INVALID: routine.blocks must contain at least one block");
  }
  if (sourceOnlyProjection && routine.blocks.length !== 1) {
    throw new Error("CURATOR_SPEC_INVALID: version 3 must use one observed-sequence block");
  }
  assertSequential(routine.blocks, "routine.blocks");

  let expectedSourceSequence = 1;
  let totalSets = 0;
  for (const [blockIndex, block] of routine.blocks.entries()) {
    if (!exactKeys(block, [
      "order", "name", "phase", "format", "sets", "restBetweenSetsSeconds", "curatorIntent", "exercises"
    ]) || !["warmup", "main", "cooldown"].includes(block.phase) ||
      block.format !== (sourceOnlyProjection ? "other" : "straight_sets")) {
      throw new Error(`CURATOR_SPEC_INVALID: routine.blocks[${blockIndex}] fields are invalid`);
    }
    assertString(block.name, `routine.blocks[${blockIndex}].name`, 120);
    if (sourceOnlyProjection) {
      if (block.sets !== null || block.restBetweenSetsSeconds !== null || block.curatorIntent !== null) {
        throw new Error("CURATOR_SPEC_INVALID: version 3 block prescriptions must be null");
      }
    } else {
      assertString(block.curatorIntent, `routine.blocks[${blockIndex}].curatorIntent`, 300);
      assertInteger(block.sets, `routine.blocks[${blockIndex}].sets`, 1, 100);
      assertInteger(block.restBetweenSetsSeconds, `routine.blocks[${blockIndex}].restBetweenSetsSeconds`, 0, 3600);
    }
    if (!Array.isArray(block.exercises) || block.exercises.length < 1) {
      throw new Error(`CURATOR_SPEC_INVALID: routine.blocks[${blockIndex}].exercises must not be empty`);
    }
    assertSequential(block.exercises, `routine.blocks[${blockIndex}].exercises`);
    for (const [exerciseIndex, exercise] of block.exercises.entries()) {
      if (!exactKeys(exercise, [
        "order", "sourceSequence", "name", "sets", "repetitions", "restAfterSeconds", "perSide",
        "curatorNote", "sourceMovementCue", "demonstrationEvidence"
      ])) {
        throw new Error(`CURATOR_SPEC_INVALID: routine.blocks[${blockIndex}].exercises[${exerciseIndex}] fields are invalid`);
      }
      if (exercise.sourceSequence !== expectedSourceSequence || (
        !sourceOnlyProjection && exercise.sets !== block.sets
      )) {
        throw new Error("CURATOR_SPEC_INVALID: source sequence and authored sets must stay consistent");
      }
      expectedSourceSequence += 1;
      if (!sourceOnlyProjection) totalSets += exercise.sets;
      assertString(exercise.name, "exercise.name", 120);
      assertString(exercise.sourceMovementCue, "exercise.sourceMovementCue", 300);
      if (sourceOnlyProjection) {
        if (
          exercise.sets !== null || exercise.repetitions !== null ||
          exercise.restAfterSeconds !== null || exercise.curatorNote !== null
        ) {
          throw new Error("CURATOR_SPEC_INVALID: version 3 exercise prescriptions must be null");
        }
      } else {
        assertString(exercise.curatorNote, "exercise.curatorNote", 300);
        assertInteger(exercise.repetitions, "exercise.repetitions", 1, 1000);
        assertInteger(exercise.restAfterSeconds, "exercise.restAfterSeconds", 0, 3600);
      }
      if (typeof exercise.perSide !== "boolean" || !exactKeys(exercise.demonstrationEvidence, [
        "startSeconds", "endSeconds", "confidence"
      ])) {
        throw new Error("CURATOR_SPEC_INVALID: exercise prescription or evidence is invalid");
      }
      const evidence = exercise.demonstrationEvidence;
      assertInteger(evidence.startSeconds, "exercise.demonstrationEvidence.startSeconds", 0, 86400);
      assertInteger(evidence.endSeconds, "exercise.demonstrationEvidence.endSeconds", 0, 86400);
      if (evidence.endSeconds < evidence.startSeconds || !["high", "medium", "low"].includes(evidence.confidence)) {
        throw new Error("CURATOR_SPEC_INVALID: exercise demonstration evidence is invalid");
      }
    }
  }
  if ((!sourceOnlyProjection && routine.sessionVolume.totalSets !== totalSets) || (
    specification.curatorSpecVersion === 1 &&
    routine.sessionVolume.directBicepsSets + routine.sessionVolume.directTricepsSets !== totalSets
  )) {
    throw new Error("CURATOR_SPEC_INVALID: sessionVolume does not match authored exercise sets");
  }
  return specification;
}

function validateVocabulary(vocabulary, routine) {
  if (vocabulary?.vocabularyVersion !== 1) {
    throw new Error("CURATOR_VOCABULARY_INVALID: expected vocabularyVersion 1");
  }
  for (const [field, vocabularyField] of [
    ["workoutType", "workoutTypes"],
    ["goals", "goals"],
    ["muscleGroups", "muscleGroups"],
    ["equipment", "equipment"]
  ]) {
    const values = Array.isArray(routine[field]) ? routine[field] : [routine[field]];
    if (!Array.isArray(vocabulary[vocabularyField]) ||
      values.some((value) => !vocabulary[vocabularyField].includes(value))) {
      throw new Error(`CURATOR_VOCABULARY_INVALID: routine.${field} contains an unknown value`);
    }
  }
}

function approvedSource(registry, source) {
  const entry = registry?.sources?.find((candidate) =>
    candidate.platform === "youtube" &&
    candidate.videoId === source.videoId &&
    candidate.canonicalUrl === source.url
  );
  if (registry?.registryVersion !== 1 || !entry || entry.status !== "approved" || entry.approvedBy !== "Hui") {
    throw new Error(`CURATOR_SOURCE_NOT_APPROVED: ${source.videoId}`);
  }
  return entry;
}

function mapCuratorRoutine(specification, specificationSha256, sourceApproval) {
  const { routine, demonstrationSource: source, authorship } = specification;
  const sourceOnlyProjection = specification.curatorSpecVersion === 3;
  return {
    schemaVersion: 3,
    id: specification.routineId,
    status: "draft",
    title: routine.title,
    summary: routine.summary,
    durationMinutes: routine.durationMinutes,
    difficulty: structuredClone(routine.difficulty),
    workoutType: routine.workoutType,
    goals: [...routine.goals],
    muscleGroups: [...routine.muscleGroups],
    equipment: [...routine.equipment],
    blocks: routine.blocks.map((block) => ({
      order: block.order,
      name: block.name,
      phase: block.phase,
      format: block.format,
      repeatCount: sourceOnlyProjection ? null : block.sets,
      durationSeconds: null,
      restBetweenRoundsSeconds: sourceOnlyProjection ? null : block.restBetweenSetsSeconds,
      formatConfig: sourceOnlyProjection
        ? {
            kind: "other",
            description: "Exercises appear in the observed video sequence; no set, round, or interval structure is prescribed."
          }
        : { kind: "straight_sets", sets: block.sets },
      exercises: block.exercises.map((exercise) => ({
        order: exercise.order,
        name: exercise.name,
        aliases: [],
        prescription: sourceOnlyProjection
          ? {
              mode: "source_only",
              value: null,
              unit: null,
              sets: null,
              perSide: exercise.perSide
            }
          : {
              mode: "reps",
              value: exercise.repetitions,
              unit: "reps",
              sets: exercise.sets,
              perSide: exercise.perSide
            },
        restAfterSeconds: sourceOnlyProjection ? null : exercise.restAfterSeconds,
        notes: sourceOnlyProjection
          ? exercise.sourceMovementCue
          : `${exercise.sourceMovementCue} Curator note: ${exercise.curatorNote}`,
        evidence: structuredClone(exercise.demonstrationEvidence)
      }))
    })),
    contentAuthority: {
      mode: "curator_authored",
      author: authorship.authoredBy,
      authoredAt: authorship.authoredAt,
      specificationSha256,
      approvalRef: null,
      previewDigest: null,
      disclosure: specification.publicDisclosure
    },
    source: {
      platform: source.platform,
      videoId: source.videoId,
      url: source.url,
      videoTitle: source.videoTitle,
      channelName: source.channelName,
      availability: "available",
      checkedAt: sourceApproval.approvedAt
    },
    provenance: {
      inputType: "curator_spec",
      inputSha256: specificationSha256,
      extractorVersion: `curator-import-v${specification.curatorSpecVersion}`,
      extractedAt: authorship.authoredAt,
      warnings: [
        sourceOnlyProjection
          ? "The video does not prescribe sets, repetitions, rests, routine structure, duration, or a training goal; those values remain blank."
          : "Sets, repetitions, rests, structure, duration, and goal are curator-authored and are not claims about the demonstration source.",
        `Intended audience: ${specification.intendedAudience.population} This routine is not personalized and is not a complete weekly program.`,
        `Safety disclosure: ${routine.safetyDisclosure}`
      ]
    },
    review: null
  };
}

export async function importCuratorDraft({
  rootDir = process.cwd(),
  specificationPath,
  replace = false
}) {
  const confinedSpecification = await confinedExistingPath(
    rootDir,
    "private-inputs",
    specificationPath,
    "CURATOR_SPEC_PATH_INVALID"
  );
  const specificationBytes = await readFile(confinedSpecification);
  const specification = validateCuratorSpec(
    parseJsonDocument(specificationBytes, "CURATOR_SPEC_INVALID")
  );
  const source = specification.demonstrationSource;
  const expectedSpecificationName = specification.curatorSpecVersion === 1
    ? `${source.videoId}--curator-arm-routine-spec.json`
    : `${source.videoId}--curator-routine-spec.json`;
  if (basename(confinedSpecification) !== expectedSpecificationName) {
    throw new Error(`CURATOR_SPEC_PATH_INVALID: expected private-inputs/${expectedSpecificationName}`);
  }
  const observationPath = await confinedExistingPath(
    rootDir,
    "private-inputs",
    join(rootDir, ...source.authorizedObservationPath.split("/")),
    "CURATOR_OBSERVATION_PATH_INVALID"
  );
  if (sha256(await readFile(observationPath)) !== source.authorizedObservationSha256) {
    throw new Error("CURATOR_OBSERVATION_HASH_MISMATCH: authorized observation bytes changed");
  }
  const [registry, vocabulary] = await Promise.all([
    readFile(join(rootDir, "content", "sources.json"), "utf8").then(JSON.parse),
    readFile(join(rootDir, "content", "vocabularies.json"), "utf8").then(JSON.parse)
  ]);
  const sourceApproval = approvedSource(registry, source);
  validateVocabulary(vocabulary, specification.routine);
  const specificationSha256 = sha256(specificationBytes);
  const draft = mapCuratorRoutine(specification, specificationSha256, sourceApproval);
  validateRoutine(draft);

  const draftDirectory = await confinedOutputDirectory(rootDir, join("data", "drafts"));
  const draftRelativePath = `data/drafts/${source.videoId}--${draft.id}.json`;
  const draftPath = join(draftDirectory, `${source.videoId}--${draft.id}.json`);
  const exists = await pathExists(draftPath);
  if (exists && !replace) throw new Error(`CURATOR_DRAFT_EXISTS: ${draftRelativePath}`);
  const bytes = stableJsonStringify(draft);
  await writeFile(draftPath, bytes, { flag: replace ? "w" : "wx" });
  if (await readFile(draftPath, "utf8") !== bytes) {
    throw new Error("CURATOR_DRAFT_WRITE_FAILED: draft readback mismatch");
  }
  return {
    draftRelativePath,
    draftSha256: sha256(bytes),
    specificationSha256,
    exerciseCount: draft.blocks.flatMap(({ exercises }) => exercises).length,
    replaced: exists
  };
}

function parseCuratorReviewWrapper(wrapperText, { specificationTarget, draftTarget, exercises }) {
  const wrapper = parseJsonDocument(wrapperText, "CURATOR_REVIEW_INVALID");
  if (
    wrapper.status !== "completed" ||
    wrapper.targetsVerified !== true ||
    typeof wrapper.jobId !== "string" ||
    wrapper.jobId.length < 1 ||
    !Array.isArray(wrapper.attempts) ||
    wrapper.attempts.length < 1
  ) {
    throw new Error("CURATOR_REVIEW_INVALID: completed verified cc-suite wrapper required");
  }
  const finalAttempt = wrapper.attempts.at(-1);
  const toolCalls = wrapper.attempts.flatMap((attempt) =>
    Array.isArray(attempt.toolCalls) ? attempt.toolCalls : []
  );
  const targets = new Set([specificationTarget, draftTarget]);
  if (
    finalAttempt?.outcome !== "completed" ||
    finalAttempt.toolBoundaryVerified !== true ||
    toolCalls.length !== 2 ||
    new Set(toolCalls.map(({ path }) => path)).size !== 2 ||
    toolCalls.some(({ name, path }) => name !== "read_file" || !targets.has(path))
  ) {
    throw new Error("CURATOR_REVIEW_INVALID: tool calls must read only the exact specification and draft");
  }

  const result = parseJsonDocument(wrapper.rawOutput, "CURATOR_REVIEW_INVALID");
  if (!exactKeys(result, [
    "curatorReviewSchemaVersion", "verdict", "summary", "checks", "exerciseChecks", "blockedReasons"
  ]) || result.curatorReviewSchemaVersion !== 1) {
    throw new Error("CURATOR_REVIEW_INVALID: output does not match curator review schema version 1");
  }
  if (result.verdict !== "approve") {
    throw new Error("CURATOR_REVIEW_BLOCKED: verdict must be approve");
  }
  assertString(result.summary, "review.summary", 2000);
  if (
    !exactKeys(result.checks, REVIEW_CHECKS) ||
    REVIEW_CHECKS.some((name) => result.checks[name] !== "supported") ||
    !Array.isArray(result.blockedReasons) ||
    result.blockedReasons.length !== 0 ||
    !Array.isArray(result.exerciseChecks) ||
    result.exerciseChecks.length !== exercises.length
  ) {
    throw new Error("CURATOR_REVIEW_BLOCKED: every review check must be supported");
  }
  for (const [index, check] of result.exerciseChecks.entries()) {
    if (!exactKeys(check, ["name", "status", "note"]) ||
      check.name !== exercises[index].name || check.status !== "supported") {
      throw new Error("CURATOR_REVIEW_BLOCKED: every exercise must be supported in draft order");
    }
    assertString(check.note, `review.exerciseChecks[${index}].note`, 500);
  }
  return { wrapper, result };
}

export async function acceptCuratorReview({
  rootDir = process.cwd(),
  specificationPath,
  draftPath,
  wrapperText,
  reviewedAt = new Date().toISOString(),
  replace = false
}) {
  const confinedSpecification = await confinedExistingPath(
    rootDir, "private-inputs", specificationPath, "CURATOR_SPEC_PATH_INVALID"
  );
  const confinedDraft = await confinedExistingPath(
    rootDir, join("data", "drafts"), draftPath, "CURATOR_DRAFT_PATH_INVALID"
  );
  const specificationBytes = await readFile(confinedSpecification);
  const specification = validateCuratorSpec(
    parseJsonDocument(specificationBytes, "CURATOR_SPEC_INVALID")
  );
  const candidateBytes = await readFile(confinedDraft);
  const candidate = parseJsonDocument(candidateBytes, "CURATOR_DRAFT_INVALID");
  validateRoutine(candidate);
  if (candidate.status !== "draft" || candidate.review !== null ||
    candidate.contentAuthority.mode !== "curator_authored") {
    throw new Error("CURATOR_REVIEW_BLOCKED: routine must be an unreviewed curator draft");
  }
  const expectedDraftName = `${candidate.source.videoId}--${candidate.id}.json`;
  if (basename(confinedDraft) !== expectedDraftName) {
    throw new Error(`CURATOR_DRAFT_PATH_INVALID: expected data/drafts/${expectedDraftName}`);
  }
  const specificationSha256 = sha256(specificationBytes);
  if (
    candidate.source.videoId !== specification.demonstrationSource.videoId ||
    candidate.contentAuthority.specificationSha256 !== specificationSha256 ||
    candidate.provenance.inputSha256 !== specificationSha256
  ) {
    throw new Error("CURATOR_REVIEW_HASH_MISMATCH: draft is not bound to the supplied specification");
  }
  const root = await realpath(rootDir);
  const specificationTarget = workspaceRelative(root, confinedSpecification);
  const draftTarget = workspaceRelative(root, confinedDraft);
  const exercises = candidate.blocks.flatMap(({ exercises: items }) => items);
  const { wrapper, result } = parseCuratorReviewWrapper(wrapperText, {
    specificationTarget,
    draftTarget,
    exercises
  });
  if (Number.isNaN(Date.parse(reviewedAt))) {
    throw new Error("CURATOR_REVIEW_INVALID: reviewedAt must be an ISO date-time");
  }

  const reviewed = structuredClone(candidate);
  reviewed.status = "reviewed";
  reviewed.review = {
    reviewedBy: "Qwen through cc-suite",
    reviewedAt,
    reviewKind: "curator_consistency",
    sourceMatch: "demonstration_only",
    availabilityWarningAcknowledged: reviewed.source.availability === "embedding_disabled",
    notes: `Qwen curator consistency review ${wrapper.jobId} approved this authored draft.`
  };
  validateRoutine(reviewed);
  const reviewedBytes = stableJsonStringify(reviewed);
  const reviewRecord = {
    curatorReviewSchemaVersion: 1,
    jobId: wrapper.jobId,
    reviewer: "qwen-through-cc-suite",
    verdict: "approve",
    reviewedAt,
    routineId: reviewed.id,
    videoId: reviewed.source.videoId,
    specificationPath: specificationTarget,
    specificationSha256,
    draftPath: draftTarget,
    extractedDraftSha256: sha256(candidateBytes),
    reviewedDraftSha256: sha256(reviewedBytes),
    summary: result.summary,
    checks: result.checks,
    exerciseChecks: result.exerciseChecks,
    blockedReasons: result.blockedReasons
  };
  const reviewDirectory = await confinedOutputDirectory(rootDir, join("data", "reviews"));
  const reviewRelativePath = `data/reviews/${reviewed.source.videoId}--${reviewed.id}.json`;
  const reviewPath = join(reviewDirectory, `${reviewed.source.videoId}--${reviewed.id}.json`);
  const reviewExists = await pathExists(reviewPath);
  if (reviewExists && !replace) throw new Error(`CURATOR_REVIEW_EXISTS: ${reviewRelativePath}`);
  const previousReviewBytes = reviewExists ? await readFile(reviewPath) : null;

  const reviewBytes = stableJsonStringify(reviewRecord);
  await writeFile(reviewPath, reviewBytes, { flag: replace ? "w" : "wx" });
  try {
    await writeFile(confinedDraft, reviewedBytes, { flag: "w" });
    if (await readFile(confinedDraft, "utf8") !== reviewedBytes ||
      await readFile(reviewPath, "utf8") !== reviewBytes) {
      throw new Error("CURATOR_REVIEW_WRITE_FAILED: review readback mismatch");
    }
  } catch (error) {
    if (previousReviewBytes) {
      await writeFile(reviewPath, previousReviewBytes, { flag: "w" });
    } else {
      await rm(reviewPath, { force: true });
    }
    await writeFile(confinedDraft, candidateBytes, { flag: "w" });
    throw error;
  }
  return {
    draftRelativePath: draftTarget,
    reviewRelativePath,
    reviewedDraftSha256: sha256(reviewedBytes),
    reviewSha256: sha256(reviewBytes),
    replacedReview: reviewExists
  };
}
