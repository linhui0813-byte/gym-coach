import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { acceptQwenReview } from "../../scripts/lib/content-pipeline.mjs";
import { replaceHuiSuppliedCandidates } from "../../scripts/lib/hui-media-replacement.mjs";
import { stableJsonStringify } from "../../scripts/lib/routine-data.mjs";

const CHECK_NAMES = [
  "sourceIdentity",
  "routineMetadata",
  "exerciseOrder",
  "exerciseIdentity",
  "prescriptions",
  "timestamps",
  "movementCues",
  "safety"
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function write(path, bytes) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}

function png(width, height, label) {
  const header = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "ascii");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return Buffer.concat([header, Buffer.from(label)]);
}

const originalInput = `# Manual observation: lfXhMCOfMqw

- Canonical URL: https://www.youtube.com/watch?v=lfXhMCOfMqw
- Video ID: lfXhMCOfMqw
- Observer: cto through Ego Browser

## Timestamped factual notes

- Approximately 00:58-03:45: Keone performs a standing single-leg curl on a plate-loaded machine. He leans forward against the support pad, keeps one leg planted, and curls the other leg by drawing the lower roller upward behind him.
- Approximately 03:55-04:50: Keone performs a seated leg extension.

## Observed workout structure and prescription limits

One ordered leg session shows these distinct movements:

1. Standing single-leg curl.
2. Seated leg extension.
3. Belt squat.
4. Seated machine hip adduction.
5. Single-leg 45-degree leg press.
6. Plate-loaded seated calf raise.

The source does not provide a stable routine-wide set count.
`;

function exercise(order, name, startSeconds, endSeconds, perSide = false) {
  return {
    aliases: [],
    evidence: { confidence: "high", startSeconds, endSeconds },
    name,
    notes: `${name} cue.`,
    order,
    prescription: {
      mode: "source_only",
      perSide,
      sets: null,
      unit: null,
      value: null
    },
    restAfterSeconds: null
  };
}

const originalRoutine = {
  schemaVersion: 3,
  id: "the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw",
  title: "The Smart Way To Train 4 Weeks Out From Olympia | Leg Day",
  summary: "A source-observed six-exercise leg session progressing through a single-leg curl, leg extension, belt squat, hip adduction, single-leg leg press, and seated calf raise.",
  workoutType: "lower-body",
  goals: [],
  difficulty: {
    level: "intermediate",
    basis: "reviewer_rubric",
    notes: "Six machine-based movements use several setups and include two unilateral exercises; the source does not state a difficulty level or stable training volume."
  },
  durationMinutes: null,
  equipment: ["plate-loaded-machine"],
  muscleGroups: ["hamstrings", "quadriceps", "glutes", "calves"],
  source: {
    platform: "youtube",
    videoId: "lfXhMCOfMqw",
    url: "https://www.youtube.com/watch?v=lfXhMCOfMqw",
    videoTitle: "The Smart Way To Train 4 Weeks Out From Olympia | Leg Day",
    channelName: "Keone prodigy",
    availability: "available",
    checkedAt: "2026-09-03"
  },
  contentAuthority: { mode: "source_evidenced" },
  provenance: {
    inputType: "manual_observation",
    inputSha256: "0".repeat(64),
    extractedAt: "2026-09-03T01:12:16Z",
    extractorVersion: "routine-extractor-v1",
    warnings: []
  },
  status: "reviewed",
  review: {
    reviewedBy: "Qwen through cc-suite",
    reviewedAt: "2026-09-03T09:18:36.282Z",
    reviewKind: "source_evidence",
    sourceMatch: "verified",
    availabilityWarningAcknowledged: false,
    notes: "Approved."
  },
  blocks: [{
    order: 1,
    name: "Observed leg workout",
    phase: "main",
    format: "other",
    formatConfig: {
      kind: "other",
      description: "Six exercises appear sequentially in the observed order; no shared structure is stated."
    },
    repeatCount: null,
    durationSeconds: null,
    restBetweenRoundsSeconds: null,
    exercises: [
      exercise(1, "Standing single-leg curl", 58, 225, true),
      exercise(2, "Seated leg extension", 235, 290),
      exercise(3, "Belt squat", 310, 370),
      exercise(4, "Seated machine hip adduction", 375, 455),
      exercise(5, "Single-leg 45-degree leg press", 465, 571, true),
      exercise(6, "Plate-loaded seated calf raise", 580, 620)
    ]
  }]
};

const request = {
  amendmentSchemaVersion: 1,
  authorizationRef: "publish-routine:leading-exercise-amendment:test",
  rejectedPreviewDigest: "ddc818a83099affb1c97327974cebdab7ea92f5ee16e91b73a39502cf3cd491a",
  observation: {
    authorizationRef: "publish-routine:second-observation:test",
    observedBy: "cto through Ego Browser",
    observedOn: "2026-09-03",
    taskSpaceId: "14",
    authorizedStartSeconds: 44,
    coverageEndSeconds: 90,
    videoDurationSeconds: 676.861,
    ended: true,
    screenshots: "transient_not_persisted"
  },
  suppliedImages: {
    standingMachineCalfRaise: {
      target: "1-1",
      sha256: "a8d0031c3813d0625bff7cd87317209f5087149ebe115f7e925e2d50e12faaf5",
      width: 905,
      height: 589
    },
    standingSingleLegCurl: {
      target: "1-2",
      sha256: "5630a0805fde545684b989d44ae9b44dc78975b749a020f6b4e308df9bbbd0ef",
      width: 914,
      height: 597
    }
  }
};

async function createPreparedFixture() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-leading-amendment-"));
  const routineId = originalRoutine.id;
  const draftRelativePath = `data/drafts/lfXhMCOfMqw--${routineId}.json`;
  const reviewRelativePath = `data/reviews/lfXhMCOfMqw--${routineId}.json`;
  const inputRelativePath = "private-inputs/lfXhMCOfMqw--manual-observation.md";
  const candidateRelativeDirectory = `private-inputs/exercise-media-candidates/${routineId}`;
  const rollbackRelativeDirectory = `${candidateRelativeDirectory}.before-hui-replacement-test`;
  const previewRelativePath = `private-inputs/prepublish-previews/${routineId}/manifest.json`;
  const inputBytes = Buffer.from(originalInput);
  const routine = structuredClone(originalRoutine);
  routine.provenance.inputSha256 = sha256(inputBytes);
  const draftBytes = Buffer.from(stableJsonStringify(routine));
  const review = {
    reviewSchemaVersion: 2,
    jobId: "qwen-original-review",
    reviewer: "qwen-through-cc-suite",
    verdict: "approve",
    reviewedAt: routine.review.reviewedAt,
    routineId,
    videoId: "lfXhMCOfMqw",
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    extractedDraftSha256: "1".repeat(64),
    reviewedDraftSha256: sha256(draftBytes),
    summary: "Approved original routine.",
    checks: {},
    exerciseChecks: [],
    blockedReasons: []
  };
  const reviewBytes = Buffer.from(stableJsonStringify(review));
  const candidateBytes = Array.from({ length: 6 }, (_, index) =>
    png(index === 0 ? 914 : 1600, index === 0 ? 597 : 900, `candidate-${index + 1}`)
  );
  const entries = routine.blocks[0].exercises.map((item, index) => ({
    target: `1-${index + 1}`,
    blockOrder: 1,
    exerciseOrder: index + 1,
    exerciseName: item.name,
    evidenceStartSeconds: item.evidence.startSeconds,
    evidenceEndSeconds: item.evidence.endSeconds,
    candidatePath: `${candidateRelativeDirectory}/1-${index + 1}.png`,
    sha256: sha256(candidateBytes[index]),
    width: index === 0 ? 914 : 1600,
    height: index === 0 ? 597 : 900,
    crop: index === 0
      ? { kind: "css_object_fit_cover", aspectRatio: "16:9", objectPosition: "50% 50%" }
      : { kind: "full_frame", aspectRatio: "16:9" },
    origin: index === 0
      ? {
          mode: "direct_hui_supplied",
          suppliedBy: "Hui",
          authorizationRef: "hui-direct-preview:test",
          suppliedAt: "2026-09-03T09:47:54.592Z"
        }
      : {
          mode: "captured",
          requestedSeconds: item.evidence.startSeconds,
          reportedSeconds: item.evidence.startSeconds,
          timestampSource: "derived",
          decodedVideoWidth: 1600,
          decodedVideoHeight: 900,
          lumaMean: 50,
          lumaStandardDeviation: 20
        }
  }));
  const currentManifest = {
    captureManifestVersion: 3,
    captureVersion: "exercise-media-capture-v3",
    authorizationRef: "publish-routine:test",
    capturedAt: "2026-09-03T09:20:24.920Z",
    routineId,
    videoId: "lfXhMCOfMqw",
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    invocationCount: 2,
    huiReplacementBatches: [{
      replacementBatchVersion: 1,
      approvalMode: "direct_hui_supplied",
      suppliedBy: "Hui",
      authorizationRef: "hui-direct-preview:test",
      suppliedAt: "2026-09-03T09:47:54.592Z",
      replacements: [{
        target: "1-1",
        sha256: sha256(candidateBytes[0]),
        width: 914,
        height: 597
      }]
    }],
    entries
  };
  const currentManifestBytes = Buffer.from(stableJsonStringify(currentManifest));
  const rollbackEntries = entries.map((entry, index) => ({
    ...entry,
    sha256: sha256(Buffer.from(`rollback-${index + 1}`))
  }));
  const rollbackManifest = {
    ...currentManifest,
    captureManifestVersion: 2,
    entries: rollbackEntries
  };
  delete rollbackManifest.huiReplacementBatches;
  const preview = {
    prepublishManifestVersion: 1,
    state: "AWAITING_HUI_PREVIEW_APPROVAL",
    routineId,
    videoId: "lfXhMCOfMqw",
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    candidateManifestPath: `${candidateRelativeDirectory}/manifest.json`,
    candidateManifestSha256: sha256(currentManifestBytes),
    compositeDigest: request.rejectedPreviewDigest,
    images: entries,
    rendererInputs: [],
    builtClientFiles: []
  };
  const suppliedCalfBytes = png(905, 589, "supplied-calf");
  const fixtureRequest = structuredClone(request);
  fixtureRequest.suppliedImages.standingMachineCalfRaise.sha256 = sha256(suppliedCalfBytes);
  fixtureRequest.suppliedImages.standingSingleLegCurl.sha256 = sha256(candidateBytes[0]);

  await Promise.all([
    write(join(rootDir, inputRelativePath), inputBytes),
    write(join(rootDir, draftRelativePath), draftBytes),
    write(join(rootDir, reviewRelativePath), reviewBytes),
    write(join(rootDir, `${candidateRelativeDirectory}/manifest.json`), currentManifestBytes),
    write(join(rootDir, `${rollbackRelativeDirectory}/manifest.json`), stableJsonStringify(rollbackManifest)),
    write(join(rootDir, previewRelativePath), stableJsonStringify(preview)),
    write(join(rootDir, "supplied-calf.png"), suppliedCalfBytes),
    ...candidateBytes.map((bytes, index) =>
      write(join(rootDir, `${candidateRelativeDirectory}/1-${index + 1}.png`), bytes)
    ),
    ...rollbackEntries.map((entry, index) =>
      write(join(rootDir, `${rollbackRelativeDirectory}/1-${index + 1}.png`), Buffer.from(`rollback-${index + 1}`))
    )
  ]);
  return {
    rootDir,
    inputPath: join(rootDir, inputRelativePath),
    draftPath: join(rootDir, draftRelativePath),
    reviewPath: join(rootDir, reviewRelativePath),
    manifestPath: join(rootDir, `${candidateRelativeDirectory}/manifest.json`),
    previewPath: join(rootDir, previewRelativePath),
    rollbackPath: join(rootDir, rollbackRelativeDirectory),
    suppliedCalfPath: join(rootDir, "supplied-calf.png"),
    request: fixtureRequest,
    expectedSuppliedImages: structuredClone(fixtureRequest.suppliedImages),
    candidateBytes
  };
}

function approvingWrapper(candidate, inputTarget, jobId = "qwen-leading-amendment-review") {
  const result = {
    reviewSchemaVersion: 2,
    verdict: "approve",
    summary: "The amended observation supports all seven exercises.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: candidate.blocks[0].exercises.map((item) => ({
      name: item.name,
      status: "supported",
      evidenceRef: `${item.evidence.startSeconds}-${item.evidence.endSeconds}`,
      note: "Supported by the amended observation."
    })),
    blockedReasons: []
  };
  return {
    jobId,
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [{
      attempt: 1,
      purpose: "review",
      outcome: "completed",
      toolBoundaryVerified: true,
      toolCalls: [
        { name: "read_file", path: inputTarget },
        { name: "read_file", path: `data/drafts/lfXhMCOfMqw--${candidate.id}.json` }
      ]
    }],
    targetsVerified: true
  };
}

describe("rejected-preview leading-exercise amendment", () => {
  it("adds the bounded second observation and exactly one leading exercise statement", async () => {
    const { buildLeadingExerciseAmendedInput } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );

    const amended = buildLeadingExerciseAmendedInput(originalInput, request);

    expect(amended).toContain("Approximately 00:47-00:59: Keone performs a standing machine calf raise");
    expect(amended).toContain("Approximately 01:03-03:45: Keone performs a standing single-leg curl");
    expect(amended).toContain("1. Standing machine calf raise.\n2. Standing single-leg curl.");
    expect(amended.match(/standing machine calf raise/gi)).toHaveLength(2);
    expect(amended).not.toContain("Approximately 00:58-03:45");
  });

  it("inserts target 1-1 and shifts all six reviewed exercises without semantic drift", async () => {
    const { buildLeadingExerciseAmendedDraft } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );

    const amended = buildLeadingExerciseAmendedDraft(
      originalRoutine,
      request,
      Buffer.from("amended input")
    );

    expect(amended.status).toBe("draft");
    expect(amended.review).toBeNull();
    expect(amended.blocks[0].exercises).toHaveLength(7);
    expect(amended.blocks[0].exercises.map(({ order, name }) => [order, name])).toEqual([
      [1, "Standing machine calf raise"],
      [2, "Standing single-leg curl"],
      [3, "Seated leg extension"],
      [4, "Belt squat"],
      [5, "Seated machine hip adduction"],
      [6, "Single-leg 45-degree leg press"],
      [7, "Plate-loaded seated calf raise"]
    ]);
    expect(amended.blocks[0].exercises[0]).toMatchObject({
      evidence: { startSeconds: 47, endSeconds: 59, confidence: "high" },
      prescription: { mode: "source_only", perSide: false, sets: null, unit: null, value: null },
      restAfterSeconds: null
    });
    expect(amended.blocks[0].exercises[1]).toEqual({
      ...originalRoutine.blocks[0].exercises[0],
      order: 2,
      evidence: { ...originalRoutine.blocks[0].exercises[0].evidence, startSeconds: 63 }
    });
    expect(amended.blocks[0].exercises.slice(2).map((item) => {
      const { order, ...semantic } = item;
      return semantic;
    })).toEqual(originalRoutine.blocks[0].exercises.slice(1).map((item) => {
      const { order, ...semantic } = item;
      return semantic;
    }));
  });

  it("prepares an immutable amendment archive and leaves the draft ready for the final review", async () => {
    const fixture = await createPreparedFixture();
    const { prepareRejectedPreviewLeadingExerciseAmendment } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );

    const prepared = await prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-03T11:00:00.000Z"
    });

    const audit = JSON.parse(await readFile(
      join(fixture.rootDir, prepared.amendmentRelativePath),
      "utf8"
    ));
    const amendedDraft = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    expect(audit).toMatchObject({
      amendmentKind: "rejected_preview_leading_exercise_amendment",
      qwenHistory: { completionCount: 1, jobIds: ["qwen-original-review"] },
      original: { rejectedPreviewDigest: request.rejectedPreviewDigest },
      changes: { insertedTarget: "1-1", shiftedTargets: ["1-1", "1-6"] }
    });
    expect(amendedDraft.status).toBe("draft");
    expect(amendedDraft.blocks[0].exercises).toHaveLength(7);
    await expect(readFile(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(sha256(await readFile(join(
      fixture.rootDir,
      dirname(prepared.amendmentRelativePath),
      "original-candidates/1-1.png"
    )))).toBe(sha256(fixture.candidateBytes[0]));
    expect(sha256(await readFile(join(
      fixture.rootDir,
      dirname(prepared.amendmentRelativePath),
      "supplied-standing-machine-calf-raise.png"
    )))).toBe(fixture.request.suppliedImages.standingMachineCalfRaise.sha256);
  });

  it("rejects a stale preview digest before changing the reviewed chain", async () => {
    const fixture = await createPreparedFixture();
    const { prepareRejectedPreviewLeadingExerciseAmendment } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );
    const staleRequest = structuredClone(fixture.request);
    staleRequest.rejectedPreviewDigest = "0".repeat(64);
    const beforeDraft = await readFile(fixture.draftPath);
    const beforeReview = await readFile(fixture.reviewPath);

    await expect(prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(staleRequest),
      amendedAt: "2026-09-03T11:00:00.000Z"
    })).rejects.toThrow("LEADING_EXERCISE_AMENDMENT_REQUEST_INVALID");

    expect(await readFile(fixture.draftPath)).toEqual(beforeDraft);
    expect(await readFile(fixture.reviewPath)).toEqual(beforeReview);
  });

  it("accepts one unique final evidence review and records the amendment chain", async () => {
    const fixture = await createPreparedFixture();
    const { prepareRejectedPreviewLeadingExerciseAmendment } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );
    const prepared = await prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-03T11:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const wrapper = approvingWrapper(candidate, prepared.amendedInputRelativePath);

    await acceptQwenReview({
      rootDir: fixture.rootDir,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      leadingExerciseAmendmentPath: join(
        fixture.rootDir,
        prepared.amendmentRelativePath
      ),
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-09-03T11:15:00.000Z"
    });

    const review = JSON.parse(await readFile(fixture.reviewPath, "utf8"));
    expect(review.leadingExerciseAmendment).toMatchObject({
      schemaVersion: 1,
      kind: "rejected_preview_leading_exercise_amendment",
      rejectedPreviewDigest: request.rejectedPreviewDigest,
      priorQwenJobIds: ["qwen-original-review"],
      insertedTarget: "1-1",
      shiftedTargets: ["1-1", "1-6"],
      totalQwenCompletions: 2
    });
    expect(new Set([review.jobId, ...review.leadingExerciseAmendment.priorQwenJobIds]).size)
      .toBe(2);
  });

  it("rejects reuse of the original Qwen job without recreating a review record", async () => {
    const fixture = await createPreparedFixture();
    const { prepareRejectedPreviewLeadingExerciseAmendment } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );
    const prepared = await prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-03T11:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      leadingExerciseAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(approvingWrapper(
        candidate,
        prepared.amendedInputRelativePath,
        "qwen-original-review"
      )),
      reviewedAt: "2026-09-03T11:15:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_LEADING_EXERCISE_AMENDMENT_JOB_REUSED");
    await expect(readFile(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("keeps a semantically rejected amendment as an unreviewed draft", async () => {
    const fixture = await createPreparedFixture();
    const { prepareRejectedPreviewLeadingExerciseAmendment } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );
    const prepared = await prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-03T11:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const wrapper = approvingWrapper(candidate, prepared.amendedInputRelativePath);
    const result = JSON.parse(wrapper.rawOutput);
    result.verdict = "reject";
    result.checks.exerciseIdentity = "unsupported";
    result.blockedReasons = ["The inserted exercise is unsupported."];
    wrapper.rawOutput = JSON.stringify(result);

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      leadingExerciseAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-09-03T11:15:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_BLOCKED");
    expect(JSON.parse(await readFile(fixture.draftPath, "utf8"))).toMatchObject({
      status: "draft",
      review: null
    });
    await expect(readFile(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rebinds both supplied images and shifts all prior candidates without another capture", async () => {
    const fixture = await createPreparedFixture();
    const {
      prepareRejectedPreviewLeadingExerciseAmendment,
      rebindRejectedPreviewLeadingExerciseAmendment
    } = await import(
      "../../scripts/lib/rejected-preview-leading-exercise-amendment.mjs"
    );
    const prepared = await prepareRejectedPreviewLeadingExerciseAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-03T11:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      leadingExerciseAmendmentPath: join(
        fixture.rootDir,
        prepared.amendmentRelativePath
      ),
      wrapperText: JSON.stringify(approvingWrapper(
        candidate,
        prepared.amendedInputRelativePath
      )),
      reviewedAt: "2026-09-03T11:15:00.000Z"
    });

    const rebound = await rebindRejectedPreviewLeadingExerciseAmendment({
      rootDir: fixture.rootDir,
      amendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-03T11:20:00.000Z"
    });

    const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    expect(manifest.captureManifestVersion).toBe(6);
    expect(manifest.invocationCount).toBe(2);
    expect(manifest.entries.map(({ target, exerciseName, sha256: hash }) => [
      target,
      exerciseName,
      hash
    ])).toEqual([
      ["1-1", "Standing machine calf raise", fixture.request.suppliedImages.standingMachineCalfRaise.sha256],
      ["1-2", "Standing single-leg curl", sha256(fixture.candidateBytes[0])],
      ["1-3", "Seated leg extension", sha256(fixture.candidateBytes[1])],
      ["1-4", "Belt squat", sha256(fixture.candidateBytes[2])],
      ["1-5", "Seated machine hip adduction", sha256(fixture.candidateBytes[3])],
      ["1-6", "Single-leg 45-degree leg press", sha256(fixture.candidateBytes[4])],
      ["1-7", "Plate-loaded seated calf raise", sha256(fixture.candidateBytes[5])]
    ]);
    expect(manifest.leadingExerciseAmendment).toMatchObject({
      insertedTarget: "1-1",
      shiftedTargets: ["1-1", "1-6"],
      originalInvocationCount: 2,
      captureInvocationAdded: false
    });
    expect(rebound).toMatchObject({ preserved: 6, invocationCount: 2 });
    expect(sha256(await readFile(join(
      dirname(fixture.manifestPath),
      "1-2.png"
    )))).toBe(sha256(fixture.candidateBytes[0]));
    const reboundManifestBytes = await readFile(fixture.manifestPath);
    await expect(rebindRejectedPreviewLeadingExerciseAmendment({
      rootDir: fixture.rootDir,
      amendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-03T11:21:00.000Z"
    })).rejects.toThrow("LEADING_EXERCISE_AMENDMENT_REBIND_MANIFEST_INVALID");
    expect(await readFile(fixture.manifestPath)).toEqual(reboundManifestBytes);

    const replacementBytes = png(914, 597, "replacement-curl-after-leading-amendment");
    const replacementPath = join(fixture.rootDir, "replacement-curl.png");
    await write(replacementPath, replacementBytes);
    await replaceHuiSuppliedCandidates({
      rootDir: fixture.rootDir,
      manifestPath: fixture.manifestPath,
      replacements: [{ target: "1-2", sourcePath: replacementPath }],
      authorizationRef: "hui-direct-preview:leading-amendment:test",
      suppliedAt: "2026-09-03T11:30:00.000Z"
    });
    const replacedManifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    expect(replacedManifest.captureManifestVersion).toBe(6);
    expect(replacedManifest.entries[1].sha256).toBe(sha256(replacementBytes));
  });
});
