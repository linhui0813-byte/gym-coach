import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  acceptCuratorReview,
  importCuratorDraft
} from "../../scripts/lib/curator-pipeline.mjs";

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

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function workspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-curator-"));
  const specification = JSON.parse(
    await readFile("private-inputs/8lcDvhPTc8Q--curator-arm-routine-spec.json", "utf8")
  );
  const observationBytes = await readFile(
    "private-inputs/8lcDvhPTc8Q--manual-observation.md"
  );
  specification.demonstrationSource.authorizedObservationSha256 = sha256(observationBytes);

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
      muscleGroups: ["biceps", "triceps"],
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
      provenance: { inputType: "curator_spec" },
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

  it("rejects invalid source identity or observation bytes before writing a draft", async () => {
    const { rootDir, specificationPath, specification } = await workspace();
    specification.demonstrationSource.authorizedObservationSha256 = "0".repeat(64);
    await writeFile(specificationPath, `${JSON.stringify(specification, null, 2)}\n`);

    await expect(importCuratorDraft({ rootDir, specificationPath })).rejects.toThrow(
      "CURATOR_OBSERVATION_HASH_MISMATCH"
    );
    expect(await readdir(join(rootDir, "data", "drafts"))).toEqual([]);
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
