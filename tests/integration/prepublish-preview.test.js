import { createHash } from "node:crypto";
import {
  access,
  cp,
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  readdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { rendererWorkspace } from "../helpers/renderer-workspace.js";
import {
  approvePrepublishPreview,
  preparePrepublishPreview
} from "../../scripts/lib/prepublish-preview.mjs";
import { promoteApprovedPreview } from "../../scripts/lib/content-pipeline.mjs";
import { stableJsonStringify } from "../../scripts/lib/routine-data.mjs";
import {
  routineFixture,
  sourceRegistry,
  VIDEO_ID
} from "../helpers/routine-fixtures.js";

const replacementWriteFailure = vi.hoisted(() => ({ routineId: null }));
const promotionRegistryReadFailure = vi.hoisted(() => ({
  path: null,
  lockPath: null
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    readFile: async (...args) => {
      if (promotionRegistryReadFailure.path === String(args[0])) {
        try {
          await actual.access(promotionRegistryReadFailure.lockPath);
          promotionRegistryReadFailure.path = null;
          throw Object.assign(new Error("simulated media registry read failure"), {
            code: "EIO"
          });
        } catch (error) {
          if (error.code !== "ENOENT") {
            throw error;
          }
        }
      }
      return actual.readFile(...args);
    },
    writeFile: async (...args) => {
      const path = String(args[0]);
      if (
        replacementWriteFailure.routineId &&
        path.includes(`/.${replacementWriteFailure.routineId}-replacement-`) &&
        path.endsWith("/manifest.json")
      ) {
        replacementWriteFailure.routineId = null;
        return actual.writeFile(args[0], "{\"corrupted\":true}\n", args[2]);
      }
      return actual.writeFile(...args);
    }
  };
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function pngWithDimensions(width, height, label) {
  const header = Buffer.alloc(24);
  PNG_SIGNATURE.copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "ascii");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return Buffer.concat([header, Buffer.from(label)]);
}

async function previewWorkspace({ routineOverrides = {}, sourceOverrides = {} } = {}) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-prepublish-preview-"));
  const routine = routineFixture({
    id: "preview-routine",
    status: "reviewed",
    inputSha256: sha256("preview authorized input"),
    ...routineOverrides
  });
  const base = routine.blocks[0].exercises[0];
  routine.blocks[0].exercises = [
    { ...structuredClone(base), order: 1, name: "Preview curl" },
    { ...structuredClone(base), order: 2, name: "Preview extension" }
  ];
  const inputPath = join(rootDir, "private-inputs", "preview-input.txt");
  const draftPath = join(rootDir, "data", "drafts", `${VIDEO_ID}--${routine.id}.json`);
  const reviewPath = join(rootDir, "data", "reviews", `${VIDEO_ID}--${routine.id}.json`);
  const candidateDirectory = join(
    rootDir,
    "private-inputs",
    "exercise-media-candidates",
    routine.id
  );
  const candidateManifestPath = join(candidateDirectory, "manifest.json");
  await mkdir(join(rootDir, "private-inputs"), { recursive: true });
  await mkdir(join(rootDir, "data", "drafts"), { recursive: true });
  await mkdir(join(rootDir, "data", "reviews"), { recursive: true });
  await mkdir(join(rootDir, "data", "routines"), { recursive: true });
  await mkdir(join(rootDir, "content"), { recursive: true });
  await mkdir(candidateDirectory, { recursive: true });
  await writeFile(
    join(rootDir, "content", "sources.json"),
    stableJsonStringify(sourceRegistry(sourceOverrides))
  );
  await writeFile(
    join(rootDir, "content", "catalog-policy.json"),
    stableJsonStringify({
      policyVersion: 1,
      status: "unconfirmed",
      targetPublishedRoutines: null
    })
  );
  await writeFile(
    join(rootDir, "content", "vocabularies.json"),
    stableJsonStringify({
      vocabularyVersion: 1,
      workoutTypes: ["full-body"],
      goals: ["strength"],
      muscleGroups: ["quadriceps"],
      equipment: ["dumbbell"]
    })
  );
  await writeFile(
    join(rootDir, "content", "exercise-media.json"),
    stableJsonStringify({ registryVersion: 2, media: [] })
  );
  const inputBytes = Buffer.from("preview authorized input");
  const draftBytes = Buffer.from(stableJsonStringify(routine));
  await writeFile(inputPath, inputBytes);
  await writeFile(draftPath, draftBytes);
  const review = {
    reviewSchemaVersion: 2,
    verdict: "approve",
    routineId: routine.id,
    videoId: VIDEO_ID,
    inputPath: "private-inputs/preview-input.txt",
    inputSha256: sha256(inputBytes),
    draftPath: `data/drafts/${VIDEO_ID}--${routine.id}.json`,
    reviewedDraftSha256: sha256(draftBytes)
  };
  const reviewBytes = Buffer.from(stableJsonStringify(review));
  await writeFile(reviewPath, reviewBytes);
  const entries = [];
  for (const exercise of routine.blocks[0].exercises) {
    const target = `1-${exercise.order}`;
    const bytes = Buffer.concat([PNG_SIGNATURE, Buffer.from(`preview-${target}`)]);
    const candidatePath = `private-inputs/exercise-media-candidates/${routine.id}/${target}.png`;
    await writeFile(join(rootDir, candidatePath), bytes);
    entries.push({
      target,
      blockOrder: 1,
      exerciseOrder: exercise.order,
      exerciseName: exercise.name,
      evidenceStartSeconds: exercise.evidence.startSeconds,
      evidenceEndSeconds: exercise.evidence.endSeconds,
      requestedSeconds: exercise.evidence.startSeconds + 2,
      reportedSeconds: exercise.evidence.startSeconds + 2,
      timestampSource: "derived",
      candidatePath,
      sha256: sha256(bytes),
      width: 1920,
      height: 1080,
      decodedVideoWidth: 1920,
      decodedVideoHeight: 1080,
      lumaMean: 80,
      lumaStandardDeviation: 20
    });
  }
  const candidateManifest = {
    captureManifestVersion: 2,
    captureVersion: "exercise-media-capture-v3",
    routineId: routine.id,
    videoId: VIDEO_ID,
    authorizationRef: "preview-fixture",
    capturedAt: "2026-08-31T20:10:00.000Z",
    inputPath: "private-inputs/preview-input.txt",
    inputSha256: sha256(inputBytes),
    draftPath: `data/drafts/${VIDEO_ID}--${routine.id}.json`,
    draftSha256: sha256(draftBytes),
    reviewPath: `data/reviews/${VIDEO_ID}--${routine.id}.json`,
    reviewSha256: sha256(reviewBytes),
    invocationCount: 1,
    entries
  };
  await writeFile(candidateManifestPath, stableJsonStringify(candidateManifest));
  return { rootDir, inputPath, draftPath, reviewPath, candidateManifestPath, routine };
}

async function markCompletedSemanticCorrection(workspace, { pending = false } = {}) {
  const correctionDirectory = join(
    workspace.rootDir,
    "private-inputs",
    "captured-frame-semantic-corrections",
    workspace.routine.id
  );
  await mkdir(correctionDirectory, { recursive: true });
  const auditPath = `private-inputs/captured-frame-semantic-corrections/${workspace.routine.id}/correction.json`;
  const originalCandidateBytes = pngWithDimensions(1920, 1080, "old");
  const auditBytes = Buffer.from(stableJsonStringify({
    correctionSchemaVersion: 1,
    correctionKind: "captured_frame_semantic_correction",
    routineId: workspace.routine.id,
    videoId: VIDEO_ID,
    target: "1-1",
    frame: {
      manifestSha256: "a".repeat(64),
      sha256: sha256(originalCandidateBytes)
    },
    original: {
      reviewJobId: "qwen-original-review"
    }
  }));
  await writeFile(join(workspace.rootDir, auditPath), auditBytes);
  await writeFile(join(correctionDirectory, "original-candidate.png"), originalCandidateBytes);

  const review = JSON.parse(await readFile(workspace.reviewPath, "utf8"));
  review.semanticCorrection = {
    schemaVersion: 1,
    kind: "captured_frame_semantic_correction",
    auditPath,
    auditSha256: sha256(auditBytes),
    target: "1-1",
    originalReviewJobId: "qwen-original-review",
    totalQwenCompletions: 2
  };
  const reviewBytes = Buffer.from(stableJsonStringify(review));
  await writeFile(workspace.reviewPath, reviewBytes);

  const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
  manifest.captureManifestVersion = 4;
  manifest.invocationCount = pending ? 3 : 4;
  manifest.reviewSha256 = sha256(reviewBytes);
  manifest.semanticCorrection = {
    schemaVersion: 1,
    kind: "captured_frame_semantic_correction",
    target: "1-1",
    auditPath,
    auditSha256: sha256(auditBytes),
    originalManifestSha256: "a".repeat(64),
    originalCandidateArchivePath:
      `private-inputs/captured-frame-semantic-corrections/${workspace.routine.id}/original-candidate.png`,
    reboundAt: "2026-09-02T08:31:00.000Z",
    captureRemaining: pending,
    captureStatus: pending ? "pending" : "completed",
    captureInvocation: pending ? null : 4
  };
  await writeFile(workspace.candidateManifestPath, stableJsonStringify(manifest));
}

async function prepareAndApprove(workspace, approvalRef) {
  const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
  const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
  const approved = await approvePrepublishPreview({
    rootDir: workspace.rootDir,
    projectRoot: process.cwd(),
    manifestPath,
    compositeDigest: prepared.compositeDigest,
    approvalRef,
    approvedAt: "2026-08-31T21:35:00+08:00"
  });
  return {
    ...prepared,
    manifestPath,
    approvalPath: join(workspace.rootDir, approved.approvalRelativePath)
  };
}

async function expectNoPublication(workspace, registryBefore) {
  await expect(access(join(
    workspace.rootDir,
    "data",
    "routines",
    `${workspace.routine.id}.json`
  ))).rejects.toMatchObject({ code: "ENOENT" });
  await expect(access(join(
    workspace.rootDir,
    "content",
    "exercise-media-assets",
    workspace.routine.id
  ))).rejects.toMatchObject({ code: "ENOENT" });
  expect(await readFile(join(workspace.rootDir, "content", "exercise-media.json")))
    .toEqual(registryBefore);
}

it("builds an authorized fourth-capture preview and rejects a changed authorization archive", async () => {
  const fixture = await previewWorkspace();
  const manifest = JSON.parse(await readFile(fixture.candidateManifestPath));
  const previousManifestText = JSON.stringify({ ...manifest, invocationCount: 3, entries: [] });
  const authorization = { schemaVersion: 1, approvedBy: "Hui", videoId: VIDEO_ID, routineId: fixture.routine.id,
    previousInvocationCount: 3, previousManifestSha256: sha256(previousManifestText), authorizationRef: manifest.authorizationRef };
  const auditPath = `private-inputs/additional-captures/${fixture.routine.id}/invocation-4.json`;
  await mkdir(join(fixture.rootDir, "private-inputs/additional-captures", fixture.routine.id), { recursive: true });
  const auditBytes = JSON.stringify({ authorization, previousManifestText });
  await writeFile(join(fixture.rootDir, auditPath), auditBytes);
  manifest.invocationCount = 4;
  manifest.additionalCapture = { schemaVersion: 1, kind: "direct_hui_additional_capture", auditPath,
    auditSha256: sha256(auditBytes), invocation: 4, status: "completed" };
  await writeFile(fixture.candidateManifestPath, JSON.stringify(manifest));
  const options = { ...fixture, projectRoot: process.cwd() };
  expect((await preparePrepublishPreview(options)).imageCount).toBe(2);
  await writeFile(join(fixture.rootDir, auditPath), auditBytes + " ");
  await expect(preparePrepublishPreview(options)).rejects.toThrow("ADDITIONAL_AUTHORIZATION_INVALID");
});

describe("production-faithful prepublication preview", () => {
  it("accepts a point capture and rejects a frame outside its reviewed second", async () => {
    const workspace = await previewWorkspace();
    const routine = JSON.parse(await readFile(workspace.draftPath, "utf8"));
    routine.blocks[0].exercises[0].evidence.endSeconds = null;
    const draftBytes = stableJsonStringify(routine);
    await writeFile(workspace.draftPath, draftBytes);
    const review = JSON.parse(await readFile(workspace.reviewPath, "utf8"));
    review.reviewedDraftSha256 = sha256(draftBytes);
    const reviewBytes = stableJsonStringify(review);
    await writeFile(workspace.reviewPath, reviewBytes);
    const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    manifest.draftSha256 = sha256(draftBytes);
    manifest.reviewSha256 = sha256(reviewBytes);
    Object.assign(manifest.entries[0], { evidenceEndSeconds: null, requestedSeconds: 10, reportedSeconds: 10.4 });
    await writeFile(workspace.candidateManifestPath, stableJsonStringify(manifest));
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    expect(prepared.imageCount).toBe(2);
    manifest.entries[0].reportedSeconds = 11;
    await writeFile(workspace.candidateManifestPath, stableJsonStringify(manifest));
    await expect(preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() }))
      .rejects.toThrow("PREPUBLISH_CANDIDATE_TIMESTAMP_INVALID: 1-1");
  }, 15000);

  it("promotes the exact approved preview with its ordered image bytes", async () => {
    const workspace = await previewWorkspace({
      sourceOverrides: { allowMultipleRoutines: true }
    });
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
    const approved = await approvePrepublishPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      manifestPath,
      compositeDigest: prepared.compositeDigest,
      approvalRef: "preview-approval:promotion-fixture",
      approvedAt: "2026-08-31T21:20:00+08:00"
    });
    const result = await promoteApprovedPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      inputPath: workspace.inputPath,
      draftPath: workspace.draftPath,
      reviewPath: workspace.reviewPath,
      manifestPath,
      approvalPath: join(workspace.rootDir, approved.approvalRelativePath)
    });
    const published = JSON.parse(
      await readFile(join(workspace.rootDir, result.routineRelativePath), "utf8")
    );
    const registry = JSON.parse(
      await readFile(join(workspace.rootDir, "content", "exercise-media.json"), "utf8")
    );
    const candidateManifest = JSON.parse(
      await readFile(workspace.candidateManifestPath, "utf8")
    );

    expect(result).toMatchObject({
      routineRelativePath: `data/routines/${workspace.routine.id}.json`,
      approvedTargets: ["1-1", "1-2"],
      compositeDigest: prepared.compositeDigest
    });
    expect(published).toMatchObject({ id: workspace.routine.id, status: "published" });
    expect(registry.media.map(({ blockOrder, exerciseOrder, sha256: hash }) => ({
      target: `${blockOrder}-${exerciseOrder}`,
      hash
    }))).toEqual(candidateManifest.entries.map(({ target, sha256: hash }) => ({ target, hash })));
    for (const entry of candidateManifest.entries) {
      const target = `${entry.blockOrder}-${entry.exerciseOrder}.png`;
      expect(await readFile(join(
        workspace.rootDir,
        "content",
        "exercise-media-assets",
        workspace.routine.id,
        target
      ))).toEqual(await readFile(join(workspace.rootDir, entry.candidatePath)));
    }
    await expect(access(join(workspace.rootDir, "data", "routines", `${workspace.routine.id}.json`)))
      .resolves.toBeUndefined();
  }, 30_000);

  it("rejects every changed approval-bound input before publication writes", async () => {
    const workspace = await previewWorkspace();
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
    const approved = await approvePrepublishPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      manifestPath,
      compositeDigest: prepared.compositeDigest,
      approvalRef: "preview-approval:mutation-fixture",
      approvedAt: "2026-08-31T21:25:00+08:00"
    });
    const approvalPath = join(workspace.rootDir, approved.approvalRelativePath);
    const registryBefore = await readFile(join(
      workspace.rootDir,
      "content",
      "exercise-media.json"
    ));
    const options = {
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      inputPath: workspace.inputPath,
      draftPath: workspace.draftPath,
      reviewPath: workspace.reviewPath,
      manifestPath,
      approvalPath
    };
    const mutateAndReject = async (path, mutate, expected) => {
      const original = await readFile(path);
      await writeFile(path, mutate(original));
      await expect(promoteApprovedPreview(options)).rejects.toThrow(expected);
      await expectNoPublication(workspace, registryBefore);
      await writeFile(path, original);
    };

    await mutateAndReject(
      workspace.draftPath,
      (bytes) => Buffer.concat([bytes, Buffer.from(" ")]),
      "PREPUBLISH_REVIEW_INVALID"
    );
    await mutateAndReject(
      workspace.reviewPath,
      (bytes) => Buffer.concat([bytes, Buffer.from(" ")]),
      "PREPUBLISH_CANDIDATES_INVALID"
    );
    const candidates = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    await mutateAndReject(
      join(workspace.rootDir, candidates.entries[0].candidatePath),
      (bytes) => Buffer.concat([bytes, Buffer.from("changed")]),
      "PREPUBLISH_CANDIDATE_HASH_MISMATCH"
    );
    await mutateAndReject(
      manifestPath,
      (bytes) => {
        const manifest = JSON.parse(bytes);
        manifest.images.reverse();
        return Buffer.from(stableJsonStringify(manifest));
      },
      "PREPUBLISH_PROMOTION_MANIFEST_MISMATCH"
    );
    await mutateAndReject(
      manifestPath,
      (bytes) => {
        const manifest = JSON.parse(bytes);
        manifest.images[0].crop = {
          kind: "css_object_fit_cover",
          aspectRatio: "16:9",
          objectPosition: "40% 50%"
        };
        return Buffer.from(stableJsonStringify(manifest));
      },
      "PREPUBLISH_PROMOTION_MANIFEST_MISMATCH"
    );
    await mutateAndReject(
      approvalPath,
      (bytes) => {
        const approval = JSON.parse(bytes);
        approval.approvalMode = "delegated_cto";
        return Buffer.from(stableJsonStringify(approval));
      },
      "PREPUBLISH_PROMOTION_APPROVAL_MISMATCH"
    );
    await mutateAndReject(
      approvalPath,
      (bytes) => {
        const approval = JSON.parse(bytes);
        approval.routineId = "wrong-routine";
        return Buffer.from(stableJsonStringify(approval));
      },
      "PREPUBLISH_PROMOTION_APPROVAL_MISMATCH"
    );

    const rendererClone = await mkdtemp(join(tmpdir(), "gym-coach-renderer-clone-"));
    for (const path of ["index.html", "package.json", "package-lock.json", "vite.config.mjs"]) {
      await cp(join(process.cwd(), path), join(rendererClone, path));
    }
    await cp(join(process.cwd(), "src"), join(rendererClone, "src"), { recursive: true });
    await writeFile(join(rendererClone, "src", "main.js"), "// changed renderer\n");
    await expect(promoteApprovedPreview({ ...options, projectRoot: rendererClone }))
      .rejects.toThrow("PREPUBLISH_PROMOTION_MANIFEST_MISMATCH");
    await expectNoPublication(workspace, registryBefore);
  }, 30_000);

  it("rolls back the routine when approved media installation fails", async () => {
    const workspace = await previewWorkspace();
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
    const approved = await approvePrepublishPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      manifestPath,
      compositeDigest: prepared.compositeDigest,
      approvalRef: "preview-approval:rollback-fixture",
      approvedAt: "2026-08-31T21:30:00+08:00"
    });
    const registryBefore = await readFile(join(
      workspace.rootDir,
      "content",
      "exercise-media.json"
    ));

    await expect(promoteApprovedPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      inputPath: workspace.inputPath,
      draftPath: workspace.draftPath,
      reviewPath: workspace.reviewPath,
      manifestPath,
      approvalPath: join(workspace.rootDir, approved.approvalRelativePath),
      renameFile: async () => {
        throw new Error("simulated media installation failure");
      }
    })).rejects.toThrow("simulated media installation failure");
    await expectNoPublication(workspace, registryBefore);
  }, 30_000);

  it("blocks unavailable or unacknowledged sources after exact preview verification", async () => {
    const cases = [
      {
        workspace: await previewWorkspace({ routineOverrides: { availability: "unavailable" } }),
        approvalRef: "preview-approval:unavailable",
        error: "PUBLICATION_BLOCKED: source availability"
      },
      {
        workspace: await previewWorkspace({
          routineOverrides: {
            availability: "embedding_disabled",
            review: {
              reviewedBy: "Hui",
              reviewedAt: "2026-08-20T12:00:00+08:00",
              reviewKind: "source_evidence",
              sourceMatch: "verified",
              availabilityWarningAcknowledged: false,
              notes: "Checked against authorized notes."
            }
          }
        }),
        approvalRef: "preview-approval:unacknowledged",
        error: "PUBLICATION_BLOCKED: embedding-disabled"
      }
    ];

    for (const { workspace, approvalRef, error } of cases) {
      const approved = await prepareAndApprove(workspace, approvalRef);
      const registryBefore = await readFile(join(
        workspace.rootDir,
        "content",
        "exercise-media.json"
      ));
      await expect(promoteApprovedPreview({
        rootDir: workspace.rootDir,
        projectRoot: process.cwd(),
        inputPath: workspace.inputPath,
        draftPath: workspace.draftPath,
        reviewPath: workspace.reviewPath,
        manifestPath: approved.manifestPath,
        approvalPath: approved.approvalPath
      })).rejects.toThrow(error);
      await expectNoPublication(workspace, registryBefore);
    }
  }, 30_000);

  it("fails before writes on routine, source, and media-lock collisions", async () => {
    const scenarios = [
      {
        setup: async (workspace) => {
          await writeFile(
            join(workspace.rootDir, "data", "routines", `${workspace.routine.id}.json`),
            "{}"
          );
        },
        error: "PUBLISHED_EXISTS"
      },
      {
        setup: async (workspace) => {
          await writeFile(
            join(workspace.rootDir, "data", "routines", "same-source.json"),
            stableJsonStringify({ source: { videoId: VIDEO_ID } })
          );
        },
        error: "DUPLICATE_VIDEO_ID"
      },
      {
        setup: async (workspace) => {
          await mkdir(join(workspace.rootDir, "content", ".exercise-media-approval.lock"));
        },
        error: "EXERCISE_MEDIA_APPROVAL_BUSY"
      }
    ];

    for (const [index, scenario] of scenarios.entries()) {
      const workspace = await previewWorkspace();
      const approved = await prepareAndApprove(workspace, `preview-approval:collision-${index}`);
      const registryBefore = await readFile(join(
        workspace.rootDir,
        "content",
        "exercise-media.json"
      ));
      await scenario.setup(workspace);
      await expect(promoteApprovedPreview({
        rootDir: workspace.rootDir,
        projectRoot: process.cwd(),
        inputPath: workspace.inputPath,
        draftPath: workspace.draftPath,
        reviewPath: workspace.reviewPath,
        manifestPath: approved.manifestPath,
        approvalPath: approved.approvalPath
      })).rejects.toThrow(scenario.error);
      expect(await readFile(join(workspace.rootDir, "content", "exercise-media.json")))
        .toEqual(registryBefore);
      await expect(access(join(
        workspace.rootDir,
        "content",
        "exercise-media-assets",
        workspace.routine.id
      ))).rejects.toMatchObject({ code: "ENOENT" });
    }
  }, 30_000);

  it("releases the media approval lock when the registry read fails", async () => {
    const workspace = await previewWorkspace({
      routineOverrides: { id: "registry-read-failure" }
    });
    const approved = await prepareAndApprove(
      workspace,
      "preview-approval:registry-read-failure"
    );
    const mediaRegistryPath = join(workspace.rootDir, "content", "exercise-media.json");
    const registryBefore = await readFile(mediaRegistryPath);
    const lockPath = join(
      workspace.rootDir,
      "content",
      ".exercise-media-approval.lock"
    );
    promotionRegistryReadFailure.path = await realpath(mediaRegistryPath);
    promotionRegistryReadFailure.lockPath = join(
      await realpath(join(workspace.rootDir, "content")),
      ".exercise-media-approval.lock"
    );

    try {
      await expect(promoteApprovedPreview({
        rootDir: workspace.rootDir,
        projectRoot: process.cwd(),
        inputPath: workspace.inputPath,
        draftPath: workspace.draftPath,
        reviewPath: workspace.reviewPath,
        manifestPath: approved.manifestPath,
        approvalPath: approved.approvalPath
      })).rejects.toThrow("simulated media registry read failure");
    } finally {
      promotionRegistryReadFailure.path = null;
      promotionRegistryReadFailure.lockPath = null;
    }

    await expect(access(lockPath)).rejects.toMatchObject({ code: "ENOENT" });
    await expectNoPublication(workspace, registryBefore);
  }, 30_000);

  it("rejects a pre-existing media directory before writes", async () => {
    const workspace = await previewWorkspace();
    const approved = await prepareAndApprove(workspace, "preview-approval:existing-media-dir");
    const mediaDirectory = join(
      workspace.rootDir,
      "content",
      "exercise-media-assets",
      workspace.routine.id
    );
    await mkdir(mediaDirectory, { recursive: true });

    await expect(promoteApprovedPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      inputPath: workspace.inputPath,
      draftPath: workspace.draftPath,
      reviewPath: workspace.reviewPath,
      manifestPath: approved.manifestPath,
      approvalPath: approved.approvalPath
    })).rejects.toThrow("PREPUBLISH_PROMOTION_MEDIA_DIRECTORY_EXISTS");
    await expect(access(mediaDirectory)).resolves.toBeUndefined();
    await expect(access(join(
      workspace.rootDir,
      "data",
      "routines",
      `${workspace.routine.id}.json`
    ))).rejects.toMatchObject({ code: "ENOENT" });
  }, 30_000);

  it("rolls back installed media if the final routine reread detects changed bytes", async () => {
    const workspace = await previewWorkspace();
    const approved = await prepareAndApprove(workspace, "preview-approval:final-reread");
    const registryBefore = await readFile(join(
      workspace.rootDir,
      "content",
      "exercise-media.json"
    ));
    const routinePath = join(
      workspace.rootDir,
      "data",
      "routines",
      `${workspace.routine.id}.json`
    );

    await expect(promoteApprovedPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      inputPath: workspace.inputPath,
      draftPath: workspace.draftPath,
      reviewPath: workspace.reviewPath,
      manifestPath: approved.manifestPath,
      approvalPath: approved.approvalPath,
      renameFile: async (source, destination) => {
        await rename(source, destination);
        if (destination.endsWith("content/exercise-media.json")) {
          await writeFile(routinePath, "{}");
        }
      }
    })).rejects.toThrow("WRITE_VERIFY_FAILED");
    await expectNoPublication(workspace, registryBefore);
  }, 30_000);

  it("atomically replaces only named candidates with exact Hui-supplied PNG bytes", async () => {
    const workspace = await previewWorkspace();
    const manifestBefore = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    const untouchedPath = join(workspace.rootDir, manifestBefore.entries[1].candidatePath);
    const untouchedBefore = await readFile(untouchedPath);
    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const suppliedPath = join(suppliedDirectory, "curl.png");
    const suppliedBytes = pngWithDimensions(984, 671, "hui-selected-curl");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(suppliedPath, suppliedBytes);
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );

    const replaced = await replaceHuiSuppliedCandidates({
      rootDir: workspace.rootDir,
      manifestPath: workspace.candidateManifestPath,
      replacements: [{ target: "1-1", sourcePath: suppliedPath }],
      authorizationRef: "hui-preview-replacement:fixture",
      suppliedAt: "2026-08-31T21:00:00+08:00"
    });
    const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    const changedEntry = manifest.entries[0];
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const previewManifest = JSON.parse(
      await readFile(join(workspace.rootDir, prepared.manifestRelativePath), "utf8")
    );
    const previewBytes = await readFile(join(
      workspace.rootDir,
      prepared.siteRelativePath,
      "media",
      "exercises",
      workspace.routine.id,
      "1-1.png"
    ));

    expect(replaced).toMatchObject({ replaced: 1, targets: ["1-1"] });
    expect(manifest.captureManifestVersion).toBe(3);
    expect(changedEntry).toMatchObject({
      target: "1-1",
      width: 984,
      height: 671,
      sha256: sha256(suppliedBytes),
      crop: {
        kind: "css_object_fit_cover",
        aspectRatio: "16:9",
        objectPosition: "50% 50%"
      },
      origin: {
        mode: "direct_hui_supplied",
        suppliedBy: "Hui",
        authorizationRef: "hui-preview-replacement:fixture",
        suppliedAt: "2026-08-31T21:00:00+08:00"
      }
    });
    expect(await readFile(join(workspace.rootDir, changedEntry.candidatePath))).toEqual(suppliedBytes);
    expect(await readFile(untouchedPath)).toEqual(untouchedBefore);
    expect(previewBytes).toEqual(suppliedBytes);
    expect(previewManifest.images[0]).toMatchObject({
      sha256: sha256(suppliedBytes),
      width: 984,
      height: 671,
      crop: {
        kind: "css_object_fit_cover",
        aspectRatio: "16:9",
        objectPosition: "50% 50%"
      }
    });
  }, 30_000);

  it("accepts completed semantic-correction media for preview and Hui-supplied replacement", async () => {
    const pending = await previewWorkspace({ routineOverrides: { id: "pending-correction" } });
    await markCompletedSemanticCorrection(pending, { pending: true });
    await expect(preparePrepublishPreview({ ...pending, projectRoot: process.cwd() }))
      .rejects.toThrow("PREPUBLISH_CANDIDATES_INVALID");

    const corrupted = await previewWorkspace({
      routineOverrides: { id: "corrupted-correction-archive" }
    });
    await markCompletedSemanticCorrection(corrupted);
    await writeFile(join(
      corrupted.rootDir,
      "private-inputs",
      "captured-frame-semantic-corrections",
      corrupted.routine.id,
      "original-candidate.png"
    ), pngWithDimensions(1920, 1080, "changed-after-rebind"));
    await expect(preparePrepublishPreview({ ...corrupted, projectRoot: process.cwd() }))
      .rejects.toThrow("PREPUBLISH_CANDIDATES_INVALID");

    const workspace = await previewWorkspace({ routineOverrides: { id: "completed-correction" } });
    await markCompletedSemanticCorrection(workspace);
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    expect(prepared).toMatchObject({
      manifestRelativePath:
        "private-inputs/prepublish-previews/completed-correction/manifest.json",
      imageCount: 2
    });

    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const suppliedPath = join(suppliedDirectory, "replacement.png");
    const suppliedBytes = pngWithDimensions(1200, 800, "semantic-correction-hui-replacement");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(suppliedPath, suppliedBytes);
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );
    await replaceHuiSuppliedCandidates({
      rootDir: workspace.rootDir,
      manifestPath: workspace.candidateManifestPath,
      replacements: [{ target: "1-1", sourcePath: suppliedPath }],
      authorizationRef: "hui-preview-replacement:semantic-correction",
      suppliedAt: "2026-09-02T08:40:00.000Z"
    });
    const replacedManifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    expect(replacedManifest.captureManifestVersion).toBe(4);
    expect(replacedManifest.semanticCorrection.captureStatus).toBe("completed");
    expect(replacedManifest.entries[0].sha256).toBe(sha256(suppliedBytes));
  }, 30_000);

  it("rejects pending semantic-correction media at the Hui replacement boundary", async () => {
    const workspace = await previewWorkspace({
      routineOverrides: { id: "pending-correction-replacement" }
    });
    await markCompletedSemanticCorrection(workspace, { pending: true });
    const manifestBefore = await readFile(workspace.candidateManifestPath);
    const parsed = JSON.parse(manifestBefore);
    const candidateBytesBefore = await Promise.all(
      parsed.entries.map((entry) => readFile(join(workspace.rootDir, entry.candidatePath)))
    );
    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const suppliedPath = join(suppliedDirectory, "pending.png");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(suppliedPath, pngWithDimensions(1200, 800, "pending-replacement"));
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );

    await expect(replaceHuiSuppliedCandidates({
      rootDir: workspace.rootDir,
      manifestPath: workspace.candidateManifestPath,
      replacements: [{ target: "1-1", sourcePath: suppliedPath }],
      authorizationRef: "hui-preview-replacement:pending-correction",
      suppliedAt: "2026-09-02T08:40:00.000Z"
    })).rejects.toThrow("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");

    expect(await readFile(workspace.candidateManifestPath)).toEqual(manifestBefore);
    for (const [index, entry] of parsed.entries.entries()) {
      expect(await readFile(join(workspace.rootDir, entry.candidatePath)))
        .toEqual(candidateBytesBefore[index]);
    }
  });

  it.each(["audit", "review", "archive"])(
    "rejects a completed semantic correction with a changed %s binding before replacement",
    async (changedBinding) => {
      const workspace = await previewWorkspace({
        routineOverrides: { id: `changed-correction-${changedBinding}` }
      });
      await markCompletedSemanticCorrection(workspace);
      const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
      if (changedBinding === "audit") {
        const auditPath = join(workspace.rootDir, manifest.semanticCorrection.auditPath);
        const audit = JSON.parse(await readFile(auditPath, "utf8"));
        audit.target = "1-2";
        await writeFile(auditPath, stableJsonStringify(audit));
      } else if (changedBinding === "review") {
        const review = JSON.parse(await readFile(workspace.reviewPath, "utf8"));
        review.semanticCorrection.originalReviewJobId = "changed-original-review";
        const reviewBytes = Buffer.from(stableJsonStringify(review));
        await writeFile(workspace.reviewPath, reviewBytes);
        manifest.reviewSha256 = sha256(reviewBytes);
        await writeFile(workspace.candidateManifestPath, stableJsonStringify(manifest));
      } else {
        await writeFile(
          join(
            workspace.rootDir,
            manifest.semanticCorrection.originalCandidateArchivePath
          ),
          pngWithDimensions(1920, 1080, "changed-original-candidate")
        );
      }
      const manifestBefore = await readFile(workspace.candidateManifestPath);
      const parsed = JSON.parse(manifestBefore);
      const candidateBytesBefore = await Promise.all(
        parsed.entries.map((entry) => readFile(join(workspace.rootDir, entry.candidatePath)))
      );
      const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
      const suppliedPath = join(suppliedDirectory, `${changedBinding}.png`);
      await mkdir(suppliedDirectory, { recursive: true });
      await writeFile(suppliedPath, pngWithDimensions(1200, 800, changedBinding));
      const { replaceHuiSuppliedCandidates } = await import(
        "../../scripts/lib/hui-media-replacement.mjs"
      );

      await expect(replaceHuiSuppliedCandidates({
        rootDir: workspace.rootDir,
        manifestPath: workspace.candidateManifestPath,
        replacements: [{ target: "1-1", sourcePath: suppliedPath }],
        authorizationRef: `hui-preview-replacement:changed-${changedBinding}`,
        suppliedAt: "2026-09-02T08:40:00.000Z"
      })).rejects.toThrow("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");

      expect(await readFile(workspace.candidateManifestPath)).toEqual(manifestBefore);
      for (const [index, entry] of parsed.entries.entries()) {
        expect(await readFile(join(workspace.rootDir, entry.candidatePath)))
          .toEqual(candidateBytesBefore[index]);
      }
    }
  );

  it("removes replacement staging bytes when the atomic swap fails", async () => {
    const workspace = await previewWorkspace({ routineOverrides: { id: "failed-swap-cleanup" } });
    const manifestBefore = await readFile(workspace.candidateManifestPath);
    const parsed = JSON.parse(manifestBefore);
    const candidateBytesBefore = await Promise.all(
      parsed.entries.map((entry) => readFile(join(workspace.rootDir, entry.candidatePath)))
    );
    const candidateDirectory = dirname(workspace.candidateManifestPath);
    const rollbackDirectory =
      `${candidateDirectory}.before-hui-replacement-${sha256(manifestBefore).slice(0, 12)}`;
    await mkdir(rollbackDirectory, { recursive: true });
    await writeFile(join(rollbackDirectory, "collision"), "preserve");
    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const suppliedPath = join(suppliedDirectory, "failed-swap.png");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(suppliedPath, pngWithDimensions(1200, 800, "failed-swap"));
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );

    await expect(replaceHuiSuppliedCandidates({
      rootDir: workspace.rootDir,
      manifestPath: workspace.candidateManifestPath,
      replacements: [{ target: "1-1", sourcePath: suppliedPath }],
      authorizationRef: "hui-preview-replacement:failed-swap",
      suppliedAt: "2026-09-02T08:40:00.000Z"
    })).rejects.toThrow("HUI_MEDIA_REPLACEMENT_SWAP_FAILED");

    const stagingPrefix = `.${basename(candidateDirectory)}-replacement-`;
    const siblingNames = await readdir(dirname(candidateDirectory));
    expect(siblingNames.filter((name) => name.startsWith(stagingPrefix))).toEqual([]);
    expect(await readFile(workspace.candidateManifestPath)).toEqual(manifestBefore);
    for (const [index, entry] of parsed.entries.entries()) {
      expect(await readFile(join(workspace.rootDir, entry.candidatePath)))
        .toEqual(candidateBytesBefore[index]);
    }
  });

  it("rejects and cleans up a staged replacement manifest that fails reread verification", async () => {
    const workspace = await previewWorkspace({
      routineOverrides: { id: "manifest-write-divergence" }
    });
    const manifestBefore = await readFile(workspace.candidateManifestPath);
    const parsed = JSON.parse(manifestBefore);
    const candidateBytesBefore = await Promise.all(
      parsed.entries.map((entry) => readFile(join(workspace.rootDir, entry.candidatePath)))
    );
    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const suppliedPath = join(suppliedDirectory, "manifest-write-divergence.png");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(suppliedPath, pngWithDimensions(1200, 800, "manifest-write-divergence"));
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );

    replacementWriteFailure.routineId = workspace.routine.id;
    try {
      await expect(replaceHuiSuppliedCandidates({
        rootDir: workspace.rootDir,
        manifestPath: workspace.candidateManifestPath,
        replacements: [{ target: "1-1", sourcePath: suppliedPath }],
        authorizationRef: "hui-preview-replacement:manifest-write-divergence",
        suppliedAt: "2026-09-02T08:40:00.000Z"
      })).rejects.toThrow("HUI_MEDIA_REPLACEMENT_WRITE_VERIFY_FAILED: manifest.json");
    } finally {
      replacementWriteFailure.routineId = null;
    }

    const candidateDirectory = dirname(workspace.candidateManifestPath);
    const stagingPrefix = `.${basename(candidateDirectory)}-replacement-`;
    expect((await readdir(dirname(candidateDirectory))).filter(
      (name) => name.startsWith(stagingPrefix)
    )).toEqual([]);
    expect(await readFile(workspace.candidateManifestPath)).toEqual(manifestBefore);
    for (const [index, entry] of parsed.entries.entries()) {
      expect(await readFile(join(workspace.rootDir, entry.candidatePath)))
        .toEqual(candidateBytesBefore[index]);
    }
  });

  it("rejects an invalid Hui-supplied replacement batch before changing any candidate", async () => {
    const workspace = await previewWorkspace();
    const manifestBefore = await readFile(workspace.candidateManifestPath);
    const parsed = JSON.parse(manifestBefore);
    const candidateBytesBefore = await Promise.all(
      parsed.entries.map((entry) => readFile(join(workspace.rootDir, entry.candidatePath)))
    );
    const suppliedDirectory = join(workspace.rootDir, "hui-supplied");
    const validPath = join(suppliedDirectory, "valid.png");
    const invalidPath = join(suppliedDirectory, "invalid.png");
    await mkdir(suppliedDirectory, { recursive: true });
    await writeFile(validPath, pngWithDimensions(1122, 644, "valid"));
    await writeFile(invalidPath, Buffer.from("not-a-png"));
    const { replaceHuiSuppliedCandidates } = await import(
      "../../scripts/lib/hui-media-replacement.mjs"
    );

    await expect(replaceHuiSuppliedCandidates({
      rootDir: workspace.rootDir,
      manifestPath: workspace.candidateManifestPath,
      replacements: [
        { target: "1-1", sourcePath: validPath },
        { target: "1-2", sourcePath: invalidPath }
      ],
      authorizationRef: "hui-preview-replacement:invalid",
      suppliedAt: "2026-08-31T21:05:00+08:00"
    })).rejects.toThrow("HUI_MEDIA_REPLACEMENT_PNG_INVALID: 1-2");

    expect(await readFile(workspace.candidateManifestPath)).toEqual(manifestBefore);
    for (const [index, entry] of parsed.entries.entries()) {
      expect(await readFile(join(workspace.rootDir, entry.candidatePath)))
        .toEqual(candidateBytesBefore[index]);
    }
  });

  it("invalidates preview approval when the public Firebase configuration changes", async () => {
    const workspace = await previewWorkspace();
    const projectRoot = await rendererWorkspace();
    try {
      const prepared = await preparePrepublishPreview({ ...workspace, projectRoot });
      const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
      const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
      expect(manifest.rendererInputs.map(input => input.path)).toContain("public/firebase-config.json");
      const approved = await approvePrepublishPreview({
        rootDir: workspace.rootDir, projectRoot, manifestPath,
        compositeDigest: prepared.compositeDigest,
        approvalRef: "preview-approval:firebase-config-fixture",
        approvedAt: "2026-10-24T11:00:00+08:00"
      });
      await writeFile(join(projectRoot, "public/firebase-config.json"), "{}\n\n");
      await expect(promoteApprovedPreview({
        ...workspace, projectRoot, manifestPath,
        approvalPath: join(workspace.rootDir, approved.approvalRelativePath)
      })).rejects.toThrow("PREPUBLISH_PROMOTION_MANIFEST_MISMATCH");
      await expect(access(join(workspace.rootDir, "data/routines", `${workspace.routine.id}.json`)))
        .rejects.toThrow();
    } finally {
      await rm(projectRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("builds the real Vite preview twice with the exact staged images and stable manifest", async () => {
    const workspace = await previewWorkspace();
    const options = {
      ...workspace,
      projectRoot: process.cwd()
    };

    const first = await preparePrepublishPreview(options);
    const firstManifestBytes = await readFile(join(workspace.rootDir, first.manifestRelativePath));
    const firstManifest = JSON.parse(firstManifestBytes);
    const previewCatalog = JSON.parse(
      await readFile(join(workspace.rootDir, first.siteRelativePath, "data", "catalog.json"), "utf8")
    );
    const second = await preparePrepublishPreview(options);
    const secondManifestBytes = await readFile(join(workspace.rootDir, second.manifestRelativePath));

    expect(second.compositeDigest).toBe(first.compositeDigest);
    expect(secondManifestBytes).toEqual(firstManifestBytes);
    expect(previewCatalog).toMatchObject({ catalogVersion: 4, schemaVersion: 3, count: 1 });
    expect(previewCatalog.routines[0]).toMatchObject({ id: workspace.routine.id, status: "published" });
    expect(previewCatalog.routines[0].blocks[0].exercises.map(({ demonstrationImage }) => demonstrationImage.src))
      .toEqual([
        `/media/exercises/${workspace.routine.id}/1-1.png`,
        `/media/exercises/${workspace.routine.id}/1-2.png`
      ]);
    expect(firstManifest.state).toBe("AWAITING_HUI_PREVIEW_APPROVAL");
    expect(firstManifest.images).toHaveLength(2);
    expect(firstManifest.rendererInputs.length).toBeGreaterThan(5);
    expect(firstManifest.builtClientFiles.length).toBeGreaterThan(3);
    expect(firstManifest.compositeDigest).toMatch(/^[a-f0-9]{64}$/);
  }, 30_000);

  it("isolates simultaneous preview builds from the renderer's tool state and output", async () => {
    const left = await previewWorkspace();
    const right = await previewWorkspace();
    const projectRoot = await rendererWorkspace();
    const deploymentState = join(projectRoot, ".wrangler", "deploy", "config.json");
    const before = await readFile(deploymentState);
    const productionHtml = await readFile(join(projectRoot, "dist/client/index.html"));
    try {
      const results = await Promise.all([left, right].map(workspace =>
        preparePrepublishPreview({ ...workspace, projectRoot })
      ));
      for (const [index, workspace] of [left, right].entries()) {
        const result = results[index];
        const catalog = JSON.parse(await readFile(join(workspace.rootDir, result.siteRelativePath, "data/catalog.json")));
        expect(catalog.routines[0].id).toBe(workspace.routine.id);
        const repeated = await preparePrepublishPreview({ ...workspace, projectRoot });
        expect(repeated.compositeDigest).toBe(result.compositeDigest);
      }
      expect(await readFile(deploymentState)).toEqual(before);
      expect(await readFile(join(projectRoot, "dist/client/index.html"))).toEqual(productionHtml);
    } finally {
      await rm(projectRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("preserves the last complete preview when a rebuild fails", async () => {
    const workspace = await previewWorkspace();
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);
    const htmlPath = join(workspace.rootDir, prepared.siteRelativePath, "index.html");
    const before = [await readFile(manifestPath), await readFile(htmlPath)];
    const brokenRenderer = await mkdtemp(join(tmpdir(), "gym-broken-renderer-"));
    for (const path of ["index.html", "package.json", "package-lock.json"]) {
      await cp(join(process.cwd(), path), join(brokenRenderer, path));
    }
    await cp("src", join(brokenRenderer, "src"), { recursive: true });
    await writeFile(join(brokenRenderer, "vite.config.mjs"), 'throw new Error("fixture build failure");');
    await expect(preparePrepublishPreview({ ...workspace, projectRoot: brokenRenderer })).rejects.toThrow();
    expect(await readFile(manifestPath)).toEqual(before[0]);
    expect(await readFile(htmlPath)).toEqual(before[1]);
  }, 30_000);

  it("keeps simultaneous builds of the same routine deterministic", async () => {
    const workspace = await previewWorkspace();
    const options = { ...workspace, projectRoot: process.cwd() };
    const results = await Promise.all([preparePrepublishPreview(options), preparePrepublishPreview(options)]);
    expect(results[0]).toEqual(results[1]);
    const manifest = JSON.parse(await readFile(join(workspace.rootDir, results[0].manifestRelativePath)));
    expect((await readdir(join(workspace.rootDir, "private-inputs/prepublish-previews", workspace.routine.id))).sort())
      .toEqual(["manifest.json", "site"]);
    for (const file of manifest.builtClientFiles) {
      expect(sha256(await readFile(join(workspace.rootDir, manifest.siteRoot, file.path)))).toBe(file.sha256);
    }
  }, 30_000);

  it("does not read the generated public image cache when preparing a preview", async () => {
    const workspace = await previewWorkspace();
    const projectRoot = await rendererWorkspace();
    const generated = join(projectRoot, "public/media/exercises");
    await mkdir(generated, { recursive: true });
    await chmod(generated, 0);
    try {
      const result = await preparePrepublishPreview({ ...workspace, projectRoot });
      const catalog = JSON.parse(await readFile(join(workspace.rootDir, result.siteRelativePath, "data/catalog.json")));
      expect(catalog.routines[0].id).toBe(workspace.routine.id);
      expect(result.imageCount).toBe(2);
    } finally {
      await chmod(generated, 0o700);
      await rm(projectRoot, { recursive: true, force: true });
    }
  }, 30_000);

  it("records only a direct Hui approval for the exact current digest", async () => {
    const workspace = await previewWorkspace();
    const prepared = await preparePrepublishPreview({ ...workspace, projectRoot: process.cwd() });
    const manifestPath = join(workspace.rootDir, prepared.manifestRelativePath);

    await expect(approvePrepublishPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      manifestPath,
      compositeDigest: "0".repeat(64),
      approvalRef: "preview-approval:wrong",
      approvedAt: "2026-08-31T20:20:00+08:00"
    })).rejects.toThrow("PREPUBLISH_APPROVAL_DIGEST_MISMATCH");

    const approved = await approvePrepublishPreview({
      rootDir: workspace.rootDir,
      projectRoot: process.cwd(),
      manifestPath,
      compositeDigest: prepared.compositeDigest,
      approvalRef: "preview-approval:fixture",
      approvedAt: "2026-08-31T20:20:00+08:00"
    });
    const record = JSON.parse(
      await readFile(join(workspace.rootDir, approved.approvalRelativePath), "utf8")
    );
    expect(record).toMatchObject({
      approvalMode: "direct_hui",
      approvedBy: "Hui",
      approvalRef: "preview-approval:fixture",
      compositeDigest: prepared.compositeDigest
    });
  }, 30_000);
});
