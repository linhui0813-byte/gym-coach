import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as contentPipeline from "../../scripts/lib/content-pipeline.mjs";
import { routineFixture } from "../helpers/routine-fixtures.js";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function approvalWorkspace({ exerciseCount = 2 } = {}) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-media-approval-"));
  const routine = routineFixture({
    status: "published",
    id: "ordered-routine"
  });
  const firstExercise = routine.blocks[0].exercises[0];
  routine.blocks[0].exercises = Array.from({ length: exerciseCount }, (_, index) => ({
    ...structuredClone(firstExercise),
    order: index + 1,
    name: index === 0 ? firstExercise.name : `Exercise ${index + 1}`
  }));

  await mkdir(join(rootDir, "content"), { recursive: true });
  await mkdir(join(rootDir, "data", "routines"), { recursive: true });
  await mkdir(
    join(rootDir, "private-inputs", "exercise-media-candidates", routine.id),
    { recursive: true }
  );
  await writeFile(
    join(rootDir, "content", "exercise-media.json"),
    JSON.stringify({ registryVersion: 2, media: [] }, null, 2)
  );
  await writeFile(
    join(rootDir, "data", "routines", `${routine.id}.json`),
    JSON.stringify(routine, null, 2)
  );

  const candidates = [];
  for (let order = 1; order <= exerciseCount; order += 1) {
    const extension = order === 2 ? "jpg" : "png";
    const sourcePath = `private-inputs/exercise-media-candidates/${routine.id}/1-${order}.${extension}`;
    const bytes = Buffer.from(`approved ordered image ${order}`);
    await writeFile(join(rootDir, ...sourcePath.split("/")), bytes);
    candidates.push({
      blockOrder: 1,
      exerciseOrder: order,
      sourcePath,
      sha256: sha256(bytes),
      bytes,
      extension
    });
  }

  const request = {
    routineId: routine.id,
    approvedAt: "2026-08-23",
    evidenceRef: "chat:ordered-exercise-images-approved:fixture",
    images: [...candidates].reverse().map(({ bytes: _bytes, extension: _extension, ...image }) => image),
    replaceTargets: []
  };
  return { rootDir, routine, candidates, request };
}

describe("exercise media approval", () => {
  it("promotes exact image bytes into explicit block and exercise order", async () => {
    const { rootDir, candidates, request } = await approvalWorkspace();

    const result = await contentPipeline.approveExerciseMedia({ rootDir, request });
    const registry = JSON.parse(
      await readFile(join(rootDir, "content", "exercise-media.json"), "utf8")
    );

    expect(result).toEqual({
      routineId: "ordered-routine",
      approvedTargets: ["1-1", "1-2"],
      registryVersion: 2
    });
    expect(registry.registryVersion).toBe(2);
    expect(registry.media.map(({ blockOrder, exerciseOrder }) => [blockOrder, exerciseOrder])).toEqual([
      [1, 1],
      [1, 2]
    ]);
    expect(JSON.stringify(registry)).not.toContain("capturedAtSeconds");
    for (const candidate of candidates) {
      const approvedPath = join(
        rootDir,
        "content",
        "exercise-media-assets",
        "ordered-routine",
        `1-${candidate.exerciseOrder}.${candidate.extension}`
      );
      expect(await readFile(approvedPath)).toEqual(candidate.bytes);
      expect(await readFile(join(rootDir, ...candidate.sourcePath.split("/")))).toEqual(candidate.bytes);
    }
  });

  it.each([
    {
      name: "missing hash",
      mutate(request) { delete request.images[0].sha256; },
      error: "EXERCISE_MEDIA_APPROVAL_IMAGE_INVALID: images[0]"
    },
    {
      name: "unknown ordered target",
      mutate(request) { request.images[0].exerciseOrder = 99; },
      error: "EXERCISE_MEDIA_APPROVAL_TARGET_NOT_FOUND: ordered-routine/1/99"
    },
    {
      name: "changed image bytes",
      mutate(request) { request.images[0].sha256 = "f".repeat(64); },
      error: "EXERCISE_MEDIA_APPROVAL_HASH_MISMATCH: ordered-routine/1/2"
    }
  ])("rejects $name without partial registry or asset writes", async ({ mutate, error }) => {
    const { rootDir, request } = await approvalWorkspace();
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const beforeRegistry = await readFile(registryPath);
    mutate(request);

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(error);

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    await expect(
      readFile(join(rootDir, "content", "exercise-media-assets", "ordered-routine", "1-1.png"))
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("refuses an approved-target collision unless that exact order is replaced", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    await contentPipeline.approveExerciseMedia({ rootDir, request });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const assetPath = join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.png"
    );
    const beforeRegistry = await readFile(registryPath);
    const beforeAsset = await readFile(assetPath);

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_APPROVAL_COLLISION: ordered-routine/1/1"
    );
    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    expect(await readFile(assetPath)).toEqual(beforeAsset);

    request.replaceTargets = ["1-1"];
    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).resolves.toMatchObject({
      approvedTargets: ["1-1"]
    });
  });

  it("refuses an unregistered asset collision without overwriting its bytes", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const assetPath = join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.png"
    );
    await mkdir(join(assetPath, ".."), { recursive: true });
    await writeFile(assetPath, "unregistered sentinel");
    const beforeRegistry = await readFile(registryPath);

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_APPROVAL_ASSET_COLLISION: ordered-routine/1/1"
    );

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    expect(await readFile(assetPath, "utf8")).toBe("unregistered sentinel");
  });

  it("exposes one request-file CLI and returns machine-readable approval output", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    const requestPath = join(rootDir, "private-inputs", "exercise-media-approval.json");
    await writeFile(requestPath, JSON.stringify(request, null, 2));

    const command = spawnSync(
      process.execPath,
      [resolve("scripts/approve-exercise-media.mjs"), "--request", "private-inputs/exercise-media-approval.json"],
      { cwd: rootDir, encoding: "utf8" }
    );

    expect({ status: command.status, stderr: command.stderr }).toEqual({ status: 0, stderr: "" });
    expect(JSON.parse(command.stdout)).toEqual({
      routineId: "ordered-routine",
      approvedTargets: ["1-1"],
      registryVersion: 2
    });
  });
});
