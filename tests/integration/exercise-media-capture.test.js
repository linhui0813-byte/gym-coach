import { preparePrepublishPreview } from "../../scripts/lib/prepublish-preview.mjs";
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

async function reviewedCaptureWorkspace({ exercises = 2 } = {}) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-reviewed-media-capture-"));
  const inputBytes = Buffer.from("authorized-reviewed-input");
  const routine = routineFixture({
    status: "reviewed",
    id: "reviewed-capture-routine",
    title: "Reviewed capture routine",
    inputSha256: createHash("sha256").update(inputBytes).digest("hex")
  });
  const base = routine.blocks[0].exercises[0];
  routine.blocks[0].exercises = Array.from({ length: exercises }, (_, index) => ({
    ...structuredClone(base),
    order: index + 1,
    name: `Reviewed exercise ${index + 1}`,
    evidence: {
      ...base.evidence,
      startSeconds: 10 + (index * 40),
      endSeconds: 30 + (index * 40)
    }
  }));
  const inputPath = join(rootDir, "private-inputs", "reviewed-input.txt");
  const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--${routine.id}.json`);
  const reviewPath = join(rootDir, "data", "reviews", `${VIDEO_ID}--${routine.id}.json`);
  await mkdir(join(rootDir, "private-inputs"), { recursive: true });
  await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
  await mkdir(join(rootDir, "data", "reviews"), { recursive: true });
  await writeFile(inputPath, inputBytes);
  const draftBytes = Buffer.from(`${JSON.stringify(routine, null, 2)}\n`);
  await writeFile(draftPath, draftBytes);
  await writeFile(reviewPath, JSON.stringify({
    reviewSchemaVersion: 2,
    verdict: "approve",
    routineId: routine.id,
    videoId: VIDEO_ID,
    inputPath: "private-inputs/reviewed-input.txt",
    inputSha256: createHash("sha256").update(inputBytes).digest("hex"),
    draftPath: `data/drafts/${VIDEO_ID}--${routine.id}.json`,
    reviewedDraftSha256: createHash("sha256").update(draftBytes).digest("hex")
  }));
  return { rootDir, inputPath, draftPath, reviewPath, routine };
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

    mixed.blocks[0].exercises[0].evidence = null;
    expect(() => deriveCaptureTargets(mixed)).toThrow("EXERCISE_MEDIA_CAPTURE_NO_TARGETS");
  });

  it("captures a reviewed point in its containing second without inventing an evidence end", async () => {
    const { rootDir, inputPath, draftPath, reviewPath, routine } = await reviewedCaptureWorkspace({ exercises: 1 });
    routine.blocks[0].exercises[0].evidence.endSeconds = null;
    const draftBytes = `${JSON.stringify(routine, null, 2)}\n`;
    await writeFile(draftPath, draftBytes);
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    review.reviewedDraftSha256 = createHash("sha256").update(draftBytes).digest("hex");
    await writeFile(reviewPath, JSON.stringify(review));
    const options = { rootDir, inputPath, draftPath, reviewPath, permissionConfirmed: true,
      authorizationRef: "point-capture:fixture", captureFrame: async (target) => ({
        ...successfulFrame(target), reportedSeconds: target.requestedSeconds + 0.4
      }) };

    expect(deriveCaptureTargets(routine)).toEqual([
      expect.objectContaining({ requestedSeconds: 10, evidenceStartSeconds: 10, evidenceEndSeconds: null })
    ]);
    expect(() => deriveCaptureTargets(routine, { "1-1": 11 }))
      .toThrow("EXERCISE_MEDIA_CAPTURE_OVERRIDE_OUTSIDE_EVIDENCE: 1-1");
    const result = await captureExerciseMediaCandidates(options);
    const manifest = JSON.parse(await readFile(join(rootDir, result.manifestRelativePath), "utf8"));
    expect(manifest.entries[0]).toMatchObject({ evidenceEndSeconds: null, requestedSeconds: 10, reportedSeconds: 10.4 });
    expect(await readFile(draftPath, "utf8")).toBe(draftBytes);
    await expect(captureExerciseMediaCandidates({ ...options, replaceTargets: ["1-1"],
      captureFrame: async (target) => ({ ...successfulFrame(target), reportedSeconds: 11 })
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_TIMESTAMP_OUTSIDE_EVIDENCE");
  });

  it("preserves native wide-source dimensions inside the letterboxed capture", async () => {
    const { rootDir } = await captureWorkspace({ exercises: 1 });
    const result = await captureExerciseMediaCandidates({ ...captureOptions(rootDir),
      captureFrame: async target => ({ ...successfulFrame(target), decodedVideoHeight: 1012 }) });
    const manifest = JSON.parse(await readFile(join(rootDir, result.manifestRelativePath), "utf8"));
    expect(manifest.entries[0]).toMatchObject({ width: 1920, height: 1080, decodedVideoWidth: 1920, decodedVideoHeight: 1012 });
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
      captureVersion: "exercise-media-capture-v5"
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

  it("captures from the exact reviewed triple and binds invocation count and hashes", async () => {
    const { rootDir, inputPath, draftPath, reviewPath } = await reviewedCaptureWorkspace();
    const options = {
      rootDir,
      inputPath,
      draftPath,
      reviewPath,
      permissionConfirmed: true,
      authorizationRef: "reviewed-capture:fixture",
      capturedAt: "2026-08-31T20:00:00.000Z",
      captureFrame: async (target) => successfulFrame(target)
    };

    const initial = await captureExerciseMediaCandidates(options);
    const manifestPath = join(rootDir, initial.manifestRelativePath);
    const firstManifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const preservedBytes = await readFile(join(rootDir, firstManifest.entries[1].candidatePath));

    expect(firstManifest).toMatchObject({
      captureManifestVersion: 2,
      invocationCount: 1,
      inputPath: "private-inputs/reviewed-input.txt",
      draftPath: `data/drafts/${VIDEO_ID}--reviewed-capture-routine.json`,
      reviewPath: `data/reviews/${VIDEO_ID}--reviewed-capture-routine.json`
    });
    for (const key of ["inputSha256", "draftSha256", "reviewSha256"]) {
      expect(firstManifest[key]).toMatch(/^[a-f0-9]{64}$/);
    }

    const recaptured = await captureExerciseMediaCandidates({
      ...options,
      capturedAt: "2026-08-31T20:05:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async (target) => successfulFrame(target, "replacement")
    });
    const secondManifest = JSON.parse(await readFile(join(rootDir, recaptured.manifestRelativePath), "utf8"));
    expect(secondManifest.invocationCount).toBe(2);
    expect(await readFile(join(rootDir, secondManifest.entries[1].candidatePath))).toEqual(preservedBytes);
    expect(secondManifest.entries[0].sha256).not.toBe(firstManifest.entries[0].sha256);
  });

  it("recaptures a named failed target from the same reviewed manifest without resetting the count", async () => {
    const fixture = await reviewedCaptureWorkspace({ exercises: 1 });
    const options = { ...fixture, permissionConfirmed: true, authorizationRef: "failed-capture:fixture" };
    await expect(captureExerciseMediaCandidates({ ...options,
      captureFrame: async () => { throw new Error("resolution unavailable"); }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_PARTIAL");
    const result = await captureExerciseMediaCandidates({ ...options, replaceTargets: ["1-1"],
      captureFrame: async (target) => successfulFrame(target)
    });
    const manifest = JSON.parse(await readFile(join(fixture.rootDir, result.manifestRelativePath), "utf8"));
    expect(manifest.invocationCount).toBe(2);
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1"]);
  });

  it.each([false, true])("consumes one explicitly authorized fourth attempt even when failure is %s", async (fails) => {
    const fixture = await reviewedCaptureWorkspace({ exercises: 1 });
    const options = { ...fixture, permissionConfirmed: true, authorizationRef: "additional-capture:fixture",
      captureFrame: async () => { throw new Error("old resolution failure"); } };
    for (let i = 0; i < 3; i++) await expect(captureExerciseMediaCandidates(options)).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_PARTIAL");
    const manifestPath = join(fixture.rootDir, "private-inputs/exercise-media-candidates", fixture.routine.id, "manifest.json");
    const before = await readFile(manifestPath);
    const authorization = { schemaVersion: 1, approvedBy: "Hui", videoId: VIDEO_ID, routineId: fixture.routine.id,
      previousManifestSha256: createHash("sha256").update(before).digest("hex"), previousInvocationCount: 3,
      authorizationRef: options.authorizationRef };
    await expect(captureExerciseMediaCandidates({ ...options, additionalCaptureAuthorization: { ...authorization, previousManifestSha256: "0".repeat(64) } }))
      .rejects.toThrow("EXERCISE_MEDIA_CAPTURE_ADDITIONAL_AUTHORIZATION_INVALID");
    expect(await readFile(manifestPath)).toEqual(before);
    const capture = captureExerciseMediaCandidates({ ...options, additionalCaptureAuthorization: authorization,
      captureFrame: async target => {
        const reserved = JSON.parse(await readFile(manifestPath));
        expect(reserved.invocationCount).toBe(4);
        expect(reserved.additionalCapture.status).toBe("started");
        if (fails) throw new Error("new capture failure");
        return successfulFrame(target);
      } });
    if (fails) await expect(capture).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_PARTIAL");
    else expect((await capture).captured).toBe(1);
    const after = JSON.parse(await readFile(manifestPath));
    expect(after.invocationCount).toBe(4);
    expect(after.additionalCapture.status).toBe(fails ? "failed" : "completed");
    const audit = JSON.parse(await readFile(join(fixture.rootDir, after.additionalCapture.auditPath)));
    expect(Buffer.from(audit.previousManifestText)).toEqual(before);
    expect(audit.authorization).toEqual(authorization);
    await expect(captureExerciseMediaCandidates({ ...options, additionalCaptureAuthorization: authorization }))
      .rejects.toThrow("EXERCISE_MEDIA_CAPTURE_ADDITIONAL_AUTHORIZATION_INVALID");
    expect(JSON.parse(await readFile(manifestPath)).invocationCount).toBe(4);
  });

  it("preserves the failed fourth attempt when Hui separately authorizes a fifth capture", async () => {
    const fixture = await reviewedCaptureWorkspace({ exercises: 1 });
    const options = { ...fixture, permissionConfirmed: true, authorizationRef: "additional-capture:fourth",
      captureFrame: async () => { throw new Error("screenshot timeout"); } };
    for (let i = 0; i < 3; i++) await expect(captureExerciseMediaCandidates(options)).rejects.toThrow("PARTIAL");
    const manifestPath = join(fixture.rootDir, "private-inputs/exercise-media-candidates", fixture.routine.id, "manifest.json");
    const authorize = async (count, authorizationRef) => ({ schemaVersion: 1, approvedBy: "Hui", videoId: VIDEO_ID, routineId: fixture.routine.id,
      previousManifestSha256: createHash("sha256").update(await readFile(manifestPath)).digest("hex"), previousInvocationCount: count, authorizationRef });
    const fourth = await authorize(3, options.authorizationRef);
    await expect(captureExerciseMediaCandidates({ ...options, additionalCaptureAuthorization: fourth })).rejects.toThrow("PARTIAL");
    const failedFourthBytes = await readFile(manifestPath);
    const fourthAuditPath = join(fixture.rootDir, JSON.parse(failedFourthBytes).additionalCapture.auditPath);
    const fourthAuditBytes = await readFile(fourthAuditPath);
    const authorizationRef = "additional-capture:fifth";
    const fifth = await authorize(4, authorizationRef);
    const result = await captureExerciseMediaCandidates({ ...options, authorizationRef, additionalCaptureAuthorization: fifth,
      captureFrame: async target => {
        expect(JSON.parse(await readFile(manifestPath))).toMatchObject({ invocationCount: 5, additionalCapture: { invocation: 5, status: "started" } });
        return successfulFrame(target);
      } });
    expect(result.captured).toBe(1);
    const completed = JSON.parse(await readFile(manifestPath));
    const fifthAudit = JSON.parse(await readFile(join(fixture.rootDir, completed.additionalCapture.auditPath)));
    expect(Buffer.from(fifthAudit.previousManifestText)).toEqual(failedFourthBytes);
    expect(await readFile(fourthAuditPath)).toEqual(fourthAuditBytes);
    expect((await preparePrepublishPreview({ ...fixture, projectRoot: process.cwd(), candidateManifestPath: manifestPath })).imageCount).toBe(1);
    await expect(captureExerciseMediaCandidates({ ...options, authorizationRef, additionalCaptureAuthorization: fifth })).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");
    await expect(captureExerciseMediaCandidates({ ...options, authorizationRef, additionalCaptureAuthorization: await authorize(5, authorizationRef) })).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");
    const originalCandidate = await readFile(join(fixture.rootDir, completed.entries[0].candidatePath));
    const correctiveRef = "additional-capture:cover-correction";
    const corrective = { ...await authorize(5, correctiveRef), reason: "player_cover_overlay" };
    const corrected = await captureExerciseMediaCandidates({ ...options, authorizationRef: correctiveRef,
      additionalCaptureAuthorization: corrective, replaceTargets: ["1-1"], captureFrame: async target => successfulFrame(target, "activated") });
    expect(corrected.captured).toBe(1);
    expect(await readFile(join(fixture.rootDir, "private-inputs/additional-captures", fixture.routine.id, "invocation-6-candidates/1-1.png"))).toEqual(originalCandidate);
    expect(JSON.parse(await readFile(manifestPath)).invocationCount).toBe(6);
    expect((await preparePrepublishPreview({ ...fixture, projectRoot: process.cwd(), candidateManifestPath: manifestPath })).imageCount).toBe(1);
    await expect(captureExerciseMediaCandidates({ ...options, authorizationRef: correctiveRef,
      additionalCaptureAuthorization: { ...await authorize(6, correctiveRef), reason: "player_cover_overlay" } })).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");

    const beforeReplacement = await readFile(manifestPath);
    const capturedManifest = JSON.parse(beforeReplacement);
    const suppliedPath = join(fixture.rootDir, "hui-supplied.png");
    const suppliedBytes = Buffer.alloc(24);
    PNG_SIGNATURE.copy(suppliedBytes);
    suppliedBytes.writeUInt32BE(13, 8);
    suppliedBytes.write("IHDR", 12);
    suppliedBytes.writeUInt32BE(663, 16);
    suppliedBytes.writeUInt32BE(569, 20);
    await writeFile(suppliedPath, suppliedBytes);
    const { replaceHuiSuppliedCandidates } = await import("../../scripts/lib/hui-media-replacement.mjs");
    const replacementOptions = { rootDir: fixture.rootDir, manifestPath,
      replacements: [{ target: "1-1", sourcePath: suppliedPath }], authorizationRef: "hui-supplied:after-six-captures" };
    const replaced = await replaceHuiSuppliedCandidates(replacementOptions);
    const suppliedManifestBytes = await readFile(manifestPath);
    const suppliedManifest = JSON.parse(suppliedManifestBytes);
    expect(suppliedManifest).toMatchObject({ captureManifestVersion: 3, invocationCount: 6,
      additionalCapture: capturedManifest.additionalCapture });
    expect(await readFile(join(fixture.rootDir, replaced.rollbackRelativePath, "manifest.json"))).toEqual(beforeReplacement);
    expect(await readFile(join(fixture.rootDir, suppliedManifest.entries[0].candidatePath))).toEqual(suppliedBytes);
    const preview = await preparePrepublishPreview({ ...fixture, projectRoot: process.cwd(), candidateManifestPath: manifestPath });
    expect(await readFile(join(fixture.rootDir, preview.siteRelativePath, "media/exercises", fixture.routine.id, "1-1.png"))).toEqual(suppliedBytes);
    expect(await readFile(fourthAuditPath)).toEqual(fourthAuditBytes);
    const { chmod } = await import("node:fs/promises");
    await chmod(fourthAuditPath, 0o600);
    await writeFile(fourthAuditPath, Buffer.concat([fourthAuditBytes, Buffer.from(" ")]));
    await expect(replaceHuiSuppliedCandidates(replacementOptions)).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");
    expect(await readFile(manifestPath)).toEqual(suppliedManifestBytes);
    await expect(preparePrepublishPreview({ ...fixture, projectRoot: process.cwd(), candidateManifestPath: manifestPath })).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");
  });

  it("rejects a fourth reviewed-draft capture before calling the frame boundary", async () => {
    const { rootDir, inputPath, draftPath, reviewPath } = await reviewedCaptureWorkspace({ exercises: 1 });
    const options = {
      rootDir,
      inputPath,
      draftPath,
      reviewPath,
      permissionConfirmed: true,
      authorizationRef: "reviewed-capture:cap",
      capturedAt: "2026-08-31T20:00:00.000Z",
      captureFrame: async (target) => successfulFrame(target)
    };
    await captureExerciseMediaCandidates(options);
    await captureExerciseMediaCandidates({ ...options, replaceTargets: ["1-1"] });
    await captureExerciseMediaCandidates({ ...options, replaceTargets: ["1-1"] });
    let calls = 0;

    await expect(captureExerciseMediaCandidates({
      ...options,
      replaceTargets: ["1-1"],
      captureFrame: async () => { calls += 1; }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_LIMIT_REACHED");
    expect(calls).toBe(0);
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

  it("stops at a later failure and preserves only the earlier successful candidates", async () => {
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
    expect(failure.message).toBe("EXERCISE_MEDIA_CAPTURE_PARTIAL: 1-2 (PLAYER_TIMEOUT); unattempted: 1-3");
    expect(failure.result).toMatchObject({ status: "partial", captured: 1, failed: 1, attempted: 2, skipped: 1, skippedTargets: ["1-3"] });
    const manifest = JSON.parse(await readFile(join(rootDir, failure.result.manifestRelativePath), "utf8"));
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1"]);
    expect(await readFile(join(rootDir, manifest.entries[0].candidatePath)))
      .toEqual(candidateBytes({ blockOrder: 1, exerciseOrder: 1 }));
    expect(manifest.captureAttempts.at(-1)).toMatchObject({
      capturedTargets: ["1-1"], failures: [{ target: "1-2", message: "PLAYER_TIMEOUT" }], skippedTargets: ["1-3"]
    });
    await expect(readFile(join(rootDir, "private-inputs", "exercise-media-candidates", "capture-routine", "1-2.png")))
      .rejects.toMatchObject({ code: "ENOENT" });
    await expect(readFile(join(rootDir, "private-inputs", "exercise-media-candidates", "capture-routine", "1-3.png")))
      .rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each([
    [() => { throw new Error("screenshot transport timeout"); }, "screenshot transport timeout"],
    [() => { throw new Error("EXERCISE_MEDIA_PLAYER_COVER_OVERLAY: 1-1"); }, "COVER_OVERLAY"],
    [(target) => ({ ...successfulFrame(target), reportedSeconds: 99 }), "TIMESTAMP_OUTSIDE_EVIDENCE"],
    [(target) => ({ ...successfulFrame(target), width: 1 }), "DIMENSIONS_INVALID"],
    [(target) => ({ ...successfulFrame(target), videoId: "z9Y8x7W6v5U" }), "VIDEO_MISMATCH"]
  ])("stops an unready first frame without attempting the rest of the batch %#", async (frameResult, message) => {
    const workspace = await reviewedCaptureWorkspace({ exercises: 3 });
    const calls = [];
    const options = captureOptions(workspace.rootDir, { ...workspace, captureFrame: async target => {
      calls.push(target.target);
      return frameResult(target);
    } });
    const error = await captureExerciseMediaCandidates(options).catch(error => error);
    expect(error).toBeInstanceOf(ExerciseMediaCapturePartialError);
    expect(error.message).toContain(message);
    expect(error.result).toMatchObject({ captured: 0, failed: 1, attempted: 1, skipped: 2, skippedTargets: ["1-2", "1-3"] });
    expect(calls).toEqual(["1-1"]);
    const manifest = JSON.parse(await readFile(join(workspace.rootDir, error.result.manifestRelativePath)));
    expect(manifest.invocationCount).toBe(1);
    expect(manifest.entries).toEqual([]);
    expect(manifest.captureAttempts).toEqual([{
      capturedAt: options.capturedAt, authorizationRef: options.authorizationRef, invocationCount: 1,
      requestedTargets: ["1-1", "1-2", "1-3"], capturedTargets: [],
      failures: error.result.failures, skippedTargets: ["1-2", "1-3"]
    }]);
    for (const id of ["1-1", "1-2", "1-3"]) {
      await expect(readFile(join(workspace.rootDir, "private-inputs", "exercise-media-candidates", workspace.routine.id, `${id}.png`)))
        .rejects.toMatchObject({ code: "ENOENT" });
    }
  });

  it("qualifies a healthy batch without an extra probe and preserves history through failed replacements", async () => {
    const workspace = await reviewedCaptureWorkspace({ exercises: 3 });
    const calls = [];
    const options = captureOptions(workspace.rootDir, { ...workspace, captureFrame: async target => {
      calls.push(target.target);
      return successfulFrame(target);
    } });
    const result = await captureExerciseMediaCandidates(options);
    expect(result).toMatchObject({ status: "completed", captured: 3, attempted: 3, failed: 0, skipped: 0, skippedTargets: [] });
    expect(calls).toEqual(["1-1", "1-2", "1-3"]);
    const manifestPath = join(workspace.rootDir, result.manifestRelativePath);
    const before = JSON.parse(await readFile(manifestPath));
    expect(before.captureAttempts[0]).toMatchObject({ invocationCount: 1, capturedTargets: calls, failures: [], skippedTargets: [] });
    const bytes = await Promise.all(before.entries.map(entry => readFile(join(workspace.rootDir, entry.candidatePath))));
    const failedOptions = { ...options, replaceTargets: ["1-1", "1-2"], captureFrame: async () => { throw new Error("transport disconnected"); } };
    await expect(captureExerciseMediaCandidates(failedOptions)).rejects.toThrow("transport disconnected");
    const after = JSON.parse(await readFile(manifestPath));
    expect(after.invocationCount).toBe(2);
    expect(after.entries).toEqual(before.entries);
    expect(after.captureAttempts).toHaveLength(2);
    expect(after.captureAttempts[0]).toEqual(before.captureAttempts[0]);
    expect(after.captureAttempts[1]).toMatchObject({ invocationCount: 2, requestedTargets: ["1-1", "1-2"], capturedTargets: [], skippedTargets: ["1-2"] });
    expect(await Promise.all(after.entries.map(entry => readFile(join(workspace.rootDir, entry.candidatePath))))).toEqual(bytes);
    await expect(captureExerciseMediaCandidates(failedOptions)).rejects.toThrow("transport disconnected");
    const finalBytes = await readFile(manifestPath);
    expect(JSON.parse(finalBytes).invocationCount).toBe(3);
    expect(JSON.parse(finalBytes).captureAttempts).toHaveLength(3);
    await expect(captureExerciseMediaCandidates(failedOptions)).rejects.toThrow("LIMIT_REACHED");
    expect(await readFile(manifestPath)).toEqual(finalBytes);
  });

  it("validates a later frame even after the first frame qualified the batch", async () => {
    const { rootDir } = await captureWorkspace({ exercises: 3 });
    const error = await captureExerciseMediaCandidates(captureOptions(rootDir, {
      captureFrame: async target => ({ ...successfulFrame(target), lumaMean: target.target === "1-2" ? 0 : 92.5 })
    })).catch(error => error);
    expect(error.message).toContain("FRAME_BLANK: 1-2");
    expect(error.result).toMatchObject({ captured: 1, failed: 1, attempted: 2, skippedTargets: ["1-3"] });
    const manifest = JSON.parse(await readFile(join(rootDir, error.result.manifestRelativePath)));
    expect(manifest.entries.map(entry => entry.target)).toEqual(["1-1"]);
  });

  it("rejects malformed attempt history before opening the player or replacing images", async () => {
    const { rootDir } = await captureWorkspace();
    const result = await captureExerciseMediaCandidates(captureOptions(rootDir));
    const manifestPath = join(rootDir, result.manifestRelativePath);
    const manifest = JSON.parse(await readFile(manifestPath));
    manifest.captureAttempts = {};
    await writeFile(manifestPath, JSON.stringify(manifest));
    const before = await readFile(manifestPath);
    const candidatePath = join(rootDir, manifest.entries[0].candidatePath);
    const candidateBefore = await readFile(candidatePath);
    let calls = 0;
    await expect(captureExerciseMediaCandidates(captureOptions(rootDir, {
      replaceTargets: ["1-1"], captureFrame: async target => { calls += 1; return successfulFrame(target, "replacement"); }
    }))).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_MANIFEST_INVALID");
    expect(calls).toBe(0);
    expect(await readFile(manifestPath)).toEqual(before);
    expect(await readFile(candidatePath)).toEqual(candidateBefore);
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
