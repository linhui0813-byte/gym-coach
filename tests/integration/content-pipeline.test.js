import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  acceptQwenReview,
  buildCatalog,
  importDraft,
  promoteRoutine,
  validateRepository
} from "../../scripts/lib/content-pipeline.mjs";
import {
  extractionEnvelope,
  INPUT_TEXT,
  routineFixture,
  sourceRegistry,
  VIDEO_ID
} from "../helpers/routine-fixtures.js";

async function workspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-test-"));
  await mkdir(join(rootDir, "content"), { recursive: true });
  await mkdir(join(rootDir, "private-inputs"), { recursive: true });
  await mkdir(join(rootDir, "data", "routines"), { recursive: true });
  await writeFile(join(rootDir, "content", "sources.json"), JSON.stringify(sourceRegistry(), null, 2));
  await writeFile(
    join(rootDir, "content", "catalog-policy.json"),
    JSON.stringify({ policyVersion: 1, status: "unconfirmed", targetPublishedRoutines: null }, null, 2)
  );
  await writeFile(
    join(rootDir, "content", "vocabularies.json"),
    JSON.stringify({
      vocabularyVersion: 1,
      workoutTypes: ["full-body"],
      goals: ["strength"],
      muscleGroups: ["quadriceps"],
      equipment: ["dumbbell"]
    })
  );
  await writeFile(
    join(rootDir, "content", "exercise-media.json"),
    JSON.stringify({ registryVersion: 2, media: [] }, null, 2)
  );
  const inputPath = join(rootDir, "private-inputs", "fixture-notes.txt");
  await writeFile(inputPath, INPUT_TEXT);
  return { rootDir, inputPath };
}

const EXERCISE_IMAGE_BYTES = Buffer.from("approved-exercise-image-fixture");

function exerciseMediaEntry(overrides = {}) {
  const routineId = overrides.routineId ?? "media-routine";
  return {
    status: "approved",
    routineId,
    videoId: VIDEO_ID,
    blockOrder: 1,
    exerciseOrder: 1,
    assetPath: `content/exercise-media-assets/${routineId}/goblet-squat.png`,
    sha256: createHash("sha256").update(EXERCISE_IMAGE_BYTES).digest("hex"),
    approvedBy: "Hui",
    approvedAt: "2026-08-23",
    evidenceRef: "chat-media-approval:fixture",
    ...overrides
  };
}

async function writeExerciseMediaRegistry(rootDir, media) {
  await writeFile(
    join(rootDir, "content", "exercise-media.json"),
    JSON.stringify({ registryVersion: 2, media }, null, 2)
  );
}

async function writeExerciseMediaAsset(rootDir, entry, bytes = EXERCISE_IMAGE_BYTES) {
  const asset = join(rootDir, ...entry.assetPath.split("/"));
  await mkdir(join(asset, ".."), { recursive: true });
  await writeFile(asset, bytes);
  return asset;
}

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

function qwenWrapper(candidate) {
  const draftTarget = `data/drafts/${VIDEO_ID}--${candidate.id}.json`;
  const result = {
    reviewSchemaVersion: 1,
    verdict: "approve",
    summary: "Every candidate field is supported by the authorized notes.",
    checks: Object.fromEntries(QWEN_CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: candidate.blocks
      .flatMap((block) => block.exercises)
      .map(({ order, name }) => ({
        order,
        name,
        status: "supported",
        evidenceRef: "00:10-00:40",
        note: "The authorized notes support this exercise."
      })),
    blockedReasons: []
  };
  return {
    jobId: `qwen-review-${candidate.id}`,
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [{
      attempt: 1,
      purpose: "review",
      outcome: "completed",
      toolBoundaryVerified: true,
      toolCalls: [
        { name: "read_file", path: "private-inputs/fixture-notes.txt" },
        { name: "read_file", path: draftTarget }
      ]
    }],
    targetsVerified: true
  };
}

async function acceptCandidate({ rootDir, inputPath, candidate }) {
  const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--${candidate.id}.json`);
  await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
  await writeFile(draftPath, JSON.stringify(candidate, null, 2));
  const accepted = await acceptQwenReview({
    rootDir,
    draftPath,
    inputPath,
    wrapperText: JSON.stringify(qwenWrapper(candidate)),
    reviewedAt: "2026-08-21T23:30:00+08:00"
  });
  return { draftPath, reviewPath: join(rootDir, accepted.reviewRelativePath) };
}

describe("content pipeline", () => {
  it("imports one strict draft to the derived confined destination", async () => {
    const { rootDir } = await workspace();
    const candidate = routineFixture({ id: "safe-routine" });

    const result = await importDraft({
      rootDir,
      inputText: JSON.stringify(extractionEnvelope(candidate)),
      replace: false
    });

    expect(result.relativePath).toBe(`data/drafts/${VIDEO_ID}--safe-routine.json`);
    expect(JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"))).toEqual(candidate);
    expect((await readdir(join(rootDir, "data"))).sort()).toEqual(["drafts", "routines"]);
  });

  it("refuses a collision unless replacement is explicit for the exact pair", async () => {
    const { rootDir } = await workspace();
    const inputText = JSON.stringify(extractionEnvelope(routineFixture({ id: "same-routine" })));
    await importDraft({ rootDir, inputText });

    await expect(importDraft({ rootDir, inputText })).rejects.toThrow(
      `DRAFT_EXISTS: data/drafts/${VIDEO_ID}--same-routine.json`
    );
    await expect(importDraft({ rootDir, inputText, replace: true })).resolves.toMatchObject({ replaced: true });
  });

  it("promotes only a reviewed draft whose authorized input hash matches", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "promoted-routine", inputSha256 });
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });

    const result = await promoteRoutine({ rootDir, draftPath, inputPath, reviewPath });
    const published = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));

    expect(result.relativePath).toBe("data/routines/promoted-routine.json");
    expect(published.status).toBe("published");
    expect(published.review.reviewedBy).toBe("Qwen through cc-suite");
    expect(published.provenance.inputSha256).toBe(inputSha256);
  });

  it("promotes an explicitly approved source without an approvalBasis field", async () => {
    const { rootDir, inputPath } = await workspace();
    const registry = sourceRegistry();
    delete registry.sources[0].approvalBasis;
    await writeFile(
      join(rootDir, "content", "sources.json"),
      JSON.stringify(registry, null, 2)
    );
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "basis-free-source", inputSha256 });
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });

    const result = await promoteRoutine({ rootDir, draftPath, inputPath, reviewPath });
    const published = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));
    const storedRegistry = JSON.parse(
      await readFile(join(rootDir, "content", "sources.json"), "utf8")
    );

    expect(Object.hasOwn(storedRegistry.sources[0], "approvalBasis")).toBe(false);
    expect(published).toMatchObject({
      id: "basis-free-source",
      status: "published"
    });
  });

  it("promotes a Qwen-supported exercise whose source omits target sets and repetitions", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "source-unknown-prescription", inputSha256 });
    candidate.blocks[0].exercises[0].prescription = {
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide: false
    };
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });

    const result = await promoteRoutine({ rootDir, draftPath, inputPath, reviewPath });
    const published = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));

    expect(result.relativePath).toBe("data/routines/source-unknown-prescription.json");
    expect(published.blocks[0].exercises[0].prescription).toEqual({
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide: false
    });
  });

  it("promotes a Qwen-supported routine whose authorized source states no training goal", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "source-unknown-goal", inputSha256 });
    candidate.goals = [];
    candidate.provenance.warnings.push(
      "The authorized input states no training goal, so the goals list remains empty."
    );
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });

    const result = await promoteRoutine({ rootDir, draftPath, inputPath, reviewPath });
    const published = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));

    expect(result.relativePath).toBe("data/routines/source-unknown-goal.json");
    expect(published.goals).toEqual([]);
  });

  it("rejects promotion when the recomputed authorized input hash differs", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "bad-hash", inputSha256 });
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });
    await writeFile(inputPath, "00:10 Changed evidence after Qwen review.");

    await expect(promoteRoutine({ rootDir, draftPath, inputPath, reviewPath })).rejects.toThrow(
      "INPUT_HASH_MISMATCH: draft and review must match the supplied authorized input"
    );
  });

  it("rejects missing, escaped, unreviewed, and unexpected promotion inputs", async () => {
    const { rootDir, inputPath } = await workspace();
    await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
    await mkdir(join(rootDir, "data", "reviews"), { recursive: true });
    const outsidePath = join(rootDir, "outside.json");
    await writeFile(outsidePath, "{}");
    const dummyReviewPath = join(rootDir, "data", "reviews", "dummy.json");
    await writeFile(dummyReviewPath, "{}");

    await expect(promoteRoutine({ rootDir })).rejects.toThrow(
      "PROMOTION_USAGE: draftPath, inputPath, and reviewPath are required"
    );
    await expect(promoteRoutine({
      rootDir,
      draftPath: outsidePath,
      inputPath,
      reviewPath: dummyReviewPath
    })).rejects.toThrow(
      "DRAFT_PATH_INVALID: path must stay under data/drafts/"
    );

    const unreviewed = routineFixture({ id: "unreviewed" });
    const unreviewedPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--unreviewed.json`);
    await writeFile(unreviewedPath, JSON.stringify(unreviewed));
    await expect(promoteRoutine({
      rootDir,
      draftPath: unreviewedPath,
      inputPath,
      reviewPath: outsidePath
    })).rejects.toThrow(
      "REVIEW_PATH_INVALID: path must stay under data/reviews/"
    );
    await expect(promoteRoutine({
      rootDir,
      draftPath: unreviewedPath,
      inputPath,
      reviewPath: dummyReviewPath
    })).rejects.toThrow(
      "PROMOTION_BLOCKED: draft status must be reviewed"
    );

    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const reviewed = routineFixture({ status: "reviewed", id: "wrong-name", inputSha256 });
    const wrongPath = join(rootDir, "data", "drafts", "unexpected.json");
    await writeFile(wrongPath, JSON.stringify(reviewed));
    await expect(promoteRoutine({
      rootDir,
      draftPath: wrongPath,
      inputPath,
      reviewPath: dummyReviewPath
    })).rejects.toThrow(
      `DRAFT_PATH_INVALID: expected data/drafts/${VIDEO_ID}--wrong-name.json`
    );
  });

  it("requires timestamped manual observations and refuses published collisions", async () => {
    const { rootDir, inputPath } = await workspace();
    await writeFile(inputPath, "Authorized observation without a timestamp.");
    const inputText = await readFile(inputPath);
    const inputSha256 = createHash("sha256").update(inputText).digest("hex");
    const candidate = routineFixture({ id: "manual-review", inputSha256 });
    candidate.provenance.inputType = "manual_observation";
    const { draftPath, reviewPath } = await acceptCandidate({
      rootDir,
      inputPath,
      candidate
    });

    await expect(promoteRoutine({ rootDir, draftPath, inputPath, reviewPath })).rejects.toThrow(
      "PROMOTION_BLOCKED: manual_observation requires timestamped reviewer notes"
    );

    const collision = await workspace();
    const collisionSha = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const collisionCandidate = routineFixture({ id: "collision-review", inputSha256: collisionSha });
    const accepted = await acceptCandidate({
      rootDir: collision.rootDir,
      inputPath: collision.inputPath,
      candidate: collisionCandidate
    });
    await writeFile(join(collision.rootDir, "data", "routines", "collision-review.json"), "{}");
    await expect(promoteRoutine({
      rootDir: collision.rootDir,
      inputPath: collision.inputPath,
      ...accepted
    })).rejects.toThrow(
      "PUBLISHED_EXISTS: data/routines/collision-review.json"
    );
  });

  it("detects duplicate routine and unapproved source identities", async () => {
    const { rootDir } = await workspace();
    const one = routineFixture({ status: "published", id: "duplicate-id" });
    const two = routineFixture({ status: "published", id: "duplicate-id" });
    await writeFile(join(rootDir, "data", "routines", "one.json"), JSON.stringify(one));
    await writeFile(join(rootDir, "data", "routines", "two.json"), JSON.stringify(two));

    await expect(validateRepository({ rootDir })).rejects.toThrow("DUPLICATE_ROUTINE_ID: duplicate-id");
  });

  it("rejects duplicate video IDs without a registry exception", async () => {
    const { rootDir } = await workspace();
    const one = routineFixture({ status: "published", id: "first-routine" });
    const two = routineFixture({ status: "published", id: "second-routine" });
    await writeFile(join(rootDir, "data", "routines", "first-routine.json"), JSON.stringify(one));
    await writeFile(join(rootDir, "data", "routines", "second-routine.json"), JSON.stringify(two));

    await expect(validateRepository({ rootDir })).rejects.toThrow(`DUPLICATE_VIDEO_ID: ${VIDEO_ID}`);
  });

  it("rejects unapproved sources, unknown vocabulary, bad filenames, and malformed JSON", async () => {
    const unapproved = await workspace();
    const published = routineFixture({ status: "published", id: "unapproved" });
    await writeFile(
      join(unapproved.rootDir, "content", "sources.json"),
      JSON.stringify({ registryVersion: 1, sources: [] })
    );
    await writeFile(
      join(unapproved.rootDir, "data", "routines", "unapproved.json"),
      JSON.stringify(published)
    );
    await expect(validateRepository({ rootDir: unapproved.rootDir })).rejects.toThrow(
      `SOURCE_NOT_APPROVED: ${VIDEO_ID}`
    );

    const unknown = await workspace();
    const unknownTag = routineFixture({ status: "published", id: "unknown-tag", equipment: ["cable-machine"] });
    await writeFile(
      join(unknown.rootDir, "data", "routines", "unknown-tag.json"),
      JSON.stringify(unknownTag)
    );
    await expect(validateRepository({ rootDir: unknown.rootDir })).rejects.toThrow(
      "VOCABULARY_UNKNOWN: equipment.cable-machine"
    );

    const mismatch = await workspace();
    const mismatchRoutine = routineFixture({ status: "published", id: "right-name" });
    await writeFile(
      join(mismatch.rootDir, "data", "routines", "wrong-name.json"),
      JSON.stringify(mismatchRoutine)
    );
    await expect(validateRepository({ rootDir: mismatch.rootDir })).rejects.toThrow(
      "ROUTINE_FILENAME_MISMATCH: data/routines/wrong-name.json must be right-name.json"
    );

    const malformed = await workspace();
    await writeFile(join(malformed.rootDir, "data", "routines", "broken.json"), "{not-json}");
    await expect(validateRepository({ rootDir: malformed.rootDir })).rejects.toThrow(
      /ROUTINE_INVALID: data\/routines\/broken.json: ROUTINE_JSON_INVALID:/
    );
  });

  it("accepts the controlled vocabulary needed for an observed back hypertrophy routine", async () => {
    const { rootDir } = await workspace();
    const projectVocabulary = await readFile(resolve("content/vocabularies.json"), "utf8");
    await writeFile(join(rootDir, "content", "vocabularies.json"), projectVocabulary);
    const routine = routineFixture({
      status: "published",
      id: "machine-back-day",
      workoutType: "mixed",
      goals: ["hypertrophy"],
      equipment: ["back-extension-bench", "cable-machine", "plate-loaded-machine", "pull-up-bar"]
    });
    await writeFile(
      join(rootDir, "data", "routines", "machine-back-day.json"),
      JSON.stringify(routine)
    );

    await expect(validateRepository({ rootDir })).resolves.toMatchObject({
      report: { routineCount: 1 }
    });
  });

  it("fails launch policy validation until a confirmed target is satisfied", async () => {
    const { rootDir } = await workspace();

    await expect(validateRepository({ rootDir, requirePolicy: true })).rejects.toThrow(
      "CATALOG_POLICY_UNCONFIRMED: launch target is not confirmed"
    );
    await writeFile(
      join(rootDir, "content", "catalog-policy.json"),
      JSON.stringify({ policyVersion: 1, status: "confirmed", targetPublishedRoutines: 1 })
    );
    await expect(validateRepository({ rootDir, requirePolicy: true })).rejects.toThrow(
      "CATALOG_POLICY_SHORTFALL: expected 1, found 0"
    );
  });

  it("validates registry and vocabulary shape and treats a missing routine directory as empty", async () => {
    const missingDirectory = await workspace();
    await rm(join(missingDirectory.rootDir, "data", "routines"), { recursive: true });
    await expect(validateRepository({ rootDir: missingDirectory.rootDir })).resolves.toMatchObject({
      report: { routineCount: 0 }
    });

    const badRegistry = await workspace();
    await writeFile(
      join(badRegistry.rootDir, "content", "sources.json"),
      JSON.stringify({ registryVersion: 0, sources: [] })
    );
    const registryRoutine = routineFixture({ status: "published", id: "registry-shape" });
    await writeFile(
      join(badRegistry.rootDir, "data", "routines", "registry-shape.json"),
      JSON.stringify(registryRoutine)
    );
    await expect(validateRepository({ rootDir: badRegistry.rootDir })).rejects.toThrow(
      "SOURCE_REGISTRY_INVALID: expected registryVersion 1 and sources array"
    );

    const badVocabulary = await workspace();
    await writeFile(
      join(badVocabulary.rootDir, "content", "vocabularies.json"),
      JSON.stringify({ vocabularyVersion: 0 })
    );
    const vocabularyRoutine = routineFixture({ status: "published", id: "vocabulary-shape" });
    await writeFile(
      join(badVocabulary.rootDir, "data", "routines", "vocabulary-shape.json"),
      JSON.stringify(vocabularyRoutine)
    );
    await expect(validateRepository({ rootDir: badVocabulary.rootDir })).rejects.toThrow(
      "VOCABULARY_INVALID: expected vocabularyVersion 1"
    );
  });

  it("builds a stable catalog envelope with byte-identical repeated output", async () => {
    const { rootDir } = await workspace();
    const alpha = routineFixture({ status: "published", id: "alpha", title: "Alpha routine" });
    const zulu = routineFixture({ status: "published", id: "zulu", title: "Zulu routine" });
    const registry = sourceRegistry({ allowMultipleRoutines: true });
    await writeFile(join(rootDir, "content", "sources.json"), JSON.stringify(registry));
    await writeFile(join(rootDir, "data", "routines", "zulu.json"), JSON.stringify(zulu));
    await writeFile(join(rootDir, "data", "routines", "alpha.json"), JSON.stringify(alpha));

    const first = await buildCatalog({ rootDir });
    const firstBytes = await readFile(join(rootDir, first.relativePath));
    const second = await buildCatalog({ rootDir });
    const secondBytes = await readFile(join(rootDir, second.relativePath));
    const catalog = JSON.parse(secondBytes);

    expect(catalog).toMatchObject({ catalogVersion: 4, schemaVersion: 3, count: 2 });
    expect(catalog.routines.map(({ id }) => id)).toEqual(["alpha", "zulu"]);
    expect(createHash("sha256").update(firstBytes).digest("hex")).toBe(
      createHash("sha256").update(secondBytes).digest("hex")
    );
  });

  it("joins one approved exercise still and copies byte-identical generated media", async () => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry();
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    await writeExerciseMediaAsset(rootDir, entry);

    const first = await buildCatalog({ rootDir });
    const firstCatalogBytes = await readFile(join(rootDir, first.relativePath));
    const generatedPath = join(
      rootDir,
      "public",
      "media",
      "exercises",
      "media-routine",
      "1-1.png"
    );
    const firstGeneratedBytes = await readFile(generatedPath);
    const second = await buildCatalog({ rootDir });
    const secondCatalogBytes = await readFile(join(rootDir, second.relativePath));
    const secondGeneratedBytes = await readFile(generatedPath);
    const catalog = JSON.parse(secondCatalogBytes);

    expect(catalog.routines[0].blocks[0].exercises[0].demonstrationImage).toEqual({
      src: "/media/exercises/media-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    });
    expect(JSON.stringify(catalog)).not.toContain(entry.sha256);
    expect(JSON.stringify(catalog)).not.toContain(entry.evidenceRef);
    expect(firstGeneratedBytes).toEqual(EXERCISE_IMAGE_BYTES);
    expect(secondGeneratedBytes).toEqual(EXERCISE_IMAGE_BYTES);
    expect(firstCatalogBytes).toEqual(secondCatalogBytes);
  });

  it("binds an exercise still by order without requiring routine evidence timestamps", async () => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    routine.blocks[0].exercises[0].evidence = null;
    const entry = exerciseMediaEntry();
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    await writeExerciseMediaAsset(rootDir, entry);

    await buildCatalog({ rootDir });
    const catalog = JSON.parse(
      await readFile(join(rootDir, "public", "data", "catalog.json"), "utf8")
    );

    expect(catalog.routines[0].blocks[0].exercises[0].demonstrationImage).toEqual({
      src: "/media/exercises/media-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    });
  });

  it("rejects legacy timestamp metadata in an order-bound registry entry", async () => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry({ capturedAtSeconds: 20 });
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    await writeExerciseMediaAsset(rootDir, entry);

    await expect(buildCatalog({ rootDir })).rejects.toThrow(
      "EXERCISE_MEDIA_ENTRY_INVALID: media[0]"
    );
  });

  it.each([
    {
      name: "unknown routine",
      entry: { routineId: "unknown-routine" },
      error: "EXERCISE_MEDIA_ROUTINE_NOT_FOUND: unknown-routine"
    },
    {
      name: "wrong source video",
      entry: { videoId: "z9Y8x7W6v5U" },
      error: "EXERCISE_MEDIA_SOURCE_MISMATCH: media-routine"
    },
    {
      name: "unknown block",
      entry: { blockOrder: 2 },
      error: "EXERCISE_MEDIA_BLOCK_NOT_FOUND: media-routine/2"
    },
    {
      name: "unknown exercise",
      entry: { exerciseOrder: 2 },
      error: "EXERCISE_MEDIA_EXERCISE_NOT_FOUND: media-routine/1/2"
    }
  ])("rejects an approved entry with $name", async ({ entry: entryOverrides, error }) => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry(entryOverrides);
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    if (entry.routineId === "media-routine") await writeExerciseMediaAsset(rootDir, entry);

    await expect(buildCatalog({ rootDir })).rejects.toThrow(error);
  });

  it("rejects duplicate approved entries for one exercise", async () => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry();
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry, structuredClone(entry)]);
    await writeExerciseMediaAsset(rootDir, entry);

    await expect(buildCatalog({ rootDir })).rejects.toThrow(
      "EXERCISE_MEDIA_DUPLICATE: media-routine/1/1"
    );
  });

  it.each([
    {
      name: "traversal path",
      entry: { assetPath: "content/exercise-media-assets/media-routine/../escape.png" },
      writeAsset: false,
      error: "EXERCISE_MEDIA_PATH_INVALID: media-routine/1/1"
    },
    {
      name: "another routine directory",
      entry: { assetPath: "content/exercise-media-assets/other-routine/frame.png" },
      error: "EXERCISE_MEDIA_PATH_INVALID: media-routine/1/1"
    },
    {
      name: "SVG file",
      entry: { assetPath: "content/exercise-media-assets/media-routine/frame.svg" },
      error: "EXERCISE_MEDIA_TYPE_INVALID: media-routine/1/1"
    },
    {
      name: "missing file",
      entry: {},
      writeAsset: false,
      error: "EXERCISE_MEDIA_ASSET_READ_FAILED: media-routine/1/1"
    },
    {
      name: "malformed hash",
      entry: { sha256: "not-a-hash" },
      error: "EXERCISE_MEDIA_ENTRY_INVALID: media[0]"
    },
    {
      name: "hash mismatch",
      entry: { sha256: "f".repeat(64) },
      error: "EXERCISE_MEDIA_HASH_MISMATCH: media-routine/1/1"
    }
  ])("rejects $name", async ({ entry: entryOverrides, writeAsset = true, error }) => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry(entryOverrides);
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    if (writeAsset) await writeExerciseMediaAsset(rootDir, entry);

    await expect(buildCatalog({ rootDir })).rejects.toThrow(error);
  });

  it("removes stale generated exercise media without touching other public files", async () => {
    const { rootDir } = await workspace();
    const routine = routineFixture({ status: "published", id: "media-routine" });
    const entry = exerciseMediaEntry();
    await writeFile(
      join(rootDir, "data", "routines", "media-routine.json"),
      JSON.stringify(routine)
    );
    await writeExerciseMediaRegistry(rootDir, [entry]);
    await writeExerciseMediaAsset(rootDir, entry);
    await buildCatalog({ rootDir });
    await writeFile(join(rootDir, "public", "keep.txt"), "keep me");
    await writeExerciseMediaRegistry(rootDir, []);

    await buildCatalog({ rootDir });

    await expect(readFile(join(rootDir, "public", "keep.txt"), "utf8")).resolves.toBe("keep me");
    await expect(
      readFile(join(rootDir, "public", "media", "exercises", "media-routine", "1-1.png"))
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("exposes a deterministic catalog CLI with machine-readable output", async () => {
    const { rootDir } = await workspace();
    const command = spawnSync(process.execPath, [resolve("scripts/build-catalog.mjs")], {
      cwd: rootDir,
      encoding: "utf8"
    });

    expect({ status: command.status, stderr: command.stderr }).toEqual({ status: 0, stderr: "" });
    expect(JSON.parse(command.stdout)).toMatchObject({
      relativePath: "public/data/catalog.json",
      report: { routineCount: 0, policyStatus: "unconfirmed" }
    });
  });
});
