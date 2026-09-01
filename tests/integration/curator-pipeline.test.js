import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  acceptCuratorReview,
  importCuratorDraft
} from "../../scripts/lib/curator-pipeline.mjs";
import { acceptQwenReview } from "../../scripts/lib/content-pipeline.mjs";

const VIDEO_ID = "8lcDvhPTc8Q";
const ROUTINE_ID = "curator-arm-session-8lcdvhptc8q";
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

function specificationFixture(published, observationSha256) {
  let sourceSequence = 0;
  const blocks = published.blocks.map((block) => ({
    order: block.order,
    name: block.name,
    phase: block.phase,
    format: block.format,
    sets: block.formatConfig.sets,
    restBetweenSetsSeconds: block.restBetweenRoundsSeconds,
    curatorIntent: `Fixture programming intent for ${block.name}.`,
    exercises: block.exercises.map((exercise) => {
      const [sourceMovementCue, curatorNote] = exercise.notes.split(" Curator note: ");
      sourceSequence += 1;
      return {
        order: exercise.order,
        sourceSequence,
        name: exercise.name,
        sets: exercise.prescription.sets,
        repetitions: exercise.prescription.value,
        restAfterSeconds: exercise.restAfterSeconds,
        perSide: exercise.prescription.perSide,
        curatorNote,
        sourceMovementCue,
        demonstrationEvidence: structuredClone(exercise.evidence)
      };
    })
  }));
  const totalSets = blocks.reduce(
    (total, block) => total + block.exercises.reduce(
      (blockTotal, exercise) => blockTotal + exercise.sets,
      0
    ),
    0
  );

  return {
    curatorSpecVersion: 1,
    status: "proposed",
    routineId: ROUTINE_ID,
    authorship: {
      mode: "curator_authored",
      authoredBy: "cto",
      authoredAt: published.contentAuthority.authoredAt,
      requestedBy: "Hui",
      requestRef: "curator-pipeline-test",
      approvalStatus: "pending_hui_approval"
    },
    intendedAudience: {
      population: "Adults familiar with resistance training.",
      notPersonalized: true,
      notACompleteWeeklyProgram: true
    },
    publicDisclosure: published.contentAuthority.disclosure,
    programmingBasis: [{
      title: "Synthetic curator test basis",
      url: "https://example.com/curator-test-basis",
      usedFor: "Test-only authored sets, repetitions, rest, duration, and structure."
    }],
    demonstrationSource: {
      platform: "youtube",
      videoId: VIDEO_ID,
      url: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
      videoTitle: published.source.videoTitle,
      channelName: published.source.channelName,
      authorizedObservationPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
      authorizedObservationSha256: observationSha256,
      allowedClaims: ALLOWED_SOURCE_CLAIMS,
      excludedClaims: EXCLUDED_SOURCE_CLAIMS
    },
    routine: {
      title: published.title,
      summary: published.summary,
      durationMinutes: published.durationMinutes,
      durationBasis: "Curator-authored test duration; not a source-video claim.",
      difficulty: structuredClone(published.difficulty),
      workoutType: published.workoutType,
      goals: [...published.goals],
      muscleGroups: [...published.muscleGroups],
      equipment: [...published.equipment],
      sessionVolume: {
        totalSets,
        directBicepsSets: totalSets / 2,
        directTricepsSets: totalSets / 2
      },
      blocks,
      safetyDisclosure: "General fitness programming only; not personalized medical advice."
    }
  };
}

async function workspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-curator-"));
  const published = JSON.parse(
    await readFile("data/routines/curator-arm-session-8lcdvhptc8q.json", "utf8")
  );
  const observationBytes = Buffer.from(
    "Synthetic curator pipeline observation fixture.\n",
    "utf8"
  );
  const specification = specificationFixture(published, sha256(observationBytes));

  await mkdir(join(rootDir, "content"), { recursive: true });
  await mkdir(join(rootDir, "private-inputs"), { recursive: true });
  await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
  await writeFile(
    join(rootDir, "content", "sources.json"),
    JSON.stringify({
      registryVersion: 1,
      sources: [{
        platform: "youtube",
        videoId: VIDEO_ID,
        canonicalUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
        status: "approved",
        approvedBy: "Hui",
        approvedAt: "2026-08-31",
        evidenceRef: "curator-pipeline-test",
        allowMultipleRoutines: false
      }]
    })
  );
  await writeFile(
    join(rootDir, "content", "vocabularies.json"),
    JSON.stringify({
      vocabularyVersion: 1,
      workoutTypes: ["upper-body"],
      goals: ["hypertrophy"],
      muscleGroups: ["back", "biceps", "triceps"],
      equipment: ["barbell", "bench", "cable-machine"]
    })
  );
  await writeFile(
    join(rootDir, "private-inputs", `${VIDEO_ID}--manual-observation.md`),
    observationBytes
  );
  const specificationPath = join(
    rootDir,
    "private-inputs",
    `${VIDEO_ID}--curator-arm-routine-spec.json`
  );
  await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);
  return { rootDir, specificationPath, specification };
}

async function versionTwoWorkspace({ totalSetsOffset = 0 } = {}) {
  const { rootDir, specification } = await workspace();
  specification.curatorSpecVersion = 2;
  specification.routine.muscleGroups = ["back", "biceps"];
  const totalSets = specification.routine.blocks.reduce(
    (total, block) => total + block.exercises.reduce(
      (blockTotal, exercise) => blockTotal + exercise.sets,
      0
    ),
    0
  );
  specification.routine.sessionVolume = { totalSets: totalSets + totalSetsOffset };
  const specificationPath = join(
    rootDir,
    "private-inputs",
    `${VIDEO_ID}--curator-routine-spec.json`
  );
  await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);
  return { rootDir, specificationPath, specification };
}

async function sourceOnlyVersionThreeWorkspace() {
  const { rootDir, specification } = await workspace();
  const exercises = specification.routine.blocks.flatMap((block) => block.exercises)
    .map((exercise, index) => ({
      ...exercise,
      order: index + 1,
      sets: null,
      repetitions: null,
      restAfterSeconds: null,
      curatorNote: null
    }));
  specification.curatorSpecVersion = 3;
  specification.programmingBasis = [];
  specification.routine.durationMinutes = null;
  specification.routine.durationBasis = null;
  specification.routine.goals = [];
  specification.routine.sessionVolume = { totalSets: null };
  specification.routine.blocks = [{
    order: 1,
    name: "Video demonstration sequence",
    phase: "main",
    format: "other",
    sets: null,
    restBetweenSetsSeconds: null,
    curatorIntent: null,
    exercises
  }];
  const specificationPath = join(
    rootDir,
    "private-inputs",
    `${VIDEO_ID}--curator-routine-spec.json`
  );
  await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);
  return { rootDir, specificationPath, specification };
}

function reviewWrapper(routine, overrides = {}) {
  const specificationTarget = `private-inputs/${VIDEO_ID}--curator-arm-routine-spec.json`;
  const draftTarget = `data/drafts/${VIDEO_ID}--${routine.id}.json`;
  const result = {
    curatorReviewSchemaVersion: 1,
    verdict: "approve",
    summary: "The draft faithfully maps the curator specification and keeps video claims demonstration-only.",
    checks: Object.fromEntries(REVIEW_CHECKS.map((name) => [name, "supported"])),
    exerciseChecks: routine.blocks.flatMap(({ exercises }) => exercises).map(({ name }) => ({
      name,
      status: "supported",
      note: "The authored prescription and demonstration cue are mapped without source attribution."
    })),
    blockedReasons: [],
    ...overrides.result
  };
  return {
    jobId: "qwen-curator-review-test",
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [{
      attempt: 1,
      purpose: "review",
      outcome: "completed",
      toolBoundaryVerified: true,
      toolCalls: [
        { name: "read_file", path: specificationTarget },
        { name: "read_file", path: draftTarget }
      ]
    }],
    targetsVerified: true,
    ...overrides.wrapper
  };
}

describe("curator-authored routine pipeline", () => {
  it("imports the six-exercise specification deterministically without source-attributing programming", async () => {
    const { rootDir, specificationPath } = await workspace();

    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, imported.draftRelativePath);
    const draft = JSON.parse(await readFile(draftPath, "utf8"));

    expect(imported).toMatchObject({
      draftRelativePath: `data/drafts/${VIDEO_ID}--${ROUTINE_ID}.json`,
      exerciseCount: 6,
      replaced: false
    });
    expect(draft).toMatchObject({
      schemaVersion: 3,
      id: ROUTINE_ID,
      status: "draft",
      contentAuthority: {
        mode: "curator_authored",
        author: "cto",
        approvalRef: null,
        previewDigest: null
      },
      provenance: {
        inputType: "curator_spec",
        extractorVersion: "curator-import-v1",
        warnings: [
          "Sets, repetitions, rests, structure, duration, and goal are curator-authored and are not claims about the demonstration source.",
          "Intended audience: Adults familiar with resistance training. This routine is not personalized and is not a complete weekly program.",
          "Safety disclosure: General fitness programming only; not personalized medical advice."
        ]
      },
      review: null
    });
    expect(draft.blocks.flatMap(({ exercises }) => exercises)).toHaveLength(6);
    expect(draft.blocks[0].exercises[0]).toMatchObject({
      name: "Standing bilateral low-cable curl with individual handles",
      prescription: { mode: "reps", value: 15, sets: 2, unit: "reps" },
      evidence: { startSeconds: 411, endSeconds: 454 }
    });
    expect(draft.blocks[0].exercises[0].notes).toContain("Curator note:");
    expect(draft.contentAuthority.disclosure).toContain("does not prescribe");

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      `CURATOR_DRAFT_EXISTS: data/drafts/${VIDEO_ID}--${ROUTINE_ID}.json`
    );
    await expect(importCuratorDraft({ rootDir, specificationPath, replace: true }))
      .resolves.toMatchObject({ replaced: true, draftSha256: imported.draftSha256 });
  });

  it("imports a version-2 general curator specification without arm-only volume fields", async () => {
    const { rootDir, specificationPath } = await versionTwoWorkspace();

    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draft = JSON.parse(
      await readFile(join(rootDir, imported.draftRelativePath), "utf8")
    );

    expect(imported).toMatchObject({ exerciseCount: 6, replaced: false });
    expect(draft).toMatchObject({
      muscleGroups: ["back", "biceps"],
      contentAuthority: { mode: "curator_authored" },
      provenance: { inputType: "curator_spec", extractorVersion: "curator-import-v2" }
    });
  });

  it("imports a version-3 demonstration sequence without non-video prescriptions", async () => {
    const { rootDir, specificationPath } = await sourceOnlyVersionThreeWorkspace();

    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draft = JSON.parse(
      await readFile(join(rootDir, imported.draftRelativePath), "utf8")
    );

    expect(imported).toMatchObject({ exerciseCount: 6, replaced: false });
    expect(draft).toMatchObject({
      durationMinutes: null,
      goals: [],
      blocks: [{
        format: "other",
        repeatCount: null,
        restBetweenRoundsSeconds: null,
        formatConfig: {
          kind: "other",
          description: "Exercises appear in the observed video sequence; no set, round, or interval structure is prescribed."
        }
      }],
      contentAuthority: { mode: "curator_authored" },
      provenance: { inputType: "curator_spec", extractorVersion: "curator-import-v3" }
    });
    for (const exercise of draft.blocks[0].exercises) {
      expect(exercise).toMatchObject({
        prescription: {
          mode: "source_only",
          value: null,
          unit: null,
          sets: null
        },
        restAfterSeconds: null
      });
      expect(exercise.notes).not.toContain("Curator note:");
    }
    expect(draft.provenance.warnings[0]).toBe(
      "The video does not prescribe sets, repetitions, rests, routine structure, duration, or a training goal; those values remain blank."
    );
  });

  it("rejects a mismatched version-2 total before writing a draft", async () => {
    const { rootDir, specificationPath } = await versionTwoWorkspace({ totalSetsOffset: -1 });

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      "CURATOR_SPEC_INVALID: sessionVolume does not match authored exercise sets"
    );
    expect(await readdir(join(rootDir, "data", "drafts"))).toEqual([]);
  });

  it("rejects changed observation bytes before writing a draft", async () => {
    const { rootDir, specificationPath, specification } = await workspace();
    specification.demonstrationSource.authorizedObservationSha256 = "0".repeat(64);
    await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      "CURATOR_OBSERVATION_HASH_MISMATCH"
    );
    expect(await readdir(join(rootDir, "data", "drafts"))).toEqual([]);
  });

  it("rejects a demonstration source without Hui approval before writing a draft", async () => {
    const { rootDir, specificationPath } = await workspace();
    const registryPath = join(rootDir, "content", "sources.json");
    const registry = JSON.parse(await readFile(registryPath, "utf8"));
    registry.sources[0].status = "proposed";
    await writeFile(registryPath, JSON.stringify(registry));

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      `CURATOR_SOURCE_NOT_APPROVED: ${VIDEO_ID}`
    );
    expect(await readdir(join(rootDir, "data", "drafts"))).toEqual([]);
  });

  it("rejects source-evidenced authority at the curator import boundary", async () => {
    const { rootDir, specificationPath, specification } = await workspace();
    specification.authorship.mode = "source_evidenced";
    await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      "CURATOR_SPEC_INVALID"
    );
    expect(await readdir(join(rootDir, "data", "drafts"))).toEqual([]);
  });

  it("rejects a curator-authored draft at the source-evidence review boundary", async () => {
    const { rootDir, specificationPath } = await workspace();
    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, imported.draftRelativePath);
    const draftBefore = await readFile(draftPath, "utf8");

    await expect(acceptQwenReview({
      rootDir,
      draftPath,
      inputPath: specificationPath,
      wrapperText: "{}"
    })).rejects.toThrow("QWEN_REVIEW_BLOCKED: routine must use source_evidenced authority");
    expect(await readFile(draftPath, "utf8")).toBe(draftBefore);
    await expect(readdir(join(rootDir, "data", "reviews"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("accepts only an exact completed curator consistency review", async () => {
    const { rootDir, specificationPath } = await workspace();
    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, imported.draftRelativePath);
    const candidate = JSON.parse(await readFile(draftPath, "utf8"));

    const accepted = await acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(reviewWrapper(candidate)),
      reviewedAt: "2026-08-31T19:45:00+08:00"
    });
    const reviewed = JSON.parse(await readFile(draftPath, "utf8"));
    const review = JSON.parse(await readFile(join(rootDir, accepted.reviewRelativePath), "utf8"));

    expect(reviewed).toMatchObject({
      status: "reviewed",
      review: {
        reviewKind: "curator_consistency",
        sourceMatch: "demonstration_only",
        reviewedBy: "Qwen through cc-suite"
      }
    });
    expect(review).toMatchObject({
      curatorReviewSchemaVersion: 1,
      verdict: "approve",
      specificationSha256: reviewed.contentAuthority.specificationSha256,
      reviewedDraftSha256: accepted.reviewedDraftSha256
    });
  });

  it("replaces a stale curator review only when the revised draft explicitly requests it", async () => {
    const { rootDir, specificationPath, specification } = await workspace();
    const firstImport = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, firstImport.draftRelativePath);
    const firstDraft = JSON.parse(await readFile(draftPath, "utf8"));
    await acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(reviewWrapper(firstDraft))
    });

    specification.authorship.authoredAt = "2026-09-01T22:42:47+08:00";
    await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);
    await importCuratorDraft({ rootDir, specificationPath, replace: true });
    const revisedDraft = JSON.parse(await readFile(draftPath, "utf8"));
    const revisedWrapper = reviewWrapper(revisedDraft, {
      wrapper: { jobId: "qwen-curator-review-revision-test" }
    });

    await expect(acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(revisedWrapper)
    })).rejects.toThrow("CURATOR_REVIEW_EXISTS");

    await expect(acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(revisedWrapper),
      replace: true
    })).resolves.toMatchObject({
      draftRelativePath: `data/drafts/${VIDEO_ID}--${ROUTINE_ID}.json`,
      reviewRelativePath: `data/reviews/${VIDEO_ID}--${ROUTINE_ID}.json`
    });
    const review = JSON.parse(await readFile(
      join(rootDir, "data", "reviews", `${VIDEO_ID}--${ROUTINE_ID}.json`),
      "utf8"
    ));
    expect(review.jobId).toBe("qwen-curator-review-revision-test");
  });

  it("accepts a detailed non-empty Qwen summary without changing its meaning", async () => {
    const { rootDir, specificationPath } = await workspace();
    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, imported.draftRelativePath);
    const candidate = JSON.parse(await readFile(draftPath, "utf8"));
    const summary = "Detailed curator consistency evidence. ".repeat(20).trim();
    const wrapper = reviewWrapper(candidate, { result: { summary } });

    const accepted = await acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-08-31T19:45:00+08:00"
    });
    const review = JSON.parse(await readFile(join(rootDir, accepted.reviewRelativePath), "utf8"));

    expect(review.summary).toBe(summary);
  });

  it.each([
    ["wrong targets", (wrapper) => { wrapper.attempts[0].toolCalls[0].path = "private-inputs/other.json"; }],
    ["unverified targets", (wrapper) => { wrapper.targetsVerified = false; }],
    ["rejected review", (wrapper) => {
      const result = JSON.parse(wrapper.rawOutput);
      result.verdict = "reject";
      wrapper.rawOutput = JSON.stringify(result);
    }]
  ])("leaves the draft unchanged for %s", async (_label, mutate) => {
    const { rootDir, specificationPath } = await workspace();
    const imported = await importCuratorDraft({ rootDir, specificationPath });
    const draftPath = join(rootDir, imported.draftRelativePath);
    const candidateText = await readFile(draftPath, "utf8");
    const wrapper = reviewWrapper(JSON.parse(candidateText));
    mutate(wrapper);

    await expect(acceptCuratorReview({
      rootDir,
      specificationPath,
      draftPath,
      wrapperText: JSON.stringify(wrapper),
      reviewedAt: "2026-08-31T19:45:00+08:00"
    })).rejects.toThrow(/CURATOR_REVIEW_/);
    expect(await readFile(draftPath, "utf8")).toBe(candidateText);
    await expect(readdir(join(rootDir, "data", "reviews"))).rejects.toMatchObject({ code: "ENOENT" });
  });
});
