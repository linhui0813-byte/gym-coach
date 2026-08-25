import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rename, writeFile } from "node:fs/promises";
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
    approvalMode: "direct_hui",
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
      approvedBy: "Hui",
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

  it("records cto as the exact-byte approver under Hui's publication delegation", async () => {
    const { rootDir, candidates, request } = await approvalWorkspace({ exerciseCount: 1 });
    request.approvalMode = "delegated_cto";

    const result = await contentPipeline.approveExerciseMedia({ rootDir, request });
    const registry = JSON.parse(
      await readFile(join(rootDir, "content", "exercise-media.json"), "utf8")
    );

    expect(result).toEqual({
      routineId: "ordered-routine",
      approvedTargets: ["1-1"],
      approvedBy: "cto under Hui publication delegation",
      registryVersion: 2
    });
    expect(registry.media).toEqual([
      expect.objectContaining({
        routineId: "ordered-routine",
        blockOrder: 1,
        exerciseOrder: 1,
        approvedBy: "cto under Hui publication delegation",
        sha256: candidates[0].sha256
      })
    ]);
    expect(
      await readFile(
        join(rootDir, "content", "exercise-media-assets", "ordered-routine", "1-1.png")
      )
    ).toEqual(candidates[0].bytes);
  });

  it.each([
    [undefined, "missing"],
    ["Hui", "free-form name"],
    ["automatic", "unsupported mode"]
  ])("rejects %s approval authority without writing registry or assets (%s)", async (approvalMode) => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const beforeRegistry = await readFile(registryPath);
    if (approvalMode === undefined) delete request.approvalMode;
    else request.approvalMode = approvalMode;

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_APPROVAL_INVALID: request shape"
    );

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    await expect(
      readFile(join(rootDir, "content", "exercise-media-assets", "ordered-routine", "1-1.png"))
    ).rejects.toMatchObject({ code: "ENOENT" });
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

  it("rejects a malformed existing media entry before writing registry or assets", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    await writeFile(
      registryPath,
      JSON.stringify({ registryVersion: 2, media: [{ status: "approved" }] }, null, 2)
    );
    const beforeRegistry = await readFile(registryPath);

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_ENTRY_INVALID: media[0]"
    );

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    await expect(
      readFile(join(rootDir, "content", "exercise-media-assets", "ordered-routine", "1-1.png"))
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects an invalid path in a preserved media entry before writing", async () => {
    const { rootDir, request } = await approvalWorkspace();
    await contentPipeline.approveExerciseMedia({ rootDir, request });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const registry = JSON.parse(await readFile(registryPath, "utf8"));
    registry.media[1].assetPath = "content/exercise-media-assets/other-routine/1-2.jpg";
    await writeFile(registryPath, JSON.stringify(registry, null, 2));
    const beforeRegistry = await readFile(registryPath);
    request.images = request.images.filter(({ exerciseOrder }) => exerciseOrder === 1);
    request.replaceTargets = ["1-1"];

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_ENTRY_INVALID: media[1]"
    );

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
  });

  it("rejects duplicate existing targets before writing", async () => {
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
    const registry = JSON.parse(await readFile(registryPath, "utf8"));
    registry.media.push(structuredClone(registry.media[0]));
    await writeFile(registryPath, JSON.stringify(registry, null, 2));
    const beforeRegistry = await readFile(registryPath);
    const beforeAsset = await readFile(assetPath);
    request.replaceTargets = ["1-1"];

    await expect(contentPipeline.approveExerciseMedia({ rootDir, request })).rejects.toThrow(
      "EXERCISE_MEDIA_DUPLICATE: ordered-routine/1/1"
    );

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    expect(await readFile(assetPath)).toEqual(beforeAsset);
  });

  it("restores replaced media when the registry commit fails", async () => {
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
    const replacementBytes = Buffer.from("replacement image that must roll back");
    await writeFile(join(rootDir, ...request.images[0].sourcePath.split("/")), replacementBytes);
    request.images[0].sha256 = sha256(replacementBytes);
    request.replaceTargets = ["1-1"];

    const renameWithRegistryFailure = async (sourcePath, destinationPath) => {
      if (destinationPath === registryPath) throw new Error("simulated registry rename failure");
      await rename(sourcePath, destinationPath);
    };
    await expect(
      contentPipeline.approveExerciseMedia({
        rootDir,
        request,
        renameFile: renameWithRegistryFailure
      })
    ).rejects.toThrow("simulated registry rename failure");

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    expect(await readFile(assetPath)).toEqual(beforeAsset);
  });

  it("removes the previous asset when a replacement changes extension", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    await contentPipeline.approveExerciseMedia({ rootDir, request });
    const oldAssetPath = join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.png"
    );
    const replacementSource = join(
      rootDir,
      "private-inputs",
      "exercise-media-candidates",
      "ordered-routine",
      "1-1.jpg"
    );
    const replacementBytes = Buffer.from("replacement jpeg bytes");
    await writeFile(replacementSource, replacementBytes);
    request.images[0].sourcePath =
      "private-inputs/exercise-media-candidates/ordered-routine/1-1.jpg";
    request.images[0].sha256 = sha256(replacementBytes);
    request.replaceTargets = ["1-1"];

    await contentPipeline.approveExerciseMedia({ rootDir, request });

    await expect(readFile(oldAssetPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.jpg"
    ))).toEqual(replacementBytes);
    const registry = JSON.parse(
      await readFile(join(rootDir, "content", "exercise-media.json"), "utf8")
    );
    expect(registry.media[0].assetPath)
      .toBe("content/exercise-media-assets/ordered-routine/1-1.jpg");
  });

  it("restores the previous extension when a replacement commit fails", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    await contentPipeline.approveExerciseMedia({ rootDir, request });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const oldAssetPath = join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.png"
    );
    const beforeRegistry = await readFile(registryPath);
    const beforeAsset = await readFile(oldAssetPath);
    const replacementSource = join(
      rootDir,
      "private-inputs",
      "exercise-media-candidates",
      "ordered-routine",
      "1-1.jpg"
    );
    const replacementBytes = Buffer.from("replacement jpeg that must roll back");
    await writeFile(replacementSource, replacementBytes);
    request.images[0].sourcePath =
      "private-inputs/exercise-media-candidates/ordered-routine/1-1.jpg";
    request.images[0].sha256 = sha256(replacementBytes);
    request.replaceTargets = ["1-1"];

    const renameWithRegistryFailure = async (sourcePath, destinationPath) => {
      if (destinationPath === registryPath) throw new Error("simulated registry rename failure");
      await rename(sourcePath, destinationPath);
    };
    await expect(contentPipeline.approveExerciseMedia({
      rootDir,
      request,
      renameFile: renameWithRegistryFailure
    })).rejects.toThrow("simulated registry rename failure");

    expect(await readFile(registryPath)).toEqual(beforeRegistry);
    expect(await readFile(oldAssetPath)).toEqual(beforeAsset);
    await expect(readFile(join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-1.jpg"
    ))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("serializes concurrent approvals without losing registry entries", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 2 });
    const registryPath = join(rootDir, "content", "exercise-media.json");
    const firstRequest = {
      ...structuredClone(request),
      images: request.images.filter(({ exerciseOrder }) => exerciseOrder === 1)
    };
    const secondRequest = {
      ...structuredClone(request),
      images: request.images.filter(({ exerciseOrder }) => exerciseOrder === 2)
    };
    let releaseFirstCommit;
    const firstCommitReleased = new Promise((resolve) => {
      releaseFirstCommit = resolve;
    });
    let markFirstCommitReached;
    const firstCommitReached = new Promise((resolve) => {
      markFirstCommitReached = resolve;
    });
    const gatedRename = async (sourcePath, destinationPath) => {
      if (destinationPath === registryPath) {
        markFirstCommitReached();
        await firstCommitReleased;
      }
      await rename(sourcePath, destinationPath);
    };

    const firstApproval = contentPipeline.approveExerciseMedia({
      rootDir,
      request: firstRequest,
      renameFile: gatedRename
    });
    await firstCommitReached;
    const secondOutcome = await contentPipeline.approveExerciseMedia({
      rootDir,
      request: secondRequest
    }).then(
      () => ({ status: "fulfilled" }),
      (error) => ({ status: "rejected", error })
    );
    releaseFirstCommit();
    await firstApproval;

    expect(secondOutcome).toMatchObject({
      status: "rejected",
      error: expect.objectContaining({
        message: "EXERCISE_MEDIA_APPROVAL_BUSY: another exercise media approval is in progress"
      })
    });
    const registry = JSON.parse(await readFile(registryPath, "utf8"));
    expect(registry.media.map(({ exerciseOrder }) => exerciseOrder)).toEqual([1]);
    await expect(readFile(join(
      rootDir,
      "content",
      "exercise-media-assets",
      "ordered-routine",
      "1-2.jpg"
    ))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("can reuse an already-approved asset as the exact replacement source", async () => {
    const { rootDir, request } = await approvalWorkspace({ exerciseCount: 1 });
    await contentPipeline.approveExerciseMedia({ rootDir, request });
    const approvedSourcePath =
      "content/exercise-media-assets/ordered-routine/1-1.png";
    const approvedBytes = await readFile(join(rootDir, ...approvedSourcePath.split("/")));
    request.images[0].sourcePath = approvedSourcePath;
    request.images[0].sha256 = sha256(approvedBytes);
    request.replaceTargets = ["1-1"];

    await expect(
      contentPipeline.approveExerciseMedia({ rootDir, request })
    ).resolves.toMatchObject({ approvedTargets: ["1-1"] });

    expect(await readFile(join(rootDir, ...approvedSourcePath.split("/")))).toEqual(approvedBytes);
    const registry = JSON.parse(
      await readFile(join(rootDir, "content", "exercise-media.json"), "utf8")
    );
    expect(registry.media[0]).toMatchObject({
      routineId: "ordered-routine",
      blockOrder: 1,
      exerciseOrder: 1,
      sha256: sha256(approvedBytes)
    });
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
      approvedBy: "Hui",
      registryVersion: 2
    });
  });
});
