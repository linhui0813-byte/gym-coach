import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as pipeline from "../../scripts/lib/content-pipeline.mjs";
import {
  INPUT_TEXT,
  routineFixture,
  sourceRegistry,
  VIDEO_ID
} from "../helpers/routine-fixtures.js";

const writeFailure = vi.hoisted(() => ({
  draftPath: null,
  remaining: 0,
  corruptNext: false,
  exclusivePath: null,
  exclusiveCode: "EEXIST",
  exclusiveMessage: "simulated concurrent review creation"
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    writeFile: async (...args) => {
      if (
        writeFailure.draftPath === String(args[0]) &&
        args[2]?.flag === "w" &&
        writeFailure.remaining > 0
      ) {
        writeFailure.remaining -= 1;
        throw Object.assign(new Error("simulated reviewed draft write failure"), { code: "EIO" });
      }
      if (writeFailure.draftPath === String(args[0]) && writeFailure.corruptNext) {
        writeFailure.corruptNext = false;
        return actual.writeFile(args[0], "corrupted draft", args[2]);
      }
      if (writeFailure.exclusivePath === String(args[0]) && args[2]?.flag === "wx") {
        writeFailure.exclusivePath = null;
        throw Object.assign(
          new Error(writeFailure.exclusiveMessage),
          { code: writeFailure.exclusiveCode }
        );
      }


      return actual.writeFile(...args);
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

async function workspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-qwen-review-"));
  const inputPath = join(rootDir, "private-inputs", "fixture-notes.txt");
  await mkdir(join(rootDir, "content"), { recursive: true });
  await mkdir(join(rootDir, "private-inputs"), { recursive: true });
  await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
  await mkdir(join(rootDir, "data", "routines"), { recursive: true });
  await writeFile(join(rootDir, "content", "sources.json"), JSON.stringify(sourceRegistry()));
  await writeFile(
    join(rootDir, "content", "catalog-policy.json"),
    JSON.stringify({ policyVersion: 1, status: "unconfirmed", targetPublishedRoutines: null })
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
  await writeFile(inputPath, INPUT_TEXT);
  return { rootDir, inputPath };
}

function qwenWrapper(candidate, overrides = {}) {
  const inputTarget = "private-inputs/fixture-notes.txt";
  const draftTarget = `data/drafts/${VIDEO_ID}--${candidate.id}.json`;
  const result = {
    reviewSchemaVersion: 1,
    verdict: "approve",
    summary: "Every candidate field is supported by the authorized notes.",
    checks: Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
    exerciseChecks: candidate.blocks.flatMap(({ exercises }) => exercises).map(({ order, name }) => ({
      order,
      name,
      status: "supported",
      evidenceRef: "00:10-00:40",
      note: "The authorized notes support this exercise."
    })),
    blockedReasons: [],
    ...overrides.result
  };

  return {
    jobId: "qwen-review-test-job",
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [
      {
        attempt: 1,
        purpose: "review",
        outcome: "completed",
        toolBoundaryVerified: true,
        toolCalls: [
          { name: "read_file", path: inputTarget },
          { name: "read_file", path: draftTarget }
        ]
      }
    ],
    targetsVerified: true,
    ...overrides.wrapper
  };
}

function qwenV2Wrapper(candidate, overrides = {}) {
  const wrapper = qwenWrapper(candidate);
  const result = JSON.parse(wrapper.rawOutput);
  result.reviewSchemaVersion = 2;
  result.exerciseChecks = result.exerciseChecks.map(({ order: _order, ...check }) => check);
  Object.assign(result, overrides.result);
  return {
    ...wrapper,
    rawOutput: JSON.stringify(result),
    ...overrides.wrapper
  };
}

function promptOnlyRepairWrapper(result, jobId = "qwen-contract-repair-test-job") {
  return {
    jobId,
    status: "completed",
    rawOutput: JSON.stringify(result),
    attempts: [
      {
        attempt: 1,
        purpose: "review",
        outcome: "completed",
        advertisedTools: [],
        toolBoundaryVerified: true,
        toolCalls: []
      }
    ],
    targetsVerified: true
  };
}

function contractRepairEnvelope(evidenceReview, repairAttempts) {
  return {
    contractRepairSchemaVersion: 1,
    evidenceReview,
    repairAttempts
  };
}

function repeatedBlockOrderCandidate(overrides = {}) {
  const base = routineFixture(overrides);
  const firstBlock = base.blocks[0];
  return {
    ...base,
    blocks: [
      firstBlock,
      {
        ...structuredClone(firstBlock),
        order: 2,
        name: "Second block",
        exercises: [
          {
            ...structuredClone(firstBlock.exercises[0]),
            order: 1,
            name: "Reverse lunge"
          }
        ]
      }
    ]
  };
}

async function writeDraft(rootDir, candidate) {
  const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--${candidate.id}.json`);
  await writeFile(draftPath, JSON.stringify(candidate, null, 2));
  return draftPath;
}

describe("Qwen routine review gate", () => {
  it("accepts a schema-version-2 evidence result without model-authored exercise order", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = repeatedBlockOrderCandidate({ id: "qwen-v2", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);

    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenV2Wrapper(candidate)),
      reviewedAt: "2026-08-30T10:30:00+08:00"
    });
    const reviewPath = join(rootDir, accepted.reviewRelativePath);
    const reviewRecord = JSON.parse(await readFile(reviewPath, "utf8"));

    expect(reviewRecord.reviewSchemaVersion).toBe(2);
    expect(reviewRecord.exerciseChecks).toEqual([
      expect.objectContaining({ name: "Goblet squat", status: "supported" }),
      expect.objectContaining({ name: "Reverse lunge", status: "supported" })
    ]);
    expect(reviewRecord.exerciseChecks.every((check) => !("order" in check))).toBe(true);

    await expect(pipeline.promoteRoutine({
      rootDir,
      draftPath,
      inputPath,
      reviewPath
    })).resolves.toMatchObject({ relativePath: "data/routines/qwen-v2.json" });
  });

  it("records a completed Qwen approval and promotes without human review", async () => {
    expect(typeof pipeline.acceptQwenReview).toBe("function");
    if (typeof pipeline.acceptQwenReview !== "function") return;

    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "qwen-approved", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);

    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-08-21T23:30:00+08:00"
    });
    const reviewed = JSON.parse(await readFile(draftPath, "utf8"));
    const reviewPath = join(rootDir, accepted.reviewRelativePath);
    const reviewRecord = JSON.parse(await readFile(reviewPath, "utf8"));

    expect(accepted).toMatchObject({
      draftRelativePath: `data/drafts/${VIDEO_ID}--qwen-approved.json`,
      reviewRelativePath: `data/reviews/${VIDEO_ID}--qwen-approved.json`
    });
    expect(reviewed).toMatchObject({
      status: "reviewed",
      review: {
        reviewedBy: "Qwen through cc-suite",
        sourceMatch: "verified"
      }
    });
    expect(reviewRecord).toMatchObject({
      reviewSchemaVersion: 1,
      jobId: "qwen-review-test-job",
      verdict: "approve",
      routineId: "qwen-approved",
      videoId: VIDEO_ID,
      inputSha256,
      reviewedDraftSha256: accepted.reviewedDraftSha256
    });

    const promoted = await pipeline.promoteRoutine({
      rootDir,
      draftPath,
      inputPath,
      reviewPath
    });
    const published = JSON.parse(await readFile(join(rootDir, promoted.relativePath), "utf8"));
    expect(published.status).toBe("published");
    expect(published.review.reviewedBy).toBe("Qwen through cc-suite");
  });

  it("accepts one prompt-only contract repair without changing evidence semantics", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = repeatedBlockOrderCandidate({ id: "contract-repaired", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const evidenceReview = qwenWrapper(candidate);
    evidenceReview.jobId = "qwen-evidence-order-mismatch";
    const evidenceResult = JSON.parse(evidenceReview.rawOutput);
    evidenceResult.exerciseChecks[1].order = 2;
    evidenceReview.rawOutput = JSON.stringify(evidenceResult);
    const repairedResult = JSON.parse(qwenV2Wrapper(candidate).rawOutput);
    const repair = promptOnlyRepairWrapper(repairedResult, "qwen-contract-repair-1");

    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(contractRepairEnvelope(evidenceReview, [repair])),
      reviewedAt: "2026-08-30T10:31:00+08:00"
    });
    const reviewPath = join(rootDir, accepted.reviewRelativePath);
    const reviewRecord = JSON.parse(await readFile(reviewPath, "utf8"));

    expect(reviewRecord).toMatchObject({
      reviewSchemaVersion: 2,
      jobId: "qwen-evidence-order-mismatch",
      contractRepair: {
        schemaVersion: 1,
        repairJobIds: ["qwen-contract-repair-1"],
        failureSignatures: ["exerciseChecks[1].order:mismatch"]
      }
    });
    expect(reviewRecord.exerciseChecks.every((check) => !("order" in check))).toBe(true);
    await expect(pipeline.promoteRoutine({
      rootDir,
      draftPath,
      inputPath,
      reviewPath
    })).resolves.toMatchObject({ relativePath: "data/routines/contract-repaired.json" });
  });

  it("rejects contract repair for semantic rejection, tool use, or semantic drift", async () => {
    const cases = [
      {
        name: "semantic rejection",
        changeEvidence(result) {
          result.verdict = "reject";
          result.checks.routineMetadata = "unsupported";
          result.blockedReasons = ["Unsupported goal."];
        },
        changeRepair() {},
        error: "QWEN_REPAIR_INELIGIBLE"
      },
      {
        name: "repair tool use",
        changeEvidence(result) {
          result.exerciseChecks[1].order = 2;
        },
        changeRepair(_result, wrapper) {
          wrapper.attempts[0].toolCalls = [{ name: "read_file", path: "README.md" }];
        },
        error: "QWEN_REPAIR_INVALID: repair attempts must be prompt-only with zero tool calls"
      },
      {
        name: "repair tool advertisement",
        changeEvidence(result) {
          result.exerciseChecks[1].order = 2;
        },
        changeRepair(_result, wrapper) {
          wrapper.attempts[0].advertisedTools = ["read_file"];
        },
        error: "QWEN_REPAIR_INVALID: repair attempts must be prompt-only with zero tools"
      },
      {
        name: "semantic drift",
        changeEvidence(result) {
          result.exerciseChecks[1].order = 2;
        },
        changeRepair(result) {
          result.exerciseChecks[1].note = "Changed evidence claim.";
        },
        error: "QWEN_REPAIR_SEMANTIC_DELTA"
      }
    ];

    for (const repairCase of cases) {
      const { rootDir, inputPath } = await workspace();
      const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
      const candidate = repeatedBlockOrderCandidate({
        id: `repair-${repairCase.name.replaceAll(" ", "-")}`,
        inputSha256
      });
      const draftPath = await writeDraft(rootDir, candidate);
      const originalDraftBytes = await readFile(draftPath);
      const evidenceReview = qwenWrapper(candidate);
      const evidenceResult = JSON.parse(evidenceReview.rawOutput);
      repairCase.changeEvidence(evidenceResult);
      evidenceReview.rawOutput = JSON.stringify(evidenceResult);
      const repairedResult = JSON.parse(qwenV2Wrapper(candidate).rawOutput);
      const repair = promptOnlyRepairWrapper(repairedResult);
      repairCase.changeRepair(repairedResult, repair);
      repair.rawOutput = JSON.stringify(repairedResult);

      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(contractRepairEnvelope(evidenceReview, [repair])),
        reviewedAt: "2026-08-30T10:32:00+08:00"
      })).rejects.toThrow(repairCase.error);

      expect(await readFile(draftPath)).toEqual(originalDraftBytes);
      await expect(readFile(
        join(rootDir, "data", "reviews", `${VIDEO_ID}--${candidate.id}.json`)
      )).rejects.toMatchObject({ code: "ENOENT" });
    }
  });

  it("enforces the repair-attempt cap and stops on an identical failure signature", async () => {
    const variants = [
      {
        name: "three-attempt-cap",
        repairAttempts(candidate) {
          const repairedResult = JSON.parse(qwenV2Wrapper(candidate).rawOutput);
          return [1, 2, 3].map((attempt) =>
            promptOnlyRepairWrapper(repairedResult, `qwen-contract-repair-${attempt}`)
          );
        },
        error: "QWEN_REPAIR_LIMIT: at most two contract repair attempts are allowed"
      },
      {
        name: "repeated-signature",
        repairAttempts(candidate) {
          const repeatedResult = JSON.parse(qwenWrapper(candidate).rawOutput);
          repeatedResult.exerciseChecks[1].order = 2;
          return [promptOnlyRepairWrapper(repeatedResult, "qwen-contract-repair-repeat")];
        },
        error: "QWEN_REPAIR_REPEATED_FAILURE: exerciseChecks[1].order:mismatch"
      }
    ];

    for (const variant of variants) {
      const { rootDir, inputPath } = await workspace();
      const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
      const candidate = repeatedBlockOrderCandidate({ id: variant.name, inputSha256 });
      const draftPath = await writeDraft(rootDir, candidate);
      const evidenceReview = qwenWrapper(candidate);
      const evidenceResult = JSON.parse(evidenceReview.rawOutput);
      evidenceResult.exerciseChecks[1].order = 2;
      evidenceReview.rawOutput = JSON.stringify(evidenceResult);

      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(contractRepairEnvelope(
          evidenceReview,
          variant.repairAttempts(candidate)
        )),
        reviewedAt: "2026-08-30T10:33:00+08:00"
      })).rejects.toThrow(variant.error);
    }
  });

  it("accepts a non-empty Qwen summary without a maximum length", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "long-review-summary", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const summary = "Evidence supported. ".repeat(30);

    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate, { result: { summary } })),
      reviewedAt: "2026-08-21T23:30:00+08:00"
    });
    const reviewRecord = JSON.parse(
      await readFile(join(rootDir, accepted.reviewRelativePath), "utf8")
    );

    expect(summary.length).toBeGreaterThan(500);
    expect(reviewRecord.summary).toBe(summary);
  });

  it("rolls back a new review record when the reviewed draft write fails", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "review-write-rollback", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const reviewPath = join(
      rootDir,
      "data",
      "reviews",
      `${VIDEO_ID}--review-write-rollback.json`
    );

    writeFailure.draftPath = await realpath(draftPath);
    writeFailure.remaining = 1;
    try {
      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(qwenWrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow("simulated reviewed draft write failure");
    } finally {
      writeFailure.draftPath = null;
      writeFailure.remaining = 0;
    }

    await expect(readFile(reviewPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(draftPath, "utf8"))).toEqual(candidate);

    await expect(pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-08-21T23:31:00+08:00"
    })).resolves.toMatchObject({
      draftRelativePath: `data/drafts/${VIDEO_ID}--review-write-rollback.json`,
      reviewRelativePath: `data/reviews/${VIDEO_ID}--review-write-rollback.json`
    });
  });

  it("reports a rollback failure without preserving the new review record", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "review-rollback-failure", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const reviewPath = join(
      rootDir,
      "data",
      "reviews",
      `${VIDEO_ID}--review-rollback-failure.json`
    );

    writeFailure.draftPath = await realpath(draftPath);
    writeFailure.remaining = 2;
    try {
      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(qwenWrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow(
        `QWEN_REVIEW_ROLLBACK_FAILED: data/reviews/${VIDEO_ID}--review-rollback-failure.json`
      );
    } finally {
      writeFailure.draftPath = null;
      writeFailure.remaining = 0;
    }

    await expect(readFile(reviewPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect(JSON.parse(await readFile(draftPath, "utf8"))).toEqual(candidate);
  });

  it("detects a draft restoration that writes unexpected bytes", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "review-rollback-mismatch", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const reviewPath = join(
      rootDir,
      "data",
      "reviews",
      `${VIDEO_ID}--review-rollback-mismatch.json`
    );

    writeFailure.draftPath = await realpath(draftPath);
    writeFailure.remaining = 1;
    writeFailure.corruptNext = true;
    try {
      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(qwenWrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow(
        `QWEN_REVIEW_ROLLBACK_FAILED: data/reviews/${VIDEO_ID}--review-rollback-mismatch.json`
      );
    } finally {
      writeFailure.draftPath = null;
      writeFailure.remaining = 0;
      writeFailure.corruptNext = false;
    }

    await expect(readFile(reviewPath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(draftPath, "utf8")).toBe("corrupted draft");
  });

  it("maps a concurrent review creation to the stable review-exists error", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "review-write-race", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const resolvedRoot = await realpath(rootDir);
    const reviewRelativePath = `data/reviews/${VIDEO_ID}--review-write-race.json`;

    writeFailure.exclusivePath = join(resolvedRoot, reviewRelativePath);
    try {
      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(qwenWrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow(`QWEN_REVIEW_EXISTS: ${reviewRelativePath}`);
    } finally {
      writeFailure.exclusivePath = null;
    }

    expect(JSON.parse(await readFile(draftPath, "utf8"))).toEqual(candidate);
  });

  it("preserves a non-race review write failure", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "review-write-io-error", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const resolvedRoot = await realpath(rootDir);
    const reviewRelativePath = `data/reviews/${VIDEO_ID}--review-write-io-error.json`;

    writeFailure.exclusivePath = join(resolvedRoot, reviewRelativePath);
    writeFailure.exclusiveCode = "EIO";
    writeFailure.exclusiveMessage = "simulated review storage failure";
    try {
      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(qwenWrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow("simulated review storage failure");
    } finally {
      writeFailure.exclusivePath = null;
      writeFailure.exclusiveCode = "EEXIST";
      writeFailure.exclusiveMessage = "simulated concurrent review creation";
    }

    expect(JSON.parse(await readFile(draftPath, "utf8"))).toEqual(candidate);
  });

  it("maps a concurrent promotion to the stable published-exists error", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "promotion-write-race", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-08-21T23:30:00+08:00"
    });
    const resolvedRoot = await realpath(rootDir);
    const publishedRelativePath = "data/routines/promotion-write-race.json";

    writeFailure.exclusivePath = join(resolvedRoot, publishedRelativePath);
    try {
      await expect(pipeline.promoteRoutine({
        rootDir,
        draftPath,
        inputPath,
        reviewPath: join(rootDir, accepted.reviewRelativePath)
      })).rejects.toThrow(`PUBLISHED_EXISTS: ${publishedRelativePath}`);
    } finally {
      writeFailure.exclusivePath = null;
    }

    await expect(
      readFile(join(rootDir, publishedRelativePath), "utf8")
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("preserves a non-race promotion write failure", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "promotion-write-io-error", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-08-21T23:30:00+08:00"
    });
    const resolvedRoot = await realpath(rootDir);
    const publishedRelativePath = "data/routines/promotion-write-io-error.json";

    writeFailure.exclusivePath = join(resolvedRoot, publishedRelativePath);
    writeFailure.exclusiveCode = "EIO";
    writeFailure.exclusiveMessage = "simulated published storage failure";
    try {
      await expect(pipeline.promoteRoutine({
        rootDir,
        draftPath,
        inputPath,
        reviewPath: join(rootDir, accepted.reviewRelativePath)
      })).rejects.toThrow("simulated published storage failure");
    } finally {
      writeFailure.exclusivePath = null;
      writeFailure.exclusiveCode = "EEXIST";
      writeFailure.exclusiveMessage = "simulated concurrent review creation";
    }

    await expect(
      readFile(join(rootDir, publishedRelativePath), "utf8")
    ).rejects.toMatchObject({ code: "ENOENT" });
  });


  it("fails closed for rejected, incomplete, mismatched, and partially supported reviews", async () => {
    expect(typeof pipeline.acceptQwenReview).toBe("function");
    if (typeof pipeline.acceptQwenReview !== "function") return;

    const cases = [
      {
        name: "rejected verdict",
        wrapper: (candidate) => qwenWrapper(candidate, { result: { verdict: "reject" } }),
        error: "QWEN_REVIEW_BLOCKED: verdict must be approve"
      },
      {
        name: "unverified targets",
        wrapper: (candidate) => qwenWrapper(candidate, { wrapper: { targetsVerified: false } }),
        error: "QWEN_REVIEW_INVALID: targetsVerified must be true"
      },
      {
        name: "unexpected target",
        wrapper: (candidate) => qwenWrapper(candidate, {
          wrapper: {
            attempts: [{
              attempt: 1,
              purpose: "review",
              outcome: "completed",
              toolBoundaryVerified: true,
              toolCalls: [{ name: "read_file", path: "README.md" }]
            }]
          }
        }),
        error: "QWEN_REVIEW_INVALID: tool calls must read only the authorized input and draft"
      },
      {
        name: "unsupported check",
        wrapper: (candidate) => qwenWrapper(candidate, {
          result: {
            checks: {
              ...Object.fromEntries(CHECK_NAMES.map((name) => [name, "supported"])),
              safety: "unverifiable"
            }
          }
        }),
        error: "QWEN_REVIEW_BLOCKED: every review check must be supported"
      }
    ];

    for (const reviewCase of cases) {
      const { rootDir, inputPath } = await workspace();
      const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
      const candidate = routineFixture({ id: reviewCase.name.replaceAll(" ", "-"), inputSha256 });
      const draftPath = await writeDraft(rootDir, candidate);

      await expect(pipeline.acceptQwenReview({
        rootDir,
        draftPath,
        inputPath,
        wrapperText: JSON.stringify(reviewCase.wrapper(candidate)),
        reviewedAt: "2026-08-21T23:30:00+08:00"
      })).rejects.toThrow(reviewCase.error);

      expect(JSON.parse(await readFile(draftPath, "utf8"))).toEqual(candidate);
    }
  });

  it("requires a matching Qwen review record for promotion", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const reviewed = routineFixture({ status: "reviewed", id: "legacy-human-review", inputSha256 });
    const draftPath = await writeDraft(rootDir, reviewed);

    await expect(pipeline.promoteRoutine({ rootDir, draftPath, inputPath })).rejects.toThrow(
      "PROMOTION_USAGE: draftPath, inputPath, and reviewPath are required"
    );
  });

  it("blocks a Qwen review record that was edited after deterministic acceptance", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "tampered-review", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const accepted = await pipeline.acceptQwenReview({
      rootDir,
      draftPath,
      inputPath,
      wrapperText: JSON.stringify(qwenWrapper(candidate)),
      reviewedAt: "2026-08-21T23:30:00+08:00"
    });
    const reviewPath = join(rootDir, accepted.reviewRelativePath);
    const review = JSON.parse(await readFile(reviewPath, "utf8"));
    review.checks.safety = "unsupported";
    await writeFile(reviewPath, JSON.stringify(review, null, 2));

    await expect(pipeline.promoteRoutine({
      rootDir,
      draftPath,
      inputPath,
      reviewPath
    })).rejects.toThrow(
      "PROMOTION_BLOCKED: draft must match its completed evidence approval record"
    );
  });

  it("exposes a deterministic CLI that accepts one Qwen review wrapper from stdin", async () => {
    const { rootDir, inputPath } = await workspace();
    const inputSha256 = createHash("sha256").update(INPUT_TEXT).digest("hex");
    const candidate = routineFixture({ id: "qwen-cli", inputSha256 });
    const draftPath = await writeDraft(rootDir, candidate);
    const command = spawnSync(
      process.execPath,
      [resolve("scripts/import-qwen-review.mjs"), "--input", inputPath, draftPath],
      {
        cwd: rootDir,
        encoding: "utf8",
        input: JSON.stringify(qwenWrapper(candidate)),
        env: { ...process.env, GYM_COACH_REVIEWED_AT: "2026-08-21T23:30:00+08:00" }
      }
    );

    expect({ status: command.status, stderr: command.stderr }).toEqual({ status: 0, stderr: "" });
    expect(JSON.parse(command.stdout)).toMatchObject({
      reviewRelativePath: `data/reviews/${VIDEO_ID}--qwen-cli.json`,
      draftRelativePath: `data/drafts/${VIDEO_ID}--qwen-cli.json`
    });
  });
});
