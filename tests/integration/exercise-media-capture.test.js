import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  captureExerciseMediaCandidates,
  deriveCaptureTargets,
  ExerciseMediaCapturePartialError
} from "../../scripts/lib/exercise-media-capture.mjs";
import { routineFixture, VIDEO_ID } from "../helpers/routine-fixtures.js";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function candidateBytes(target, suffix = "fixture") {
  return Buffer.concat([
    PNG_SIGNATURE,
    Buffer.from(`${target.blockOrder}-${target.exerciseOrder}-${suffix}`)
  ]);
}

function successfulFrame(target, suffix) {
  const pngBytes = candidateBytes(target, suffix);
  return {
    pngBytes,
    sha256: createHash("sha256").update(pngBytes).digest("hex"),
    videoId: target.videoId,
    reportedSeconds: target.requestedSeconds,
    width: target.expectedWidth,
    height: target.expectedHeight,
    decodedVideoWidth: target.expectedWidth,
    decodedVideoHeight: target.expectedHeight,
    lumaMean: 92.5,
    lumaStandardDeviation: 18.25,
    playerState: "paused"
  };
}

async function captureWorkspace({ exercises = 2 } = {}) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-media-capture-"));
  const routine = routineFixture({
    status: "published",
    id: "capture-routine",
    title: "Capture routine"
  });
  const base = routine.blocks[0].exercises[0];
  routine.blocks[0].exercises = Array.from({ length: exercises }, (_, index) => ({
    ...structuredClone(base),
    order: index + 1,
    name: `Exercise ${index + 1}`,
    evidence: {
      ...base.evidence,
      startSeconds: 10 + (index * 40),
      endSeconds: 30 + (index * 40)
    }
  }));
  await mkdir(join(rootDir, "data", "routines"), { recursive: true });
  await writeFile(
    join(rootDir, "data", "routines", "capture-routine.json"),
    JSON.stringify(routine)
  );
  return { rootDir, routine };
}

function captureOptions(rootDir, overrides = {}) {
  return {
    rootDir,
    routineId: "capture-routine",
    permissionConfirmed: true,
    authorizationRef: "chat-media-capture:fixture",
    capturedAt: "2026-08-23T13:30:00.000Z",
    captureFrame: async (target) => successfulFrame(target),
    ...overrides
  };
}

describe("automatic exercise-media candidate capture", () => {
  it("derives the six pilot targets two seconds after each evidence start", async () => {
    const routine = JSON.parse(
      await readFile("data/routines/my-biggest-battle-big-back-day.json", "utf8")
    );

    expect(deriveCaptureTargets(routine)).toEqual([
      expect.objectContaining({ target: "1-1", requestedSeconds: 4, timestampSource: "derived" }),
      expect.objectContaining({ target: "1-2", requestedSeconds: 505, timestampSource: "derived" }),
      expect.objectContaining({ target: "1-3", requestedSeconds: 771, timestampSource: "derived" }),
      expect.objectContaining({ target: "1-4", requestedSeconds: 1225, timestampSource: "derived" }),
      expect.objectContaining({ target: "1-5", requestedSeconds: 1316, timestampSource: "derived" }),
      expect.objectContaining({ target: "1-6", requestedSeconds: 1652, timestampSource: "derived" })
    ]);
  });

  it("accepts inclusive evidence-boundary overrides", () => {
    const routine = routineFixture({ status: "published", id: "boundary-routine" });
    const base = routine.blocks[0].exercises[0];
    routine.blocks[0].exercises.push({
      ...structuredClone(base),
      order: 2,
      name: "Boundary two",
      evidence: { ...base.evidence, startSeconds: 50, endSeconds: 60 }
    });

    expect(deriveCaptureTargets(routine, { "1-1": 10, "1-2": 60 })).toEqual([
      expect.objectContaining({ target: "1-1", requestedSeconds: 10, timestampSource: "overridden" }),
      expect.objectContaining({ target: "1-2", requestedSeconds: 60, timestampSource: "overridden" })
    ]);
  });

  it.each([
    [{ "2-1": 10 }, "EXERCISE_MEDIA_CAPTURE_OVERRIDE_UNKNOWN: 2-1"],
    [{ "1-1": 10.5 }, "EXERCISE_MEDIA_CAPTURE_OVERRIDE_INVALID: 1-1"],
    [{ "1-1": 41 }, "EXERCISE_MEDIA_CAPTURE_OVERRIDE_OUTSIDE_EVIDENCE: 1-1"]
  ])("rejects unsafe capture overrides %#", (overrides, message) => {
    expect(() => deriveCaptureTargets(routineFixture({ status: "published" }), overrides))
      .toThrow(message);
  });

  it.each([null, [], "1-1=10"])("rejects a non-object override collection %#", (overrides) => {
    expect(() => deriveCaptureTargets(routineFixture({ status: "published" }), overrides))
      .toThrow("EXERCISE_MEDIA_CAPTURE_OVERRIDES_INVALID");
  });

  it("skips incomplete evidence and rejects a routine with no capture targets", () => {
    const mixed = routineFixture({ status: "published" });
    const base = mixed.blocks[0].exercises[0];
    mixed.blocks[0].exercises.push({ ...structuredClone(base), order: 2, evidence: null });
    expect(deriveCaptureTargets(mixed).map(({ target }) => target)).toEqual(["1-1"]);

    mixed.blocks[0].exercises[0].evidence = { ...base.evidence, endSeconds: null };
    expect(() => deriveCaptureTargets(mixed)).toThrow("EXERCISE_MEDIA_CAPTURE_NO_TARGETS");
  });

  it("writes exact candidate bytes and a hash-bound manifest", async () => {
    const { rootDir } = await captureWorkspace();

    const result = await captureExerciseMediaCandidates(captureOptions(rootDir));
    const manifest = JSON.parse(await readFile(join(rootDir, result.manifestRelativePath), "utf8"));

    expect(result).toMatchObject({ status: "completed", captured: 2, failed: 0 });
    expect(manifest).toMatchObject({
      captureManifestVersion: 1,
      routineId: "capture-routine",
      videoId: VIDEO_ID,
      authorizationRef: "chat-media-capture:fixture",
      capturedAt: "2026-08-23T13:30:00.000Z",
      captureVersion: "exercise-media-capture-v3"
    });
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1", "1-2"]);
    for (const entry of manifest.entries) {
      const bytes = await readFile(join(rootDir, entry.candidatePath));
      expect(bytes).toEqual(candidateBytes({
        blockOrder: entry.blockOrder,
        exerciseOrder: entry.exerciseOrder
      }));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
      expect(entry).toMatchObject({
        width: 1920,
        height: 1080,
        decodedVideoWidth: 1920,
        decodedVideoHeight: 1080,
        lumaMean: 92.5,
        lumaStandardDeviation: 18.25,
        reportedSeconds: entry.requestedSeconds
      });
    }
  });

  it.each([
    [{ permissionConfirmed: false }, "EXERCISE_MEDIA_CAPTURE_PERMISSION_REQUIRED"],
    [{ authorizationRef: "" }, "EXERCISE_MEDIA_CAPTURE_AUTHORIZATION_INVALID"],
    [{ authorizationRef: "x".repeat(201) }, "EXERCISE_MEDIA_CAPTURE_AUTHORIZATION_INVALID"],
    [{ authorizationRef: "bad\nref" }, "EXERCISE_MEDIA_CAPTURE_AUTHORIZATION_INVALID"]
  ])("rejects missing or malformed capture authorization %#", async (overrides, message) => {
    const { rootDir } = await captureWorkspace();
    let captureCalls = 0;

    await expect(captureExerciseMediaCandidates(captureOptions(rootDir, {
      captureFrame: async () => { captureCalls += 1; },
      ...overrides
    }))).rejects.toThrow(message);
    await expect(readFile(join(
      rootDir,
      "private-inputs",
      "exercise-media-candidates",
      "capture-routine",
      "manifest.json"
    ))).rejects.toMatchObject({ code: "ENOENT" });
    expect(captureCalls).toBe(0);
  });

  it("preserves successful candidates and reports exact partial failures", async () => {
    const { rootDir } = await captureWorkspace({ exercises: 3 });

    let failure;
    try {
      await captureExerciseMediaCandidates(captureOptions(rootDir, {
        captureFrame: async (target) => {
          if (target.target === "1-2") throw new Error("PLAYER_TIMEOUT");
          return successfulFrame(target);
        }
      }));
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(ExerciseMediaCapturePartialError);
    expect(failure.message).toBe("EXERCISE_MEDIA_CAPTURE_PARTIAL: 1-2 (PLAYER_TIMEOUT)");
    expect(failure.result).toMatchObject({ status: "partial", captured: 2, failed: 1 });
    const manifest = JSON.parse(await readFile(join(rootDir, failure.result.manifestRelativePath), "utf8"));
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1", "1-3"]);
    await expect(readFile(join(rootDir, "private-inputs", "exercise-media-candidates", "capture-routine", "1-2.png")))
      .rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each([
    [
      (target) => ({ ...successfulFrame(target), videoId: "z9Y8x7W6v5U" }),
      "EXERCISE_MEDIA_CAPTURE_VIDEO_MISMATCH: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), reportedSeconds: 31 }),
      "EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), reportedSeconds: "12" }),
      "EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), reportedSeconds: Number.NaN }),
      "EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), reportedSeconds: 9 }),
      "EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), width: 640 }),
      "EXERCISE_MEDIA_CAPTURE_DIMENSIONS_INVALID: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), height: 719 }),
      "EXERCISE_MEDIA_CAPTURE_DIMENSIONS_INVALID: 1-1"
    ],
    [
      (target) => ({
        ...successfulFrame(target),
        decodedVideoWidth: 1280,
        decodedVideoHeight: 720
      }),
      "EXERCISE_MEDIA_CAPTURE_SOURCE_DIMENSIONS_INVALID: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), lumaStandardDeviation: 1 }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), lumaMean: "92.5" }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), lumaStandardDeviation: "18.25" }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), lumaMean: Number.NaN }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({
        ...successfulFrame(target),
        lumaStandardDeviation: Number.POSITIVE_INFINITY
      }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), lumaMean: 1 }),
      "EXERCISE_MEDIA_CAPTURE_FRAME_BLANK: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), pngBytes: Buffer.from("not-png") }),
      "EXERCISE_MEDIA_CAPTURE_PNG_INVALID: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), pngBytes: null }),
      "EXERCISE_MEDIA_CAPTURE_PNG_INVALID: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), sha256: "0".repeat(64) }),
      "EXERCISE_MEDIA_CAPTURE_HASH_MISMATCH: 1-1"
    ],
    [
      (target) => ({ ...successfulFrame(target), playerState: "playing" }),
      "EXERCISE_MEDIA_CAPTURE_PLAYER_STATE_INVALID: 1-1"
    ]
  ])("rejects invalid frame results without persisting them %#", async (frameResult, message) => {
    const { rootDir } = await captureWorkspace({ exercises: 1 });

    await expect(captureExerciseMediaCandidates(captureOptions(rootDir, {
      captureFrame: async (target) => frameResult(target)
    }))).rejects.toThrow(message);
    await expect(readFile(join(rootDir, "private-inputs", "exercise-media-candidates", "capture-routine", "1-1.png")))
      .rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects invalid routine targets before opening the capture boundary", async () => {
    const missing = await captureWorkspace({ exercises: 1 });
    let captureCalls = 0;
    const captureFrame = async () => { captureCalls += 1; };

    await expect(captureExerciseMediaCandidates(captureOptions(missing.rootDir, {
      routineId: "../escape",
      captureFrame
    }))).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID");
    await expect(captureExerciseMediaCandidates(captureOptions(missing.rootDir, {
      routineId: "missing-routine",
      captureFrame
    }))).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_ROUTINE_NOT_FOUND: missing-routine");

    const malformed = await captureWorkspace({ exercises: 1 });
    await writeFile(join(malformed.rootDir, "data", "routines", "capture-routine.json"), "not-json");
    await expect(captureExerciseMediaCandidates(captureOptions(malformed.rootDir, { captureFrame })))
      .rejects.toThrow("EXERCISE_MEDIA_CAPTURE_ROUTINE_INVALID");
    expect(captureCalls).toBe(0);
  });

  it.each([
    [{ captureFrame: null }, "EXERCISE_MEDIA_CAPTURE_BOUNDARY_REQUIRED"],
    [{ capturedAt: "not-a-date" }, "EXERCISE_MEDIA_CAPTURE_DATE_INVALID"],
    [{ capturedAt: null }, "EXERCISE_MEDIA_CAPTURE_DATE_INVALID"]
  ])("rejects an invalid capture invocation before filesystem writes %#", async (overrides, message) => {
    const { rootDir } = await captureWorkspace({ exercises: 1 });
    await expect(captureExerciseMediaCandidates(captureOptions(rootDir, overrides)))
      .rejects.toThrow(message);
    await expect(readFile(join(rootDir, "private-inputs"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each([
    [null, "EXERCISE_MEDIA_CAPTURE_REPLACE_INVALID"],
    [["2-1"], "EXERCISE_MEDIA_CAPTURE_REPLACE_INVALID: 2-1"],
    [["1-1", "1-1"], "EXERCISE_MEDIA_CAPTURE_REPLACE_DUPLICATE: 1-1"],
    [["1-1"], "EXERCISE_MEDIA_CAPTURE_REPLACE_NOT_FOUND: 1-1"]
  ])("rejects an unsafe replacement request %#", async (replaceTargets, message) => {
    const { rootDir } = await captureWorkspace({ exercises: 1 });
    await expect(captureExerciseMediaCandidates(captureOptions(rootDir, { replaceTargets })))
      .rejects.toThrow(message);
  });

  it("rejects malformed or mismatched existing manifests", async () => {
    const malformed = await captureWorkspace({ exercises: 1 });
    await captureExerciseMediaCandidates(captureOptions(malformed.rootDir));
    const malformedPath = join(
      malformed.rootDir,
      "private-inputs",
      "exercise-media-candidates",
      "capture-routine",
      "manifest.json"
    );
    await writeFile(malformedPath, "not-json");
    await expect(captureExerciseMediaCandidates(captureOptions(malformed.rootDir, {
      replaceTargets: ["1-1"]
    }))).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");

    const mismatched = await captureWorkspace({ exercises: 1 });
    await captureExerciseMediaCandidates(captureOptions(mismatched.rootDir));
    const mismatchedPath = join(
      mismatched.rootDir,
      "private-inputs",
      "exercise-media-candidates",
      "capture-routine",
      "manifest.json"
    );
    const manifest = JSON.parse(await readFile(mismatchedPath, "utf8"));
    manifest.videoId = "z9Y8x7W6v5U";
    await writeFile(mismatchedPath, JSON.stringify(manifest));
    await expect(captureExerciseMediaCandidates(captureOptions(mismatched.rootDir, {
      replaceTargets: ["1-1"]
    }))).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");
  });

  it("refuses an unqualified collision and replaces only named targets", async () => {
    const { rootDir } = await captureWorkspace();
    await captureExerciseMediaCandidates(captureOptions(rootDir));
    const candidateDirectory = join(rootDir, "private-inputs", "exercise-media-candidates", "capture-routine");
    await writeFile(join(candidateDirectory, "keep.txt"), "preserve me");
    const untouchedBytes = await readFile(join(candidateDirectory, "1-2.png"));
    const untouchedManifestEntry = JSON.parse(await readFile(
      join(candidateDirectory, "manifest.json"),
      "utf8"
    )).entries.find(({ target }) => target === "1-2");

    await expect(captureExerciseMediaCandidates(captureOptions(rootDir)))
      .rejects.toThrow("EXERCISE_MEDIA_CAPTURE_EXISTS: 1-1, 1-2");

    const capturedTargets = [];
    const result = await captureExerciseMediaCandidates(captureOptions(rootDir, {
      replaceTargets: ["1-1"],
      captureFrame: async (target) => {
        capturedTargets.push(target.target);
        return successfulFrame(target, "replacement");
      }
    }));
    const manifest = JSON.parse(await readFile(join(candidateDirectory, "manifest.json"), "utf8"));

    expect(result).toMatchObject({ status: "completed", captured: 1, failed: 0 });
    expect(capturedTargets).toEqual(["1-1"]);
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1", "1-2"]);
    expect(manifest.entries.find(({ target }) => target === "1-2"))
      .toEqual(untouchedManifestEntry);
    expect(await readFile(join(candidateDirectory, "keep.txt"), "utf8")).toBe("preserve me");
    expect(await readFile(join(candidateDirectory, "1-1.png"))).toEqual(
      candidateBytes({ blockOrder: 1, exerciseOrder: 1 }, "replacement")
    );
    expect(await readFile(join(candidateDirectory, "1-2.png"))).toEqual(untouchedBytes);
  });

  it("does not modify publication or reviewed-content paths", async () => {
    const { rootDir } = await captureWorkspace({ exercises: 1 });
    const sentinels = [
      ["content/exercise-media.json", "registry"],
      ["content/exercise-media-assets/capture-routine/existing.png", "approved"],
      ["public/data/catalog.json", "catalog"],
      ["data/routines/capture-routine.json", await readFile(join(rootDir, "data", "routines", "capture-routine.json"), "utf8")]
    ];
    for (const [relativePath, bytes] of sentinels) {
      const path = join(rootDir, ...relativePath.split("/"));
      await mkdir(join(path, ".."), { recursive: true });
      await writeFile(path, bytes);
    }
    const before = Object.fromEntries(sentinels.map(([path, bytes]) => [
      path,
      createHash("sha256").update(bytes).digest("hex")
    ]));

    await captureExerciseMediaCandidates(captureOptions(rootDir));

    for (const [relativePath] of sentinels) {
      const bytes = await readFile(join(rootDir, ...relativePath.split("/")));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(before[relativePath]);
    }
  });
});
