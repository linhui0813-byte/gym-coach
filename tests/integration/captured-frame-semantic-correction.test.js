import { createHash } from "node:crypto";
import {
  access,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  prepareCapturedFrameSemanticCorrection,
  rebindCapturedFrameSemanticCorrection
} from "../../scripts/lib/captured-frame-semantic-correction.mjs";
import { acceptQwenReview, promoteRoutine } from "../../scripts/lib/content-pipeline.mjs";
import { captureExerciseMediaCandidates } from "../../scripts/lib/exercise-media-capture.mjs";
import { stableJsonStringify } from "../../scripts/lib/routine-data.mjs";
import { routineFixture, sourceRegistry, VIDEO_ID } from "../helpers/routine-fixtures.js";

const reviewRollbackFailure = vi.hoisted(() => ({
  draftPath: null,
  reviewPath: null,
  failReviewedDraftWrite: false,
  failReviewRemoval: false
}));
const rebindRollbackFailure = vi.hoisted(() => ({
  archivePath: null,
  manifestPath: null,
  failArchiveVerificationRead: false,
  skipManifestRestoreWrite: false
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    readFile: async (...args) => {
      if (
        rebindRollbackFailure.failArchiveVerificationRead &&
        String(args[0]) === rebindRollbackFailure.archivePath
      ) {
        rebindRollbackFailure.failArchiveVerificationRead = false;
        throw Object.assign(new Error("simulated archive verification read failure"), {
          code: "EIO"
        });
      }
      return actual.readFile(...args);
    },
    writeFile: async (...args) => {
      if (
        reviewRollbackFailure.failReviewedDraftWrite &&
        String(args[0]) === reviewRollbackFailure.draftPath
      ) {
        reviewRollbackFailure.failReviewedDraftWrite = false;
        await actual.writeFile(args[0], "partial reviewed draft", args[2]);
        throw Object.assign(new Error("simulated reviewed draft write failure"), {
          code: "EIO"
        });
      }
      if (
        rebindRollbackFailure.skipManifestRestoreWrite &&
        String(args[0]) === rebindRollbackFailure.manifestPath
      ) {
        rebindRollbackFailure.skipManifestRestoreWrite = false;
        return undefined;
      }
      return actual.writeFile(...args);
    },
    rm: async (...args) => {
      if (
        reviewRollbackFailure.failReviewRemoval &&
        String(args[0]) === reviewRollbackFailure.reviewPath
      ) {
        reviewRollbackFailure.failReviewRemoval = false;
        throw Object.assign(new Error("simulated review removal failure"), {
          code: "EACCES"
        });
      }
      return actual.rm(...args);
    }
  };
});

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
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("captured-frame-semantic-correction")
]);
const SECOND_PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("captured-frame-unaffected-candidate")
]);

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function reviewResult(candidate, { version = 2, order = null } = {}) {
  return {
    reviewSchemaVersion: version,
    verdict: "approve",
    summary: "The corrected exercise is supported by the corrected observation.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: candidate.blocks.flatMap(({ exercises }) => exercises).map((exercise) => ({
      ...(version === 1 ? { order: order ?? exercise.order } : {}),
      name: exercise.name,
      status: "supported",
      evidenceRef: "00:10-00:40",
      note: "The corrected observation supports this exercise."
    })),
    blockedReasons: []
  };
}

function qwenWrapper(candidate, {
  result = reviewResult(candidate),
  jobId = "qwen-correction-review",
  inputTarget =
    `private-inputs/captured-frame-semantic-corrections/${candidate.id}/corrected-input.md`
} = {}) {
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
        {
          name: "read_file",
          path: inputTarget
        },
        {
          name: "read_file",
          path: `data/drafts/${VIDEO_ID}--${candidate.id}.json`
        }
      ]
    }],
    targetsVerified: true
  };
}

function goalRejectionWrapper(candidate, { inputTarget } = {}) {
  const result = reviewResult(candidate);
  result.verdict = "reject";
  result.summary = "The draft contains one unsupported goal and is otherwise supported.";
  result.checks.routineMetadata = "unsupported";
  result.blockedReasons = ["Unsupported goal: muscle gain."];
  return qwenWrapper(candidate, {
    result,
    jobId: "qwen-initial-goal-rejection",
    inputTarget
  });
}

function promptOnlyRepairWrapper(result) {
  return {
    jobId: "qwen-correction-contract-repair",
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [{
      attempt: 1,
      purpose: "review",
      outcome: "completed",
      advertisedTools: [],
      toolBoundaryVerified: true,
      toolCalls: []
    }],
    targetsVerified: true
  };
}

function correctionRequest(frameSha256) {
  return {
    correctionSchemaVersion: 1,
    authorizationRef: "publish-routine:semantic-correction:test",
    target: "1-1",
    frame: {
      sha256: frameSha256,
      reportedSeconds: 12
    },
    evidenceReplacement: {
      before: "00:10-00:40 Half-kneeling cable pulldown.",
      after: "00:10-00:40 Seated single-arm high-cable pulldown."
    },
    exercise: {
      name: "Seated single-arm high-cable pulldown",
      notes: "Sit facing the high cable and pull one handle toward the side of the torso.",
      perSide: true
    }
  };
}

function repairScenarioCorrectionRequest(frameSha256) {
  return {
    correctionSchemaVersion: 1,
    authorizationRef: "publish-routine:semantic-correction:test",
    target: "1-1",
    frame: {
      sha256: frameSha256,
      reportedSeconds: 12
    },
    evidenceReplacement: {
      before: "00:10-00:40 The participant half-kneels facing the high cable.",
      after: "00:10-00:40 The participant sits facing the high cable."
    },
    exercise: {
      name: "Seated single-arm high-cable pulldown",
      notes: "Sit facing the high cable and pull one handle toward the side of the torso.",
      perSide: true
    }
  };
}

function semanticCorrectionRejectionWrapper(candidate, overrides = {}) {
  const result = reviewResult(candidate);
  result.verdict = "reject";
  result.summary = [
    "The corrected description is supported, but the exercise heading remains",
    "Half-kneeling cable pulldown and contradicts the Seated single-arm high-cable pulldown draft."
  ].join(" ");
  result.checks.exerciseIdentity = "unsupported";
  result.exerciseChecks[0] = {
    ...result.exerciseChecks[0],
    status: "unsupported",
    note: [
      "The observation is internally inconsistent: its heading says Half-kneeling cable pulldown",
      "while its corrected description and draft say Seated single-arm high-cable pulldown."
    ].join(" ")
  };
  result.blockedReasons = [
    "Exercise 1 identity is internally inconsistent between the half-kneeling heading and seated description."
  ];
  return qwenWrapper(candidate, {
    result,
    jobId: "qwen-rejected-correction-review",
    ...overrides
  });
}

function correctionRepairRequest(frameSha256) {
  return {
    repairSchemaVersion: 1,
    authorizationRef: "publish-routine:semantic-correction-repair:test",
    target: "1-1",
    frame: {
      sha256: frameSha256,
      reportedSeconds: 12
    },
    evidenceReplacement: {
      before: [
        "Exercise 1: Half-kneeling cable pulldown.",
        "00:10-00:40 The participant half-kneels facing the high cable."
      ].join("\n"),
      after: [
        "Exercise 1: Seated single-arm high-cable pulldown.",
        "00:10-00:40 The participant sits facing the high cable."
      ].join("\n")
    },
    exercise: {
      name: "Seated single-arm high-cable pulldown",
      notes: "Sit facing the high cable and pull one handle toward the side of the torso.",
      perSide: true
    }
  };
}

async function repairCapturedFrameSemanticCorrection(options) {
  const implementation = await import(
    "../../scripts/lib/captured-frame-semantic-correction.mjs"
  );
  if (typeof implementation.repairCapturedFrameSemanticCorrection !== "function") {
    throw new Error("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_NOT_IMPLEMENTED");
  }
  return implementation.repairCapturedFrameSemanticCorrection(options);
}

async function correctionWorkspace({
  originalRepairCount = 0,
  originalGoalCorrection = false,
  repairScenario = false
} = {}) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-semantic-correction-"));
  const inputBytes = Buffer.from(repairScenario
    ? [
        "# Manual observation",
        "",
        "Exercise 1: Half-kneeling cable pulldown.",
        "00:10-00:40 The participant half-kneels facing the high cable.",
        "00:50-01:10 Chest-supported row.",
        ""
      ].join("\n")
    : [
        "# Manual observation",
        "",
        "00:10-00:40 Half-kneeling cable pulldown.",
        "00:50-01:10 Chest-supported row.",
        ""
      ].join("\n"));
  const routine = routineFixture({
    id: "semantic-correction-routine",
    status: "reviewed",
    inputSha256: sha256(inputBytes),
    provenance: {
      inputType: "manual_observation",
      inputSha256: sha256(inputBytes),
      extractorVersion: "routine-extractor-v1",
      extractedAt: "2026-09-02T08:00:00.000Z",
      warnings: []
    }
  });
  routine.blocks[0].exercises[0] = {
    ...routine.blocks[0].exercises[0],
    name: "Half-kneeling cable pulldown",
    notes: "Half-kneel facing the high cable and pull one handle toward the torso.",
    prescription: {
      ...routine.blocks[0].exercises[0].prescription,
      perSide: true
    }
  };
  routine.blocks[0].exercises.push({
    ...structuredClone(routine.blocks[0].exercises[0]),
    order: 2,
    name: "Chest-supported row",
    notes: "Brace against the pad and row the handles toward the torso.",
    prescription: {
      ...routine.blocks[0].exercises[0].prescription,
      perSide: false
    },
    evidence: {
      ...routine.blocks[0].exercises[0].evidence,
      startSeconds: 50,
      endSeconds: 70
    }
  });

  const inputPath = join(rootDir, "private-inputs", `${VIDEO_ID}--manual-observation.md`);
  const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--${routine.id}.json`);
  const reviewPath = join(rootDir, "data", "reviews", `${VIDEO_ID}--${routine.id}.json`);
  const candidateDirectory = join(
    rootDir,
    "private-inputs",
    "exercise-media-candidates",
    routine.id
  );
  const manifestPath = join(candidateDirectory, "manifest.json");
  await Promise.all([
    mkdir(join(rootDir, "private-inputs"), { recursive: true }),
    mkdir(join(rootDir, "data", "drafts"), { recursive: true }),
    mkdir(join(rootDir, "data", "reviews"), { recursive: true }),
    mkdir(candidateDirectory, { recursive: true })
  ]);
  await writeFile(inputPath, inputBytes);
  const draftBytes = Buffer.from(stableJsonStringify(routine));
  await writeFile(draftPath, draftBytes);
  const review = {
    reviewSchemaVersion: 2,
    jobId: "qwen-original-review",
    reviewer: "qwen-through-cc-suite",
    verdict: "approve",
    reviewedAt: routine.review.reviewedAt,
    routineId: routine.id,
    videoId: VIDEO_ID,
    inputPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
    inputSha256: sha256(inputBytes),
    draftPath: `data/drafts/${VIDEO_ID}--${routine.id}.json`,
    extractedDraftSha256: "a".repeat(64),
    reviewedDraftSha256: sha256(draftBytes),
    summary: "Original observation review approved.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: routine.blocks[0].exercises.map((exercise) => ({
      name: exercise.name,
      status: "supported",
      evidenceRef: exercise.order === 1 ? "00:10-00:40" : "00:50-01:10",
      note: "Original observation supported the exercise."
    })),
    blockedReasons: [],
    ...(originalGoalCorrection ? {
      goalCorrection: {
        schemaVersion: 1,
        initialReviewJobId: "qwen-initial-goal-rejection",
        initialReviewSha256: "b".repeat(64),
        totalQwenCompletions: 2
      }
    } : {}),
    ...(originalRepairCount > 0 ? {
      contractRepair: {
        schemaVersion: 1,
        repairJobIds: Array.from(
          { length: originalRepairCount },
          (_, index) => `qwen-original-contract-repair-${index + 1}`
        ),
        failureSignatures: ["exerciseChecks[0].order:mismatch"]
      }
    } : {})
  };
  const reviewBytes = Buffer.from(stableJsonStringify(review));
  await writeFile(reviewPath, reviewBytes);
  const candidatePath = join(candidateDirectory, "1-1.png");
  await writeFile(candidatePath, PNG_BYTES);
  await writeFile(join(candidateDirectory, "1-2.png"), SECOND_PNG_BYTES);
  const manifest = {
    captureManifestVersion: 2,
    captureVersion: "exercise-media-capture-v3",
    routineId: routine.id,
    videoId: VIDEO_ID,
    authorizationRef: "publish-routine:media:test",
    capturedAt: "2026-09-02T08:10:00.000Z",
    inputPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
    inputSha256: sha256(inputBytes),
    draftPath: `data/drafts/${VIDEO_ID}--${routine.id}.json`,
    draftSha256: sha256(draftBytes),
    reviewPath: `data/reviews/${VIDEO_ID}--${routine.id}.json`,
    reviewSha256: sha256(reviewBytes),
    invocationCount: 3,
    entries: routine.blocks[0].exercises.map((exercise) => {
      const target = `1-${exercise.order}`;
      const bytes = exercise.order === 1 ? PNG_BYTES : SECOND_PNG_BYTES;
      return {
        target,
        blockOrder: 1,
        exerciseOrder: exercise.order,
        exerciseName: exercise.name,
        evidenceStartSeconds: exercise.evidence.startSeconds,
        evidenceEndSeconds: exercise.evidence.endSeconds,
        requestedSeconds: exercise.evidence.startSeconds + 2,
        reportedSeconds: exercise.evidence.startSeconds + 2,
        timestampSource: "derived",
        candidatePath: `private-inputs/exercise-media-candidates/${routine.id}/${target}.png`,
        sha256: sha256(bytes),
        width: 1920,
        height: 1080,
        decodedVideoWidth: 1920,
        decodedVideoHeight: 1080,
        lumaMean: 50,
        lumaStandardDeviation: 20
      };
    })
  };
  await writeFile(manifestPath, stableJsonStringify(manifest));
  return {
    rootDir,
    routine,
    inputPath,
    draftPath,
    reviewPath,
    manifestPath,
    inputBytes,
    draftBytes,
    reviewBytes,
    request: repairScenario
      ? repairScenarioCorrectionRequest(sha256(PNG_BYTES))
      : correctionRequest(sha256(PNG_BYTES))
  };
}

async function rejectedCorrectionWorkspace(options = {}) {
  const fixture = await correctionWorkspace({ ...options, repairScenario: true });
  const prepared = await prepareCapturedFrameSemanticCorrection({
    ...fixture,
    requestText: JSON.stringify(fixture.request),
    correctedAt: "2026-09-02T08:20:00.000Z"
  });
  const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
  const correctionPath = join(fixture.rootDir, prepared.correctionRelativePath);
  const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
  const rejectedWrapper = semanticCorrectionRejectionWrapper(candidate);
  return {
    fixture,
    candidate,
    correctionPath,
    correctedInputPath,
    rejectedWrapper,
    repairRequest: correctionRepairRequest(sha256(PNG_BYTES))
  };
}

async function acceptedCorrectionWorkspace() {
  const fixture = await correctionWorkspace();
  const prepared = await prepareCapturedFrameSemanticCorrection({
    ...fixture,
    requestText: JSON.stringify(fixture.request),
    correctedAt: "2026-09-02T08:20:00.000Z"
  });
  const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
  const correctionPath = join(fixture.rootDir, prepared.correctionRelativePath);
  const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
  await acceptQwenReview({
    rootDir: fixture.rootDir,
    draftPath: fixture.draftPath,
    inputPath: correctedInputPath,
    semanticCorrectionPath: correctionPath,
    wrapperText: JSON.stringify(qwenWrapper(candidate)),
    reviewedAt: "2026-09-02T08:30:00.000Z"
  });
  return { fixture, correctionPath, correctedInputPath };
}

describe("captured-frame semantic correction", () => {
  it("preserves a null end when a bound point frame opens a correction", async () => {
    const fixture = await correctionWorkspace();
    fixture.routine.blocks[0].exercises[0].evidence.endSeconds = null;
    const draftBytes = stableJsonStringify(fixture.routine);
    await writeFile(fixture.draftPath, draftBytes);
    const review = JSON.parse(await readFile(fixture.reviewPath, "utf8"));
    review.reviewedDraftSha256 = sha256(draftBytes);
    const reviewBytes = stableJsonStringify(review);
    await writeFile(fixture.reviewPath, reviewBytes);
    const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    manifest.draftSha256 = sha256(draftBytes);
    manifest.reviewSha256 = sha256(reviewBytes);
    Object.assign(manifest.entries[0], { evidenceEndSeconds: null, requestedSeconds: 10, reportedSeconds: 10.4 });
    await writeFile(fixture.manifestPath, stableJsonStringify(manifest));
    fixture.request.frame.reportedSeconds = 10.4;
    const result = await prepareCapturedFrameSemanticCorrection({ ...fixture,
      requestText: JSON.stringify(fixture.request), correctedAt: "2026-09-02T08:20:00.000Z" });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    expect(candidate.blocks[0].exercises[0].evidence.endSeconds).toBeNull();
    await expect(acceptQwenReview({ rootDir: fixture.rootDir, draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, result.correctedInputRelativePath),
      semanticCorrectionPath: join(fixture.rootDir, result.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)), reviewedAt: "2026-09-02T08:30:00.000Z"
    })).resolves.toMatchObject({ draftRelativePath: `data/drafts/${VIDEO_ID}--${candidate.id}.json` });
  });

  it("restores the original draft even when review-record rollback fails", async () => {
    const fixture = await correctionWorkspace();
    const draft = structuredClone(fixture.routine);
    draft.status = "draft";
    draft.review = null;
    const originalDraftBytes = Buffer.from(stableJsonStringify(draft));
    await writeFile(fixture.draftPath, originalDraftBytes);
    reviewRollbackFailure.draftPath = await realpath(fixture.draftPath);
    reviewRollbackFailure.reviewPath = await realpath(fixture.reviewPath);
    await rm(fixture.reviewPath);
    reviewRollbackFailure.failReviewedDraftWrite = true;
    reviewRollbackFailure.failReviewRemoval = true;

    try {
      await expect(acceptQwenReview({
        rootDir: fixture.rootDir,
        draftPath: fixture.draftPath,
        inputPath: fixture.inputPath,
        wrapperText: JSON.stringify(qwenWrapper(draft, {
          inputTarget: `private-inputs/${VIDEO_ID}--manual-observation.md`
        })),
        reviewedAt: "2026-09-02T10:30:00.000Z"
      })).rejects.toThrow(
        `QWEN_REVIEW_ROLLBACK_FAILED: data/reviews/${VIDEO_ID}--${draft.id}.json`
      );
    } finally {
      reviewRollbackFailure.draftPath = null;
      reviewRollbackFailure.reviewPath = null;
      reviewRollbackFailure.failReviewedDraftWrite = false;
      reviewRollbackFailure.failReviewRemoval = false;
    }

    expect(await readFile(fixture.draftPath)).toEqual(originalDraftBytes);
    await expect(readFile(fixture.reviewPath)).resolves.toBeInstanceOf(Buffer);
  });

  it("records an eligible earlier goal-only review in the final accepted review", async () => {
    const fixture = await correctionWorkspace();
    const draft = structuredClone(fixture.routine);
    draft.status = "draft";
    draft.review = null;
    await writeFile(fixture.draftPath, stableJsonStringify(draft));
    await rm(fixture.reviewPath);
    const inputTarget = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    const broaderRejection = goalRejectionWrapper(draft, { inputTarget });
    const broaderResult = JSON.parse(broaderRejection.rawOutput);
    broaderResult.checks.safety = "unsupported";
    broaderRejection.rawOutput = JSON.stringify(broaderResult);

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      goalCorrectionWrapperText: JSON.stringify(broaderRejection),
      wrapperText: JSON.stringify(qwenWrapper(draft, {
        jobId: "qwen-final-goal-review",
        inputTarget
      })),
      reviewedAt: "2026-09-02T08:15:00.000Z"
    })).rejects.toThrow(
      "QWEN_GOAL_CORRECTION_INVALID: initial result must reject only unsupported goals"
    );
    const exerciseRejection = goalRejectionWrapper(draft, { inputTarget });
    const exerciseResult = JSON.parse(exerciseRejection.rawOutput);
    exerciseResult.exerciseChecks[0].status = "unsupported";
    exerciseRejection.rawOutput = JSON.stringify(exerciseResult);
    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      goalCorrectionWrapperText: JSON.stringify(exerciseRejection),
      wrapperText: JSON.stringify(qwenWrapper(draft, {
        jobId: "qwen-final-goal-review",
        inputTarget
      })),
      reviewedAt: "2026-09-02T08:15:00.000Z"
    })).rejects.toThrow(
      "QWEN_GOAL_CORRECTION_INVALID: every exercise must remain supported"
    );
    const repeatedJob = goalRejectionWrapper(draft, { inputTarget });
    repeatedJob.jobId = "qwen-final-goal-review";
    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      goalCorrectionWrapperText: JSON.stringify(repeatedJob),
      wrapperText: JSON.stringify(qwenWrapper(draft, {
        jobId: "qwen-final-goal-review",
        inputTarget
      })),
      reviewedAt: "2026-09-02T08:15:00.000Z"
    })).rejects.toThrow(
      "QWEN_GOAL_CORRECTION_INVALID: initial and final jobs must differ"
    );

    const accepted = await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      goalCorrectionWrapperText: JSON.stringify(goalRejectionWrapper(draft, { inputTarget })),
      wrapperText: JSON.stringify(qwenWrapper(draft, {
        jobId: "qwen-final-goal-review",
        inputTarget
      })),
      reviewedAt: "2026-09-02T08:15:00.000Z"
    });
    const review = JSON.parse(await readFile(join(
      fixture.rootDir,
      accepted.reviewRelativePath
    ), "utf8"));

    expect(review.goalCorrection).toMatchObject({
      schemaVersion: 1,
      initialReviewJobId: "qwen-initial-goal-rejection",
      totalQwenCompletions: 2
    });
    expect(review.goalCorrection.initialReviewSha256).toMatch(/^[a-f0-9]{64}$/);
    await mkdir(join(fixture.rootDir, "content"), { recursive: true });
    await mkdir(join(fixture.rootDir, "data", "routines"), { recursive: true });
    await writeFile(
      join(fixture.rootDir, "content", "sources.json"),
      stableJsonStringify(sourceRegistry())
    );
    await expect(promoteRoutine({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      reviewPath: fixture.reviewPath
    })).resolves.toMatchObject({
      relativePath: `data/routines/${draft.id}.json`
    });
  });

  it("rejects captured-frame correction after a recorded goal-only correction", async () => {
    const fixture = await correctionWorkspace({ originalGoalCorrection: true });

    await expect(prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_GOAL_CORRECTION_CONFLICT");
  });

  it("rejects duplicate contract-repair job IDs before accepting the review", async () => {
    const fixture = await correctionWorkspace();
    const draft = structuredClone(fixture.routine);
    draft.status = "draft";
    draft.review = null;
    await writeFile(fixture.draftPath, stableJsonStringify(draft));
    await rm(fixture.reviewPath);
    const inputTarget = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    const evidenceResult = reviewResult(draft, { version: 1, order: 2 });
    const intermediateResult = reviewResult(draft, { version: 2 });
    intermediateResult.exerciseChecks[0].order = 1;
    const finalResult = reviewResult(draft, { version: 2 });
    const wrapper = {
      contractRepairSchemaVersion: 1,
      evidenceReview: qwenWrapper(draft, {
        result: evidenceResult,
        jobId: "qwen-duplicate-repair-evidence",
        inputTarget
      }),
      repairAttempts: [
        promptOnlyRepairWrapper(intermediateResult),
        promptOnlyRepairWrapper(finalResult)
      ]
    };

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: fixture.inputPath,
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-09-02T08:16:00.000Z"
    })).rejects.toThrow("QWEN_REPAIR_INVALID: job IDs must be unique");
    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(fixture.draftPath, "utf8"))).toMatchObject({
      status: "draft",
      review: null
    });
  });

  it("preserves the correction bundle when reviewed-triple rollback is incomplete", async () => {
    const fixture = await correctionWorkspace();
    await chmod(fixture.draftPath, 0o400);

    await expect(prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_ROLLBACK_FAILED");

    expect(await readFile(fixture.draftPath)).toEqual(fixture.draftBytes);
    const correctionDirectory = join(
      fixture.rootDir,
      "private-inputs",
      "captured-frame-semantic-corrections",
      fixture.routine.id
    );
    expect(await readFile(join(correctionDirectory, "original-draft.json")))
      .toEqual(fixture.draftBytes);
    expect(await readFile(join(correctionDirectory, "original-input.md")))
      .toEqual(fixture.inputBytes);
    expect(await readFile(fixture.reviewPath)).toEqual(fixture.reviewBytes);
  });

  it("prepares one corrected pair and preserves the original reviewed triple", async () => {
    const fixture = await correctionWorkspace();

    const result = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });

    const audit = JSON.parse(await readFile(join(fixture.rootDir, result.correctionRelativePath), "utf8"));
    const correctedInput = await readFile(join(fixture.rootDir, result.correctedInputRelativePath));
    const correctedDraft = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    expect(result).toMatchObject({
      target: "1-1",
      correctedInputRelativePath:
        "private-inputs/captured-frame-semantic-corrections/semantic-correction-routine/corrected-input.md",
      correctionRelativePath:
        "private-inputs/captured-frame-semantic-corrections/semantic-correction-routine/correction.json"
    });
    expect(correctedInput.toString()).toContain(
      "00:10-00:40 Seated single-arm high-cable pulldown."
    );
    expect(correctedInput.toString()).not.toContain("Half-kneeling cable pulldown.");
    expect(correctedDraft).toMatchObject({
      status: "draft",
      review: null,
      provenance: { inputSha256: sha256(correctedInput) }
    });
    expect(correctedDraft.blocks[0].exercises[0]).toMatchObject({
      name: "Seated single-arm high-cable pulldown",
      notes: "Sit facing the high cable and pull one handle toward the side of the torso.",
      prescription: { perSide: true }
    });
    expect(await readFile(join(fixture.rootDir, audit.original.inputArchivePath)))
      .toEqual(fixture.inputBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.draftArchivePath)))
      .toEqual(fixture.draftBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.reviewArchivePath)))
      .toEqual(fixture.reviewBytes);
    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(audit).toMatchObject({
      correctionSchemaVersion: 1,
      correctionKind: "captured_frame_semantic_correction",
      target: "1-1",
      original: {
        inputSha256: sha256(fixture.inputBytes),
        draftSha256: sha256(fixture.draftBytes),
        reviewSha256: sha256(fixture.reviewBytes),
        qwenCompletionCount: 1
      },
      corrected: {
        inputSha256: sha256(correctedInput),
        draftSha256: sha256(await readFile(fixture.draftPath))
      }
    });
  });

  it("rejects an unbound frame before changing any reviewed artifact", async () => {
    const fixture = await correctionWorkspace();
    const before = await Promise.all([
      readFile(fixture.inputPath),
      readFile(fixture.draftPath),
      readFile(fixture.reviewPath),
      readFile(fixture.manifestPath)
    ]);
    fixture.request.frame.sha256 = "0".repeat(64);

    await expect(prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_FRAME_MISMATCH");

    const after = await Promise.all([
      readFile(fixture.inputPath),
      readFile(fixture.draftPath),
      readFile(fixture.reviewPath),
      readFile(fixture.manifestPath)
    ]);
    expect(after).toEqual(before);
    await expect(access(join(
      fixture.rootDir,
      "private-inputs",
      "captured-frame-semantic-corrections",
      fixture.routine.id
    ))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each([
    [
      "malformed request",
      async (fixture) => ({ ...fixture, requestText: "not-json" }),
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_REQUEST_INVALID"
    ],
    [
      "invalid correction date",
      async (fixture) => ({
        ...fixture,
        requestText: JSON.stringify(fixture.request),
        correctedAt: "not-a-date"
      }),
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_DATE_INVALID"
    ],
    [
      "unknown target",
      async (fixture) => {
        fixture.request.target = "1-3";
        return { ...fixture, requestText: JSON.stringify(fixture.request) };
      },
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_TARGET_INVALID"
    ],
    [
      "missing evidence statement",
      async (fixture) => {
        fixture.request.evidenceReplacement.before = "missing observation";
        return { ...fixture, requestText: JSON.stringify(fixture.request) };
      },
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_EVIDENCE_MISMATCH"
    ],
    [
      "no exercise semantic change",
      async (fixture) => {
        const exercise = fixture.routine.blocks[0].exercises[0];
        fixture.request.exercise = {
          name: exercise.name,
          notes: exercise.notes,
          perSide: exercise.prescription.perSide
        };
        return { ...fixture, requestText: JSON.stringify(fixture.request) };
      },
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_NO_CHANGE"
    ],
    [
      "ordinary capture budget not exhausted",
      async (fixture) => {
        const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
        manifest.invocationCount = 2;
        await writeFile(fixture.manifestPath, stableJsonStringify(manifest));
        return { ...fixture, requestText: JSON.stringify(fixture.request) };
      },
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID"
    ],
    [
      "candidate evidence window differs from the reviewed exercise",
      async (fixture) => {
        const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
        manifest.entries[0].evidenceEndSeconds -= 1;
        await writeFile(fixture.manifestPath, stableJsonStringify(manifest));
        return { ...fixture, requestText: JSON.stringify(fixture.request) };
      },
      "CAPTURED_FRAME_SEMANTIC_CORRECTION_MANIFEST_INVALID"
    ]
  ])("rejects %s before opening the correction bundle", async (_name, arrange, message) => {
    const fixture = await correctionWorkspace();
    const options = await arrange(fixture);
    const before = await Promise.all([
      readFile(fixture.inputPath),
      readFile(fixture.draftPath),
      readFile(fixture.reviewPath),
      readFile(fixture.manifestPath)
    ]);

    await expect(prepareCapturedFrameSemanticCorrection({
      correctedAt: "2026-09-02T08:20:00.000Z",
      ...options
    })).rejects.toThrow(message);

    const after = await Promise.all([
      readFile(fixture.inputPath),
      readFile(fixture.draftPath),
      readFile(fixture.reviewPath),
      readFile(fixture.manifestPath)
    ]);
    expect(after).toEqual(before);
  });

  it("accepts the corrected pair only through its audit and preserves the absolute Qwen budget", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctionPath = join(fixture.rootDir, prepared.correctionRelativePath);
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_SEMANTIC_CORRECTION_REQUIRED");
    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: correctionPath,
      goalCorrectionWrapperText: JSON.stringify(goalRejectionWrapper(candidate, {
        inputTarget:
          `private-inputs/captured-frame-semantic-corrections/${candidate.id}/corrected-input.md`
      })),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_CORRECTION_CONFLICT");

    const accepted = await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const review = JSON.parse(await readFile(join(fixture.rootDir, accepted.reviewRelativePath), "utf8"));
    expect(review.semanticCorrection).toMatchObject({
      schemaVersion: 1,
      kind: "captured_frame_semantic_correction",
      target: "1-1",
      originalReviewJobId: "qwen-original-review",
      totalQwenCompletions: 2
    });
    expect(review.semanticCorrection.auditSha256).toBe(sha256(await readFile(correctionPath)));

    const overBudget = await correctionWorkspace({ originalRepairCount: 2 });
    const overPrepared = await prepareCapturedFrameSemanticCorrection({
      ...overBudget,
      requestText: JSON.stringify(overBudget.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const overCandidate = JSON.parse(await readFile(overBudget.draftPath, "utf8"));
    const evidenceResult = reviewResult(overCandidate, { version: 1, order: 2 });
    const repairedResult = reviewResult(overCandidate, { version: 2 });
    const wrapper = {
      contractRepairSchemaVersion: 1,
      evidenceReview: qwenWrapper(overCandidate, {
        result: evidenceResult,
        jobId: "qwen-correction-evidence-review"
      }),
      repairAttempts: [promptOnlyRepairWrapper(repairedResult)]
    };

    await expect(acceptQwenReview({
      rootDir: overBudget.rootDir,
      draftPath: overBudget.draftPath,
      inputPath: join(overBudget.rootDir, overPrepared.correctedInputRelativePath),
      semanticCorrectionPath: join(overBudget.rootDir, overPrepared.correctionRelativePath),
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_COMPLETION_LIMIT");
    await expect(access(overBudget.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(overBudget.draftPath, "utf8")).status).toBe("draft");
  });

  it("rejects a corrected review that reuses a job ID from the original review history", async () => {
    const fixture = await correctionWorkspace({ originalRepairCount: 1 });
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, prepared.correctedInputRelativePath),
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate, {
        jobId: "qwen-original-contract-repair-1"
      })),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_SEMANTIC_CORRECTION_JOB_REUSED");

    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(fixture.draftPath, "utf8"))).toMatchObject({
      status: "draft",
      review: null
    });
  });

  it("rejects a self-consistent audit that broadens the corrected draft", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const correctionPath = join(fixture.rootDir, prepared.correctionRelativePath);
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    const audit = JSON.parse(await readFile(correctionPath, "utf8"));
    const broadened = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    broadened.summary = "A silently broadened correction outside the allowed exercise fields.";
    const broadenedBytes = Buffer.from(stableJsonStringify(broadened));
    await writeFile(fixture.draftPath, broadenedBytes);
    await writeFile(join(fixture.rootDir, audit.corrected.draftArchivePath), broadenedBytes);
    audit.corrected.draftSha256 = sha256(broadenedBytes);
    await writeFile(correctionPath, stableJsonStringify(audit));

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(broadened)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_SEMANTIC_CORRECTION_INVALID");
    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(fixture.draftPath, "utf8")).status).toBe("draft");
  });

  it("rejects correction review metadata that misstates the retained Qwen budget", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const review = JSON.parse(await readFile(fixture.reviewPath, "utf8"));
    review.semanticCorrection.totalQwenCompletions = 4;
    await writeFile(fixture.reviewPath, stableJsonStringify(review));

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID");
  });

  it("rejects a self-consistent corrected review above the absolute Qwen completion cap", async () => {
    const fixture = await correctionWorkspace({ originalRepairCount: 2 });
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const review = JSON.parse(await readFile(fixture.reviewPath, "utf8"));
    review.contractRepair = {
      schemaVersion: 1,
      repairJobIds: ["qwen-forged-extra-repair"],
      failureSignatures: ["exerciseChecks[0].order:mismatch"]
    };
    review.semanticCorrection.totalQwenCompletions = 5;
    await writeFile(fixture.reviewPath, stableJsonStringify(review));

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_REVIEW_INVALID");
  });

  it("rejects a preserved candidate whose exercise name was stale before correction", async () => {
    const fixture = await correctionWorkspace();
    const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    manifest.entries[1].exerciseName = "Stale preserved exercise name";
    await writeFile(fixture.manifestPath, stableJsonStringify(manifest));
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_CANDIDATE_INVALID");
  });

  it("rejects a byte-identical manifest supplied through a noncanonical filename", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const canonicalManifestBefore = await readFile(fixture.manifestPath);
    const duplicateManifestPath = join(dirname(fixture.manifestPath), "manifest-copy.json");
    await writeFile(duplicateManifestPath, canonicalManifestBefore);

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: duplicateManifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_MANIFEST_INVALID");

    expect(await readFile(fixture.manifestPath)).toEqual(canonicalManifestBefore);
    expect(await readFile(join(dirname(fixture.manifestPath), "1-1.png"))).toEqual(PNG_BYTES);
  });

  it("rejects a pending fourth-capture manifest not bound to the accepted correction", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const inputBytes = await readFile(correctedInputPath);
    const draftBytes = await readFile(fixture.draftPath);
    const reviewBytes = await readFile(fixture.reviewPath);
    const review = JSON.parse(reviewBytes);
    const manifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    Object.assign(manifest, {
      captureManifestVersion: 4,
      inputPath: `private-inputs/captured-frame-semantic-corrections/${candidate.id}/corrected-input.md`,
      inputSha256: sha256(inputBytes),
      draftSha256: sha256(draftBytes),
      reviewSha256: sha256(reviewBytes),
      semanticCorrection: {
        schemaVersion: 1,
        kind: "captured_frame_semantic_correction",
        target: "1-1",
        auditPath: review.semanticCorrection.auditPath,
        auditSha256: "0".repeat(64),
        originalManifestSha256: "a".repeat(64),
        originalCandidateArchivePath:
          `private-inputs/captured-frame-semantic-corrections/${candidate.id}/original-candidate.png`,
        reboundAt: "2026-09-02T08:31:00.000Z",
        captureRemaining: true,
        captureStatus: "pending",
        captureInvocation: null
      }
    });
    await writeFile(fixture.manifestPath, stableJsonStringify(manifest));
    let captureCalls = 0;

    await expect(captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:32:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async () => { captureCalls += 1; }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_MANIFEST_BINDING_MISMATCH");
    expect(captureCalls).toBe(0);
  });

  it("restores exact bytes when post-commit rebind verification fails", async () => {
    const { fixture, correctionPath, correctedInputPath } =
      await acceptedCorrectionWorkspace();
    const manifestBefore = await readFile(fixture.manifestPath);
    const candidatePath = join(dirname(fixture.manifestPath), "1-1.png");
    const candidateBefore = await readFile(candidatePath);
    const archivePath = join(await realpath(dirname(correctionPath)), "original-candidate.png");
    rebindRollbackFailure.archivePath = archivePath;
    rebindRollbackFailure.failArchiveVerificationRead = true;

    try {
      await expect(rebindCapturedFrameSemanticCorrection({
        rootDir: fixture.rootDir,
        correctionPath,
        inputPath: correctedInputPath,
        draftPath: fixture.draftPath,
        reviewPath: fixture.reviewPath,
        manifestPath: fixture.manifestPath,
        reboundAt: "2026-09-02T08:31:00.000Z"
      })).rejects.toThrow("simulated archive verification read failure");
    } finally {
      rebindRollbackFailure.archivePath = null;
      rebindRollbackFailure.failArchiveVerificationRead = false;
    }

    expect(await readFile(fixture.manifestPath)).toEqual(manifestBefore);
    expect(await readFile(candidatePath)).toEqual(candidateBefore);
    await expect(access(archivePath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("reports a verified rebind rollback failure and restores the candidate independently", async () => {
    const { fixture, correctionPath, correctedInputPath } =
      await acceptedCorrectionWorkspace();
    const manifestBefore = await readFile(fixture.manifestPath);
    const candidatePath = join(dirname(fixture.manifestPath), "1-1.png");
    const candidateBefore = await readFile(candidatePath);
    const archivePath = join(await realpath(dirname(correctionPath)), "original-candidate.png");
    rebindRollbackFailure.archivePath = archivePath;
    rebindRollbackFailure.manifestPath = await realpath(fixture.manifestPath);
    rebindRollbackFailure.failArchiveVerificationRead = true;
    rebindRollbackFailure.skipManifestRestoreWrite = true;

    try {
      await expect(rebindCapturedFrameSemanticCorrection({
        rootDir: fixture.rootDir,
        correctionPath,
        inputPath: correctedInputPath,
        draftPath: fixture.draftPath,
        reviewPath: fixture.reviewPath,
        manifestPath: fixture.manifestPath,
        reboundAt: "2026-09-02T08:31:00.000Z"
      })).rejects.toThrow(
        "CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_ROLLBACK_FAILED"
      );
    } finally {
      rebindRollbackFailure.archivePath = null;
      rebindRollbackFailure.manifestPath = null;
      rebindRollbackFailure.failArchiveVerificationRead = false;
      rebindRollbackFailure.skipManifestRestoreWrite = false;
    }

    expect(await readFile(candidatePath)).toEqual(candidateBefore);
    await expect(access(archivePath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(fixture.manifestPath)).not.toEqual(manifestBefore);
  });

  it("closes the target-only fourth invocation when frame capture fails", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    await rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    });

    await expect(captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:32:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async () => {
        throw new Error("CAPTURE_PROVIDER_FAILED");
      }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_PARTIAL");
    const failedManifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    expect(failedManifest).toMatchObject({
      captureManifestVersion: 4,
      invocationCount: 4,
      semanticCorrection: {
        captureRemaining: false,
        captureStatus: "failed",
        captureInvocation: 4
      }
    });

    let retryCalls = 0;
    await expect(captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:33:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async () => { retryCalls += 1; }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_LIMIT_REACHED");
    expect(retryCalls).toBe(0);
  });

  it("rebinds unchanged media and permits exactly one target-only fourth capture", async () => {
    const fixture = await correctionWorkspace();
    const prepared = await prepareCapturedFrameSemanticCorrection({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      correctedAt: "2026-09-02T08:20:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath, "utf8"));
    const correctedInputPath = join(fixture.rootDir, prepared.correctedInputRelativePath);
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: correctedInputPath,
      semanticCorrectionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-09-02T08:30:00.000Z"
    });
    const unaffectedPath = join(
      fixture.rootDir,
      "private-inputs",
      "exercise-media-candidates",
      fixture.routine.id,
      "1-2.png"
    );
    const unaffectedBefore = await readFile(unaffectedPath);

    const rebound = await rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:31:00.000Z"
    });
    const reboundManifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    expect(rebound).toMatchObject({ target: "1-1", preserved: 1, invocationCount: 3 });
    expect(reboundManifest).toMatchObject({
      captureManifestVersion: 4,
      invocationCount: 3,
      semanticCorrection: {
        kind: "captured_frame_semantic_correction",
        target: "1-1",
        captureRemaining: true
      }
    });
    expect(reboundManifest.entries.map(({ target }) => target)).toEqual(["1-2"]);
    expect(await readFile(unaffectedPath)).toEqual(unaffectedBefore);
    expect(await readFile(join(
      fixture.rootDir,
      "private-inputs",
      "captured-frame-semantic-corrections",
      fixture.routine.id,
      "original-candidate.png"
    ))).toEqual(PNG_BYTES);
    await expect(access(join(
      fixture.rootDir,
      "private-inputs",
      "exercise-media-candidates",
      fixture.routine.id,
      "1-1.png"
    ))).rejects.toMatchObject({ code: "ENOENT" });

    let broadCaptureCalls = 0;
    await expect(captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:32:00.000Z",
      captureFrame: async () => { broadCaptureCalls += 1; }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_CORRECTION_TARGET_REQUIRED");
    expect(broadCaptureCalls).toBe(0);

    const replacementBytes = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from("corrected-target-fourth-capture")
    ]);
    const captured = await captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:33:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async (target) => ({
        pngBytes: replacementBytes,
        sha256: sha256(replacementBytes),
        videoId: target.videoId,
        reportedSeconds: target.requestedSeconds,
        width: target.expectedWidth,
        height: target.expectedHeight,
        decodedVideoWidth: target.expectedWidth,
        decodedVideoHeight: target.expectedHeight,
        lumaMean: 60,
        lumaStandardDeviation: 25,
        playerState: "paused"
      })
    });
    const completedManifest = JSON.parse(await readFile(fixture.manifestPath, "utf8"));
    expect(captured).toMatchObject({ status: "completed", captured: 1, failed: 0 });
    expect(completedManifest).toMatchObject({
      captureManifestVersion: 4,
      invocationCount: 4,
      semanticCorrection: {
        target: "1-1",
        captureRemaining: false,
        captureStatus: "completed",
        captureInvocation: 4
      }
    });
    expect(completedManifest.entries.map(({ target }) => target)).toEqual(["1-1", "1-2"]);
    expect(completedManifest.entries[0].exerciseName)
      .toBe("Seated single-arm high-cable pulldown");
    expect(await readFile(unaffectedPath)).toEqual(unaffectedBefore);

    let fifthCaptureCalls = 0;
    await expect(captureExerciseMediaCandidates({
      rootDir: fixture.rootDir,
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:semantic-correction-capture:test",
      capturedAt: "2026-09-02T08:34:00.000Z",
      replaceTargets: ["1-1"],
      captureFrame: async () => { fifthCaptureCalls += 1; }
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_LIMIT_REACHED");
    expect(fifthCaptureCalls).toBe(0);

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: fixture.rootDir,
      correctionPath: join(fixture.rootDir, prepared.correctionRelativePath),
      inputPath: correctedInputPath,
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T08:35:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REBIND_LIMIT_REACHED");
  });

  it("repairs one unaccepted correction and preserves its rejected audit trail", async () => {
    const workspace = await rejectedCorrectionWorkspace();
    const correctionBefore = await readFile(workspace.correctionPath);
    const correctedInputBefore = await readFile(workspace.correctedInputPath);
    const correctedDraftBefore = await readFile(workspace.fixture.draftPath);
    const rejectedWrapperBytes = Buffer.from(stableJsonStringify(workspace.rejectedWrapper));

    const result = await repairCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      manifestPath: workspace.fixture.manifestPath,
      draftPath: workspace.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(workspace.rejectedWrapper),
      requestText: JSON.stringify(workspace.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    });

    const audit = JSON.parse(await readFile(workspace.correctionPath, "utf8"));
    const repairedInput = await readFile(workspace.correctedInputPath);
    const repairedDraft = JSON.parse(await readFile(workspace.fixture.draftPath, "utf8"));
    expect(result).toMatchObject({
      target: "1-1",
      correctedInputRelativePath:
        "private-inputs/captured-frame-semantic-corrections/semantic-correction-routine/corrected-input.md",
      correctionRelativePath:
        "private-inputs/captured-frame-semantic-corrections/semantic-correction-routine/correction.json",
      rejectedReviewJobId: "qwen-rejected-correction-review"
    });
    expect(repairedInput.toString()).toContain(
      "Exercise 1: Seated single-arm high-cable pulldown."
    );
    expect(repairedInput.toString()).toContain(
      "00:10-00:40 The participant sits facing the high cable."
    );
    expect(repairedInput.toString()).not.toContain("Half-kneeling cable pulldown");
    expect(repairedDraft).toMatchObject({
      status: "draft",
      review: null,
      provenance: { inputSha256: sha256(repairedInput) }
    });
    expect(repairedDraft.blocks[0].exercises[0]).toEqual(
      workspace.candidate.blocks[0].exercises[0]
    );
    const repairBase = dirname(workspace.correctionPath);
    expect(await readFile(join(repairBase, "initial-correction.json"))).toEqual(correctionBefore);
    expect(await readFile(join(repairBase, "initial-corrected-input.md")))
      .toEqual(correctedInputBefore);
    expect(await readFile(join(repairBase, "initial-corrected-draft.json")))
      .toEqual(correctedDraftBefore);
    expect(await readFile(join(repairBase, "rejected-review.json")))
      .toEqual(rejectedWrapperBytes);
    expect(audit.repair).toMatchObject({
      schemaVersion: 1,
      rejectedReviewJobId: "qwen-rejected-correction-review",
      qwenCompletionCount: 1
    });
    expect(audit.repair.initialCorrectionSha256).toBe(sha256(correctionBefore));
    expect(audit.repair.rejectedReviewSha256).toBe(sha256(rejectedWrapperBytes));
    expect(audit.corrected.inputSha256).toBe(sha256(repairedInput));
  });

  it("rejects an ineligible correction review before writing repair artifacts", async () => {
    const workspace = await rejectedCorrectionWorkspace();
    const broader = structuredClone(workspace.rejectedWrapper);
    const result = JSON.parse(broader.rawOutput);
    result.checks.safety = "unsupported";
    broader.rawOutput = JSON.stringify(result);
    const before = await Promise.all([
      readFile(workspace.correctionPath),
      readFile(workspace.correctedInputPath),
      readFile(workspace.fixture.draftPath),
      readFile(workspace.fixture.manifestPath)
    ]);

    await expect(repairCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      manifestPath: workspace.fixture.manifestPath,
      draftPath: workspace.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(broader),
      requestText: JSON.stringify(workspace.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_REVIEW_INELIGIBLE");

    const after = await Promise.all([
      readFile(workspace.correctionPath),
      readFile(workspace.correctedInputPath),
      readFile(workspace.fixture.draftPath),
      readFile(workspace.fixture.manifestPath)
    ]);
    expect(after).toEqual(before);
    await expect(access(join(dirname(workspace.correctionPath), "rejected-review.json")))
      .rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects a wider repair and a second repair without changing saved bytes", async () => {
    const wider = await rejectedCorrectionWorkspace();
    wider.repairRequest.evidenceReplacement.after += "\nUnrelated new observation.";
    const beforeWider = await Promise.all([
      readFile(wider.correctionPath),
      readFile(wider.correctedInputPath),
      readFile(wider.fixture.draftPath)
    ]);
    await expect(repairCapturedFrameSemanticCorrection({
      rootDir: wider.fixture.rootDir,
      correctionPath: wider.correctionPath,
      manifestPath: wider.fixture.manifestPath,
      draftPath: wider.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(wider.rejectedWrapper),
      requestText: JSON.stringify(wider.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    })).rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_SCOPE_INVALID");
    expect(await Promise.all([
      readFile(wider.correctionPath),
      readFile(wider.correctedInputPath),
      readFile(wider.fixture.draftPath)
    ])).toEqual(beforeWider);

    const repeated = await rejectedCorrectionWorkspace();
    const options = {
      rootDir: repeated.fixture.rootDir,
      correctionPath: repeated.correctionPath,
      manifestPath: repeated.fixture.manifestPath,
      draftPath: repeated.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(repeated.rejectedWrapper),
      requestText: JSON.stringify(repeated.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    };
    await repairCapturedFrameSemanticCorrection(options);
    const beforeRepeated = await Promise.all([
      readFile(repeated.correctionPath),
      readFile(repeated.correctedInputPath),
      readFile(repeated.fixture.draftPath)
    ]);
    await expect(repairCapturedFrameSemanticCorrection(options))
      .rejects.toThrow("CAPTURED_FRAME_SEMANTIC_CORRECTION_REPAIR_LIMIT_REACHED");
    expect(await Promise.all([
      readFile(repeated.correctionPath),
      readFile(repeated.correctedInputPath),
      readFile(repeated.fixture.draftPath)
    ])).toEqual(beforeRepeated);
  });

  it("counts the rejected correction review when accepting the repaired pair", async () => {
    const workspace = await rejectedCorrectionWorkspace();
    await repairCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      manifestPath: workspace.fixture.manifestPath,
      draftPath: workspace.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(workspace.rejectedWrapper),
      requestText: JSON.stringify(workspace.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(workspace.fixture.draftPath, "utf8"));

    await expect(acceptQwenReview({
      rootDir: workspace.fixture.rootDir,
      draftPath: workspace.fixture.draftPath,
      inputPath: workspace.correctedInputPath,
      semanticCorrectionPath: workspace.correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate, {
        jobId: "qwen-rejected-correction-review"
      })),
      reviewedAt: "2026-09-02T09:10:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_SEMANTIC_CORRECTION_JOB_REUSED");

    const accepted = await acceptQwenReview({
      rootDir: workspace.fixture.rootDir,
      draftPath: workspace.fixture.draftPath,
      inputPath: workspace.correctedInputPath,
      semanticCorrectionPath: workspace.correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate, {
        jobId: "qwen-repaired-correction-review"
      })),
      reviewedAt: "2026-09-02T09:10:00.000Z"
    });
    const review = JSON.parse(await readFile(
      join(workspace.fixture.rootDir, accepted.reviewRelativePath),
      "utf8"
    ));
    expect(review.semanticCorrection).toMatchObject({
      schemaVersion: 1,
      target: "1-1",
      originalReviewJobId: "qwen-original-review",
      totalQwenCompletions: 3
    });
    expect(review.jobId).toBe("qwen-repaired-correction-review");
  });

  it("keeps the absolute four-completion ceiling after a rejected correction review", async () => {
    const workspace = await rejectedCorrectionWorkspace({ originalRepairCount: 2 });
    await repairCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      manifestPath: workspace.fixture.manifestPath,
      draftPath: workspace.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(workspace.rejectedWrapper),
      requestText: JSON.stringify(workspace.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(workspace.fixture.draftPath, "utf8"));

    await expect(acceptQwenReview({
      rootDir: workspace.fixture.rootDir,
      draftPath: workspace.fixture.draftPath,
      inputPath: workspace.correctedInputPath,
      semanticCorrectionPath: workspace.correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate, {
        jobId: "qwen-repaired-correction-review"
      })),
      reviewedAt: "2026-09-02T09:10:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_COMPLETION_LIMIT");
    await expect(access(workspace.fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(workspace.fixture.draftPath, "utf8")))
      .toMatchObject({ status: "draft", review: null });
  });

  it("rebinds a repaired approval while preserving every unaffected candidate", async () => {
    const workspace = await rejectedCorrectionWorkspace();
    await repairCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      manifestPath: workspace.fixture.manifestPath,
      draftPath: workspace.fixture.draftPath,
      rejectedWrapperText: JSON.stringify(workspace.rejectedWrapper),
      requestText: JSON.stringify(workspace.repairRequest),
      repairedAt: "2026-09-02T09:00:00.000Z"
    });
    const candidate = JSON.parse(await readFile(workspace.fixture.draftPath, "utf8"));
    await acceptQwenReview({
      rootDir: workspace.fixture.rootDir,
      draftPath: workspace.fixture.draftPath,
      inputPath: workspace.correctedInputPath,
      semanticCorrectionPath: workspace.correctionPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate, {
        jobId: "qwen-repaired-correction-review"
      })),
      reviewedAt: "2026-09-02T09:10:00.000Z"
    });
    const unaffectedPath = join(dirname(workspace.fixture.manifestPath), "1-2.png");
    const unaffectedBefore = await readFile(unaffectedPath);

    await expect(rebindCapturedFrameSemanticCorrection({
      rootDir: workspace.fixture.rootDir,
      correctionPath: workspace.correctionPath,
      inputPath: workspace.correctedInputPath,
      draftPath: workspace.fixture.draftPath,
      reviewPath: workspace.fixture.reviewPath,
      manifestPath: workspace.fixture.manifestPath,
      reboundAt: "2026-09-02T09:20:00.000Z"
    })).resolves.toMatchObject({ target: "1-1", preserved: 1, invocationCount: 3 });
    const manifest = JSON.parse(await readFile(workspace.fixture.manifestPath, "utf8"));
    expect(manifest).toMatchObject({
      captureManifestVersion: 4,
      invocationCount: 3,
      semanticCorrection: {
        target: "1-1",
        captureRemaining: true,
        captureStatus: "pending"
      }
    });
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-2"]);
    expect(await readFile(unaffectedPath)).toEqual(unaffectedBefore);
  });
});
