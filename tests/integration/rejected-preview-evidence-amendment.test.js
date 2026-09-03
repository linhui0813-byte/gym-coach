import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { acceptQwenReview } from "../../scripts/lib/content-pipeline.mjs";
import { replaceHuiSuppliedCandidates } from "../../scripts/lib/hui-media-replacement.mjs";
import { captureExerciseMediaCandidates } from "../../scripts/lib/exercise-media-capture.mjs";
import { preparePrepublishPreview } from "../../scripts/lib/prepublish-preview.mjs";
import { stableJsonStringify } from "../../scripts/lib/routine-data.mjs";
import { routineFixture, VIDEO_ID } from "../helpers/routine-fixtures.js";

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
const PNGS = [1, 2, 3, 4, 5].map((number) => Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from(`amendment-frame-${number}`)
]));

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function pngWithDimensions(width, height, label) {
  const header = Buffer.alloc(24);
  PNGS[0].subarray(0, 8).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "ascii");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return Buffer.concat([header, Buffer.from(label)]);
}

function exercise(order, name, startSeconds, endSeconds, { perSide = false } = {}) {
  return {
    order,
    name,
    aliases: [],
    prescription: {
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide
    },
    restAfterSeconds: null,
    notes: `${name} fixture notes.`,
    evidence: { startSeconds, endSeconds, confidence: "high" }
  };
}

function approvingResult(candidate) {
  return {
    reviewSchemaVersion: 2,
    verdict: "approve",
    summary: "The amended observation supports all five exercises.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: candidate.blocks[0].exercises.map((item) => ({
      name: item.name,
      status: "supported",
      evidenceRef: `${item.evidence.startSeconds}-${item.evidence.endSeconds}`,
      note: "Supported by the amended observation."
    })),
    blockedReasons: []
  };
}

function qwenWrapper(candidate, inputTarget, jobId = "qwen-amendment-fourth-review") {
  return {
    jobId,
    status: "completed",
    rawOutput: JSON.stringify(approvingResult(candidate)),
    attempts: [{
      attempt: 1,
      purpose: "review",
      outcome: "completed",
      toolBoundaryVerified: true,
      toolCalls: [
        { name: "read_file", path: inputTarget },
        { name: "read_file", path: `data/drafts/${VIDEO_ID}--${candidate.id}.json` }
      ]
    }],
    targetsVerified: true
  };
}

function requestFor({ inputText, previewDigest }) {
  const fourthBefore = [
    "4. **Standing single-arm high-cable pulldown**",
    "   - Demonstrated at approximately 18:19-19:59.",
    "   - The participant stands facing the cable and pulls one handle down."
  ].join("\n");
  const fourthAfter = [
    "4. **Seated single-arm high-cable pulldown**",
    "   - Demonstrated at approximately 18:19-19:59.",
    "   - The participant sits facing the cable and pulls one handle down."
  ].join("\n");
  const structureBefore =
    "- Approximately 20:19-36:09 is posing and discussion rather than another resistance exercise.";
  const structureAfter = [
    "- Approximately 20:19-21:48 is posing and discussion between exercises.",
    "- Approximately 25:09-36:09 is posing and discussion rather than another resistance exercise."
  ].join("\n");
  expect(inputText).toContain(fourthBefore);
  return {
    amendmentSchemaVersion: 1,
    authorizationRef: "publish-routine:preview-amendment:test",
    rejectedPreviewDigest: previewDigest,
    observation: {
      authorizationRef: "publish-routine:second-observation:test",
      observedBy: "cto through Ego Browser",
      observedAt: "2026-09-02T14:30:00.000Z",
      taskSpaceId: "6",
      authorizedStartSeconds: 1309,
      coverageEndSeconds: 2169.241,
      videoDurationSeconds: 2169.241,
      ended: true,
      screenshots: "transient_not_persisted"
    },
    targetFour: {
      target: "1-4",
      evidenceReplacement: { before: fourthBefore, after: fourthAfter },
      exercise: {
        name: "Seated single-arm high-cable pulldown",
        notes: "Sit facing the cable and pull one handle from overhead toward the side of the torso.",
        perSide: true
      }
    },
    targetFive: {
      target: "1-5",
      evidenceAppend: [
        "5. **Standing bent-over low-cable rope row**",
        "   - Working set at approximately 21:49-22:02, with coaching and demonstrations through approximately 25:08.",
        "   - The participant stands bent over facing a low cable and rows the rope toward the torso.",
        "   - No target sets or repetitions are stated or displayed."
      ].join("\n"),
      exercise: {
        order: 5,
        name: "Standing bent-over low-cable rope row",
        aliases: [],
        prescription: {
          mode: "source_only",
          value: null,
          unit: null,
          sets: null,
          perSide: false
        },
        restAfterSeconds: null,
        notes: "Stand bent over facing a low cable and row the rope toward the torso.",
        evidence: { startSeconds: 1309, endSeconds: 1508, confidence: "high" }
      }
    },
    structureReplacement: { before: structureBefore, after: structureAfter },
    countReplacement: {
      before: "No target values are supplied for the four ordered exercises.",
      after: "No target values are supplied for the five ordered exercises."
    }
  };
}

async function amendmentImplementation() {
  try {
    return await import("../../scripts/lib/rejected-preview-evidence-amendment.mjs");
  } catch {
    throw new Error("REJECTED_PREVIEW_EVIDENCE_AMENDMENT_NOT_IMPLEMENTED");
  }
}

async function amendmentWorkspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-preview-amendment-"));
  const routineId = "rejected-preview-amendment-routine";
  const correctionBase = `private-inputs/captured-frame-semantic-corrections/${routineId}`;
  const inputRelativePath = `${correctionBase}/corrected-input.md`;
  const draftRelativePath = `data/drafts/${VIDEO_ID}--${routineId}.json`;
  const reviewRelativePath = `data/reviews/${VIDEO_ID}--${routineId}.json`;
  const candidateBase = `private-inputs/exercise-media-candidates/${routineId}`;
  const manifestRelativePath = `${candidateBase}/manifest.json`;
  const previewBase = `private-inputs/prepublish-previews/${routineId}`;
  const previewRelativePath = `${previewBase}/manifest.json`;
  const inputText = [
    "# Manual observation",
    "",
    `- Video ID: ${VIDEO_ID}`,
    "- Observer: cto through Ego Browser",
    "- Coverage: Start-to-finish playback completed from 00:00 through 36:09 (2169.241 seconds).",
    "",
    "## Ordered factual observations",
    "",
    "1. **Straight-arm pulldown**",
    "2. **Wide-grip pulldown**",
    "3. **Chest-supported row**",
    "4. **Standing single-arm high-cable pulldown**",
    "   - Demonstrated at approximately 18:19-19:59.",
    "   - The participant stands facing the cable and pulls one handle down.",
    "",
    "## Structure and prescription limits",
    "",
    "- Approximately 20:19-36:09 is posing and discussion rather than another resistance exercise.",
    "- No target values are supplied for the four ordered exercises.",
    ""
  ].join("\n");
  const inputBytes = Buffer.from(inputText);
  const names = [
    "Straight-arm pulldown",
    "Wide-grip pulldown",
    "Chest-supported row",
    "Standing single-arm high-cable pulldown"
  ];
  const routine = routineFixture({
    id: routineId,
    status: "reviewed",
    contentAuthority: { mode: "source_evidenced" },
    provenance: {
      inputType: "manual_observation",
      inputSha256: sha256(inputBytes),
      extractorVersion: "routine-extractor-v1",
      extractedAt: "2026-09-02T13:00:00.000Z",
      warnings: ["No target values are stated for all four exercises."]
    },
    blocks: [{
      order: 1,
      name: "Observed back workout",
      phase: "main",
      format: "other",
      repeatCount: null,
      durationSeconds: null,
      restBetweenRoundsSeconds: null,
      formatConfig: {
        kind: "other",
        description: "Four exercises appear sequentially in the observed order."
      },
      exercises: names.map((name, index) => exercise(
        index + 1,
        name,
        100 + index * 100,
        180 + index * 100,
        { perSide: index === 3 }
      ))
    }],
    review: {
      reviewedBy: "Qwen through cc-suite",
      reviewedAt: "2026-09-02T14:00:00.000Z",
      reviewKind: "source_evidence",
      sourceMatch: "verified",
      availabilityWarningAcknowledged: false,
      notes: "Third Qwen review approved."
    }
  });
  routine.blocks[0].exercises[3].evidence = {
    startSeconds: 1099,
    endSeconds: 1199,
    confidence: "high"
  };
  const draftBytes = Buffer.from(stableJsonStringify(routine));
  const originalReview = { jobId: "qwen-original-review", verdict: "approve" };
  const originalReviewBytes = Buffer.from(stableJsonStringify(originalReview));
  const rejectedRawOutput = JSON.stringify({ verdict: "reject" });
  const rejectedWrapper = {
    jobId: "qwen-rejected-correction",
    status: "completed",
    rawOutput: rejectedRawOutput,
    targetsVerified: true
  };
  const rejectedWrapperBytes = Buffer.from(stableJsonStringify(rejectedWrapper));

  const paths = [
    join(rootDir, correctionBase),
    join(rootDir, "data", "drafts"),
    join(rootDir, "data", "reviews"),
    join(rootDir, candidateBase),
    join(rootDir, previewBase)
  ];
  await Promise.all(paths.map((path) => mkdir(path, { recursive: true })));
  await writeFile(join(rootDir, inputRelativePath), inputBytes);
  await writeFile(join(rootDir, draftRelativePath), draftBytes);
  await writeFile(join(rootDir, correctionBase, "original-review.json"), originalReviewBytes);
  await writeFile(join(rootDir, correctionBase, "rejected-review.json"), rejectedWrapperBytes);
  const correction = {
    correctionSchemaVersion: 1,
    correctionKind: "captured_frame_semantic_correction",
    authorizationRef: "publish-routine:semantic-correction:test",
    routineId,
    videoId: VIDEO_ID,
    target: "1-4",
    original: {
      reviewJobId: originalReview.jobId,
      reviewArchivePath: `${correctionBase}/original-review.json`,
      reviewSha256: sha256(originalReviewBytes),
      qwenCompletionCount: 1
    },
    corrected: {
      inputPath: inputRelativePath,
      inputSha256: sha256(inputBytes),
      draftPath: draftRelativePath
    },
    repair: {
      schemaVersion: 1,
      rejectedReviewJobId: rejectedWrapper.jobId,
      rejectedReviewPath: `${correctionBase}/rejected-review.json`,
      rejectedReviewSha256: sha256(rejectedWrapperBytes),
      rejectedReviewResultSha256: sha256(Buffer.from(stableJsonStringify(
        JSON.parse(rejectedRawOutput)
      ))),
      qwenCompletionCount: 1
    }
  };
  const correctionRelativePath = `${correctionBase}/correction.json`;
  const correctionBytes = Buffer.from(stableJsonStringify(correction));
  await writeFile(join(rootDir, correctionRelativePath), correctionBytes);
  const review = {
    reviewSchemaVersion: 2,
    jobId: "qwen-third-review",
    reviewer: "qwen-through-cc-suite",
    verdict: "approve",
    reviewedAt: routine.review.reviewedAt,
    routineId,
    videoId: VIDEO_ID,
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    extractedDraftSha256: "a".repeat(64),
    reviewedDraftSha256: sha256(draftBytes),
    summary: "Third review approved.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: routine.blocks[0].exercises.map((item) => ({
      name: item.name,
      status: "supported",
      evidenceRef: "fixture",
      note: "Supported."
    })),
    blockedReasons: [],
    semanticCorrection: {
      schemaVersion: 1,
      kind: "captured_frame_semantic_correction",
      auditPath: correctionRelativePath,
      auditSha256: sha256(correctionBytes),
      target: "1-4",
      originalReviewJobId: originalReview.jobId,
      totalQwenCompletions: 3
    }
  };
  const reviewBytes = Buffer.from(stableJsonStringify(review));
  await writeFile(join(rootDir, reviewRelativePath), reviewBytes);
  const entries = routine.blocks[0].exercises.map((item, index) => {
    const target = `1-${item.order}`;
    const candidatePath = `${candidateBase}/${target}.png`;
    return {
      target,
      blockOrder: 1,
      exerciseOrder: item.order,
      exerciseName: item.name,
      evidenceStartSeconds: item.evidence.startSeconds,
      evidenceEndSeconds: item.evidence.endSeconds,
      requestedSeconds: item.evidence.startSeconds + 2,
      reportedSeconds: item.evidence.startSeconds + 2,
      timestampSource: "derived",
      candidatePath,
      sha256: sha256(PNGS[index]),
      width: 1920,
      height: 1080,
      decodedVideoWidth: 1920,
      decodedVideoHeight: 1080,
      lumaMean: 50,
      lumaStandardDeviation: 20
    };
  });
  await Promise.all(entries.map((entry, index) =>
    writeFile(join(rootDir, entry.candidatePath), PNGS[index])
  ));
  const manifest = {
    captureManifestVersion: 4,
    captureVersion: "exercise-media-capture-v3",
    routineId,
    videoId: VIDEO_ID,
    authorizationRef: "publish-routine:media:test",
    capturedAt: "2026-09-02T14:05:00.000Z",
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    invocationCount: 4,
    semanticCorrection: {
      schemaVersion: 1,
      kind: "captured_frame_semantic_correction",
      target: "1-4",
      auditPath: correctionRelativePath,
      auditSha256: sha256(correctionBytes),
      originalManifestSha256: "b".repeat(64),
      originalCandidateArchivePath: `${correctionBase}/original-candidate.png`,
      reboundAt: "2026-09-02T14:03:00.000Z",
      captureRemaining: false,
      captureStatus: "completed",
      captureInvocation: 4
    },
    entries
  };
  const manifestBytes = Buffer.from(stableJsonStringify(manifest));
  await writeFile(join(rootDir, manifestRelativePath), manifestBytes);
  const preview = {
    prepublishManifestVersion: 1,
    state: "AWAITING_HUI_PREVIEW_APPROVAL",
    routineId,
    videoId: VIDEO_ID,
    inputPath: inputRelativePath,
    inputSha256: sha256(inputBytes),
    draftPath: draftRelativePath,
    draftSha256: sha256(draftBytes),
    reviewPath: reviewRelativePath,
    reviewSha256: sha256(reviewBytes),
    candidateManifestPath: manifestRelativePath,
    candidateManifestSha256: sha256(manifestBytes),
    compositeDigest: "c".repeat(64)
  };
  const previewBytes = Buffer.from(stableJsonStringify(preview));
  await writeFile(join(rootDir, previewRelativePath), previewBytes);
  return {
    rootDir,
    routine,
    inputText,
    inputBytes,
    draftBytes,
    reviewBytes,
    manifestBytes,
    previewBytes,
    inputPath: join(rootDir, inputRelativePath),
    draftPath: join(rootDir, draftRelativePath),
    reviewPath: join(rootDir, reviewRelativePath),
    correctionPath: join(rootDir, correctionRelativePath),
    manifestPath: join(rootDir, manifestRelativePath),
    previewPath: join(rootDir, previewRelativePath),
    request: requestFor({ inputText, previewDigest: preview.compositeDigest })
  };
}

describe("rejected-preview evidence amendment", () => {
  it.each([
    ["malformed JSON", (_request) => "not-json"],
    ["missing authorization", (request) => { request.authorizationRef = ""; }],
    ["wrong observer", (request) => { request.observation.observedBy = "someone else"; }],
    ["wrong observation start", (request) => { request.observation.authorizedStartSeconds = 1308; }],
    ["incomplete end coverage", (request) => { request.observation.coverageEndSeconds = 2100; }],
    ["video not ended", (request) => { request.observation.ended = false; }],
    ["persisted screenshots", (request) => { request.observation.screenshots = "persisted"; }],
    ["wrong fourth target", (request) => { request.targetFour.target = "1-3"; }],
    ["wrong fourth posture", (request) => { request.targetFour.exercise.name = "Standing pulldown"; }],
    ["wrong fifth target", (request) => { request.targetFive.target = "1-6"; }],
    ["invented fifth prescription", (request) => { request.targetFive.exercise.prescription.sets = 3; }],
    ["wrong fifth evidence window", (request) => { request.targetFive.exercise.evidence.endSeconds = 1507; }]
  ])("rejects an invalid request branch: %s", async (_label, mutate) => {
    const fixture = await amendmentWorkspace();
    const { prepareRejectedPreviewEvidenceAmendment } = await amendmentImplementation();
    const request = structuredClone(fixture.request);
    const replacementText = mutate(request);

    await expect(prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: replacementText ?? JSON.stringify(request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    })).rejects.toThrow("REJECTED_PREVIEW_AMENDMENT_REQUEST_INVALID");
    await expect(readFile(fixture.draftPath)).resolves.toEqual(fixture.draftBytes);
    await expect(readFile(fixture.reviewPath)).resolves.toEqual(fixture.reviewBytes);
  });

  it("prepares the exact amendment and preserves the rejected-preview chain", async () => {
    const fixture = await amendmentWorkspace();
    const { prepareRejectedPreviewEvidenceAmendment } = await amendmentImplementation();

    const prepared = await prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });

    const audit = JSON.parse(await readFile(join(fixture.rootDir, prepared.amendmentRelativePath)));
    const amendedInput = await readFile(join(fixture.rootDir, prepared.amendedInputRelativePath));
    const amendedDraftBytes = await readFile(fixture.draftPath);
    const amendedDraft = JSON.parse(amendedDraftBytes);
    expect(amendedInput.toString()).toContain("Seated single-arm high-cable pulldown");
    expect(amendedInput.toString()).toContain("Standing bent-over low-cable rope row");
    expect(amendedDraft.status).toBe("draft");
    expect(amendedDraft.review).toBeNull();
    expect(amendedDraft.blocks[0].exercises.map(({ name }) => name)).toEqual([
      "Straight-arm pulldown",
      "Wide-grip pulldown",
      "Chest-supported row",
      "Seated single-arm high-cable pulldown",
      "Standing bent-over low-cable rope row"
    ]);
    expect(amendedDraft.blocks[0].exercises[4].prescription).toMatchObject({
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide: false
    });
    expect(await readFile(join(fixture.rootDir, audit.original.inputArchivePath)))
      .toEqual(fixture.inputBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.draftArchivePath)))
      .toEqual(fixture.draftBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.reviewArchivePath)))
      .toEqual(fixture.reviewBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.mediaManifestArchivePath)))
      .toEqual(fixture.manifestBytes);
    expect(await readFile(join(fixture.rootDir, audit.original.previewManifestArchivePath)))
      .toEqual(fixture.previewBytes);
    expect(audit.observation).toMatchObject({
      authorizedStartSeconds: 1309,
      coverageEndSeconds: 2169.241,
      ended: true,
      screenshots: "transient_not_persisted"
    });
    expect(audit.qwenHistory.jobIds).toEqual([
      "qwen-original-review",
      "qwen-rejected-correction",
      "qwen-third-review"
    ]);
    expect(audit.amended.inputSha256).toBe(sha256(amendedInput));
    expect(audit.amended.draftSha256).toBe(sha256(amendedDraftBytes));
    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejects a stale preview digest without changing live bytes", async () => {
    const fixture = await amendmentWorkspace();
    const { prepareRejectedPreviewEvidenceAmendment } = await amendmentImplementation();
    fixture.request.rejectedPreviewDigest = "d".repeat(64);

    await expect(prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    })).rejects.toThrow("REJECTED_PREVIEW_AMENDMENT_PREVIEW_INVALID");

    await expect(readFile(fixture.draftPath)).resolves.toEqual(fixture.draftBytes);
    await expect(readFile(fixture.reviewPath)).resolves.toEqual(fixture.reviewBytes);
  });

  it("accepts exactly the fourth unique evidence review with no repair path", async () => {
    const fixture = await amendmentWorkspace();
    const { prepareRejectedPreviewEvidenceAmendment } = await amendmentImplementation();
    const prepared = await prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath));
    const amendmentPath = join(fixture.rootDir, prepared.amendmentRelativePath);
    const amendedInputPath = join(fixture.rootDir, prepared.amendedInputRelativePath);

    const result = await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: amendedInputPath,
      previewAmendmentPath: amendmentPath,
      wrapperText: JSON.stringify(qwenWrapper(
        candidate,
        prepared.amendedInputRelativePath
      )),
      reviewedAt: "2026-09-02T14:50:00.000Z"
    });
    const review = JSON.parse(await readFile(join(fixture.rootDir, result.reviewRelativePath)));
    expect(review.previewAmendment).toMatchObject({
      schemaVersion: 1,
      kind: "rejected_preview_evidence_amendment",
      auditPath: prepared.amendmentRelativePath,
      rejectedPreviewDigest: "c".repeat(64),
      priorQwenJobIds: [
        "qwen-original-review",
        "qwen-rejected-correction",
        "qwen-third-review"
      ],
      totalQwenCompletions: 4
    });
    expect(JSON.parse(await readFile(fixture.draftPath))).toMatchObject({
      status: "reviewed",
      review: { reviewedBy: "Qwen through cc-suite" }
    });
    expect(review).not.toHaveProperty("contractRepair");
    expect(review).not.toHaveProperty("semanticCorrection");
    expect(review).not.toHaveProperty("goalCorrection");
  });

  it("rejects reuse of a prior evidence job before writing a review", async () => {
    const fixture = await amendmentWorkspace();
    const { prepareRejectedPreviewEvidenceAmendment } = await amendmentImplementation();
    const prepared = await prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath));

    await expect(acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      previewAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(
        candidate,
        prepared.amendedInputRelativePath,
        "qwen-third-review"
      )),
      reviewedAt: "2026-09-02T14:50:00.000Z"
    })).rejects.toThrow("QWEN_REVIEW_PREVIEW_AMENDMENT_JOB_REUSED");
    await expect(access(fixture.reviewPath)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rebinds the accepted amendment while preserving targets one through three", async () => {
    const fixture = await amendmentWorkspace();
    const implementation = await amendmentImplementation();
    const prepared = await implementation.prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath));
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      previewAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate, prepared.amendedInputRelativePath)),
      reviewedAt: "2026-09-02T14:50:00.000Z"
    });
    const beforeBytes = await Promise.all([1, 2, 3].map((order) =>
      readFile(join(fixture.rootDir, `private-inputs/exercise-media-candidates/${fixture.routine.id}/1-${order}.png`))
    ));

    const rebound = await implementation.rebindRejectedPreviewEvidenceAmendment({
      rootDir: fixture.rootDir,
      amendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T14:55:00.000Z"
    });
    const manifest = JSON.parse(await readFile(fixture.manifestPath));
    expect(rebound).toMatchObject({ preserved: 3, invocationCount: 4 });
    expect(manifest.captureManifestVersion).toBe(5);
    expect(manifest.invocationCount).toBe(4);
    expect(manifest.entries.map(({ target }) => target)).toEqual(["1-1", "1-2", "1-3"]);
    expect(manifest.previewAmendment).toMatchObject({
      kind: "rejected_preview_evidence_amendment",
      suppliedTarget: "1-4",
      captureTarget: "1-5",
      captureRemaining: true,
      captureStatus: "pending",
      captureInvocation: null
    });
    expect(manifest.previewAmendment.pendingTargets.map(({ target }) => target))
      .toEqual(["1-4", "1-5"]);
    const afterBytes = await Promise.all([1, 2, 3].map((order) =>
      readFile(join(fixture.rootDir, `private-inputs/exercise-media-candidates/${fixture.routine.id}/1-${order}.png`))
    ));
    expect(afterBytes).toEqual(beforeBytes);
    await expect(access(join(
      fixture.rootDir,
      `private-inputs/exercise-media-candidates/${fixture.routine.id}/1-4.png`
    ))).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(join(
      fixture.rootDir,
      `private-inputs/rejected-preview-evidence-amendments/${fixture.routine.id}/original-target-1-4.png`
    ))).toEqual(PNGS[3]);
  });

  it("copies Hui's supplied fourth image byte-for-byte without consuming capture budget", async () => {
    const fixture = await amendmentWorkspace();
    const implementation = await amendmentImplementation();
    const prepared = await implementation.prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath));
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      previewAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate, prepared.amendedInputRelativePath)),
      reviewedAt: "2026-09-02T14:50:00.000Z"
    });
    await implementation.rebindRejectedPreviewEvidenceAmendment({
      rootDir: fixture.rootDir,
      amendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T14:55:00.000Z"
    });
    const suppliedBytes = pngWithDimensions(657, 568, "Hui supplied seated pulldown");
    const suppliedPath = join(fixture.rootDir, "hui-supplied.png");
    await writeFile(suppliedPath, suppliedBytes);

    await replaceHuiSuppliedCandidates({
      rootDir: fixture.rootDir,
      manifestPath: fixture.manifestPath,
      replacements: [{ target: "1-4", sourcePath: suppliedPath }],
      authorizationRef: "publish-routine:hui-supplied:test",
      suppliedAt: "2026-09-02T15:00:00.000Z"
    });

    const manifest = JSON.parse(await readFile(fixture.manifestPath));
    const fourth = manifest.entries.find(({ target }) => target === "1-4");
    expect(manifest.captureManifestVersion).toBe(5);
    expect(manifest.invocationCount).toBe(4);
    expect(manifest.previewAmendment.pendingTargets.map(({ target }) => target)).toEqual(["1-5"]);
    expect(fourth).toMatchObject({
      target: "1-4",
      exerciseName: "Seated single-arm high-cable pulldown",
      width: 657,
      height: 568,
      origin: {
        mode: "direct_hui_supplied",
        suppliedBy: "Hui"
      }
    });
    expect(await readFile(join(
      fixture.rootDir,
      `private-inputs/exercise-media-candidates/${fixture.routine.id}/1-4.png`
    ))).toEqual(suppliedBytes);
  });

  it("uses one target-only fifth capture and closes the route permanently", async () => {
    const fixture = await amendmentWorkspace();
    const implementation = await amendmentImplementation();
    const prepared = await implementation.prepareRejectedPreviewEvidenceAmendment({
      ...fixture,
      requestText: JSON.stringify(fixture.request),
      amendedAt: "2026-09-02T14:40:00.000Z"
    });
    const candidate = JSON.parse(await readFile(fixture.draftPath));
    await acceptQwenReview({
      rootDir: fixture.rootDir,
      draftPath: fixture.draftPath,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      previewAmendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      wrapperText: JSON.stringify(qwenWrapper(candidate, prepared.amendedInputRelativePath)),
      reviewedAt: "2026-09-02T14:50:00.000Z"
    });
    await implementation.rebindRejectedPreviewEvidenceAmendment({
      rootDir: fixture.rootDir,
      amendmentPath: join(fixture.rootDir, prepared.amendmentRelativePath),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      manifestPath: fixture.manifestPath,
      reboundAt: "2026-09-02T14:55:00.000Z"
    });
    const suppliedPath = join(fixture.rootDir, "hui-supplied.png");
    await writeFile(suppliedPath, pngWithDimensions(657, 568, "Hui supplied seated pulldown"));
    await replaceHuiSuppliedCandidates({
      rootDir: fixture.rootDir,
      manifestPath: fixture.manifestPath,
      replacements: [{ target: "1-4", sourcePath: suppliedPath }],
      authorizationRef: "publish-routine:hui-supplied:test",
      suppliedAt: "2026-09-02T15:00:00.000Z"
    });
    const captureCalls = [];
    const captureOptions = {
      rootDir: fixture.rootDir,
      routineId: fixture.routine.id,
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      permissionConfirmed: true,
      authorizationRef: "publish-routine:preview-amendment-fifth-capture:test",
      replaceTargets: ["1-5"],
      capturedAt: "2026-09-02T15:05:00.000Z",
      captureFrame: async (target) => {
        captureCalls.push(target.target);
        return {
          pngBytes: PNGS[4],
          sha256: sha256(PNGS[4]),
          videoId: VIDEO_ID,
          reportedSeconds: 1311,
          width: 1920,
          height: 1080,
          decodedVideoWidth: 1920,
          decodedVideoHeight: 1080,
          lumaMean: 50,
          lumaStandardDeviation: 20,
          playerState: "paused"
        };
      }
    };

    await captureExerciseMediaCandidates(captureOptions);
    const manifest = JSON.parse(await readFile(fixture.manifestPath));
    expect(captureCalls).toEqual(["1-5"]);
    expect(manifest.captureManifestVersion).toBe(5);
    expect(manifest.invocationCount).toBe(5);
    expect(manifest.previewAmendment).toMatchObject({
      captureRemaining: false,
      captureStatus: "completed",
      captureInvocation: 5,
      pendingTargets: []
    });
    expect(manifest.entries.map(({ target }) => target)).toEqual([
      "1-1", "1-2", "1-3", "1-4", "1-5"
    ]);
    const previewOptions = {
      rootDir: fixture.rootDir,
      projectRoot: process.cwd(),
      inputPath: join(fixture.rootDir, prepared.amendedInputRelativePath),
      draftPath: fixture.draftPath,
      reviewPath: fixture.reviewPath,
      candidateManifestPath: fixture.manifestPath
    };
    const firstPreview = await preparePrepublishPreview(previewOptions);
    const secondPreview = await preparePrepublishPreview(previewOptions);
    expect(secondPreview.compositeDigest).toBe(firstPreview.compositeDigest);
    expect(firstPreview.compositeDigest).not.toBe("c".repeat(64));
    expect(firstPreview.imageCount).toBe(5);
    await expect(captureExerciseMediaCandidates({
      ...captureOptions,
      capturedAt: "2026-09-02T15:06:00.000Z"
    })).rejects.toThrow("EXERCISE_MEDIA_CAPTURE_LIMIT_REACHED");
  });
});
