import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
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
  const inputPath = join(rootDir, "private-inputs", "fixture-notes.txt");
  await writeFile(inputPath, INPUT_TEXT);
  return { rootDir, inputPath };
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
    const reviewed = routineFixture({ status: "reviewed", id: "promoted-routine", inputSha256 });
    const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--promoted-routine.json`);
    await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
    await writeFile(draftPath, JSON.stringify(reviewed, null, 2));

    const result = await promoteRoutine({ rootDir, draftPath, inputPath });
    const published = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));

    expect(result.relativePath).toBe("data/routines/promoted-routine.json");
    expect(published.status).toBe("published");
    expect(published.provenance.inputSha256).toBe(inputSha256);
  });

  it("rejects promotion when the recomputed authorized input hash differs", async () => {
    const { rootDir, inputPath } = await workspace();
    const reviewed = routineFixture({ status: "reviewed", id: "bad-hash" });
    const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--bad-hash.json`);
    await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
    await writeFile(draftPath, JSON.stringify(reviewed, null, 2));

    await expect(promoteRoutine({ rootDir, draftPath, inputPath })).rejects.toThrow(
      "INPUT_HASH_MISMATCH: provenance.inputSha256 does not match the supplied authorized input"
    );
  });

  it("rejects missing, escaped, unreviewed, and unexpected promotion inputs", async () => {
    const { rootDir, inputPath } = await workspace();
    await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
    const outsidePath = join(rootDir, "outside.json");
    await writeFile(outsidePath, "{}");

    await expect(promoteRoutine({ rootDir })).rejects.toThrow(
      "PROMOTION_USAGE: draftPath and inputPath are required"
    );
    await expect(promoteRoutine({ rootDir, draftPath: outsidePath, inputPath })).rejects.toThrow(
      "DRAFT_PATH_INVALID: path must stay under data/drafts/"
    );

    const unreviewed = routineFixture({ id: "unreviewed" });
    const unreviewedPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--unreviewed.json`);
    await writeFile(unreviewedPath, JSON.stringify(unreviewed));
    await expect(promoteRoutine({ rootDir, draftPath: unreviewedPath, inputPath })).rejects.toThrow(
      "PROMOTION_BLOCKED: draft status must be reviewed"
    );

    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const reviewed = routineFixture({ status: "reviewed", id: "wrong-name", inputSha256 });
    const wrongPath = join(rootDir, "data", "drafts", "unexpected.json");
    await writeFile(wrongPath, JSON.stringify(reviewed));
    await expect(promoteRoutine({ rootDir, draftPath: wrongPath, inputPath })).rejects.toThrow(
      `DRAFT_PATH_INVALID: expected data/drafts/${VIDEO_ID}--wrong-name.json`
    );
  });

  it("requires timestamped manual observations and refuses published collisions", async () => {
    const { rootDir, inputPath } = await workspace();
    await writeFile(inputPath, "Authorized observation without a timestamp.");
    const inputText = await readFile(inputPath);
    const inputSha256 = createHash("sha256").update(inputText).digest("hex");
    const reviewed = routineFixture({ status: "reviewed", id: "manual-review", inputSha256 });
    reviewed.provenance.inputType = "manual_observation";
    const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--manual-review.json`);
    await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
    await writeFile(draftPath, JSON.stringify(reviewed));

    await expect(promoteRoutine({ rootDir, draftPath, inputPath })).rejects.toThrow(
      "PROMOTION_BLOCKED: manual_observation requires timestamped reviewer notes"
    );

    await writeFile(inputPath, INPUT_TEXT);
    reviewed.provenance.inputType = "authorized_notes";
    reviewed.provenance.inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    await writeFile(draftPath, JSON.stringify(reviewed));
    await writeFile(join(rootDir, "data", "routines", "manual-review.json"), "{}");
    await expect(promoteRoutine({ rootDir, draftPath, inputPath })).rejects.toThrow(
      "PUBLISHED_EXISTS: data/routines/manual-review.json"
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

    expect(catalog).toMatchObject({ catalogVersion: 1, schemaVersion: 2, count: 2 });
    expect(catalog.routines.map(({ id }) => id)).toEqual(["alpha", "zulu"]);
    expect(createHash("sha256").update(firstBytes).digest("hex")).toBe(
      createHash("sha256").update(secondBytes).digest("hex")
    );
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
