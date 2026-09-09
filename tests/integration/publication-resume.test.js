import { execFile, spawnSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { continuePublication, inspectPublication } from "../../scripts/lib/publication-resume.mjs";
import { publicationResumeWorkspace } from "../helpers/publication-resume-workspace.js";
import { approvePrepublishPreview, preparePrepublishPreview } from "../../scripts/lib/prepublish-preview.mjs";
import { promoteApprovedPreview } from "../../scripts/lib/content-pipeline.mjs";

const script = resolve("scripts/resume-publication.mjs");
const roots = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function fixture(options) { const value = await publicationResumeWorkspace(options); roots.push(value.rootDir); return value; }
function invoke(workspace, extra = []) {
  const result = spawnSync(process.execPath, [script, "--url", workspace.url, ...extra], { cwd: workspace.rootDir, encoding: "utf8", timeout: 20000 });
  return { code: result.status, output: result.stdout, error: result.stderr, value: result.stdout ? JSON.parse(result.stdout) : null };
}
async function status(workspace) { return inspectPublication(workspace); }
async function continuation(workspace, expectedSnapshot) {
  try { return { code: 0, error: "", value: await continuePublication({ ...workspace, expectedSnapshot }) }; }
  catch (error) { return { code: 1, error: error.message, value: null }; }
}
async function preview(workspace, approved = false) {
  const result = await preparePrepublishPreview(workspace);
  if (approved) await approvePrepublishPreview({ ...workspace, compositeDigest: result.compositeDigest, approvalRef: "hui-resume-test" });
  return result;
}
async function privateSnapshot(root, prefix = "") {
  const result = {};
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = join(prefix, entry.name);
    if (entry.isDirectory()) Object.assign(result, await privateSnapshot(root, path));
    else result[path] = { bytes: (await readFile(join(root, path))).toString("base64"), mtime: (await stat(join(root, path))).mtimeMs };
  }
  return result;
}

describe("read-only publication resumption", () => {
  it("derives the next stage and preserves all private bytes and modification times", async () => {
    const workspace = await fixture();
    const before = await privateSnapshot(join(workspace.rootDir, "private-inputs"));
    const result = (await status(workspace));
    expect(result.status).toBe("READY_TO_PREPARE_PREVIEW");
    expect(result.completedStages).toEqual(["source_approved", "review_accepted", "candidates_verified"]);
    expect(result.budgets.review.recordedCompletions).toBe(1);
    expect(result.budgets.capture.recordedInvocations).toBe(1);
    expect(result.budgets.capture.remaining).toBeNull();
    expect(result.snapshotDigest).toMatch(/^[a-f0-9]{64}$/);
    expect((await status(workspace))).toEqual(result);
    expect(invoke(workspace)).toMatchObject({ code: 0, error: "", value: result });
    expect(await privateSnapshot(join(workspace.rootDir, "private-inputs"))).toEqual(before);
  });

  it("reports missing or uncertain evidence without proposing another extraction", async () => {
    const workspace = await fixture({ reviewed: false });
    let result = (await status(workspace));
    expect(result.status).toBe("RECONCILIATION_REQUIRED");
    expect(result.nextAction).toBe("RECONCILE_REVIEW");
    expect(result.budgets.review.remaining).toBeNull();
    await rm(workspace.draftPath);
    result = (await status(workspace));
    expect(result.nextAction).toBe("RECONCILE_EVIDENCE");
    expect(result.completedStages).toEqual(["source_approved"]);
  });

  it("preserves an incomplete capture attempt and never interprets absence as unused budget", async () => {
    const workspace = await fixture();
    const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    manifest.entries = [];
    manifest.captureAttempts[0].failures = [{ target: "1-1", message: "interrupted" }];
    await writeFile(workspace.candidateManifestPath, JSON.stringify(manifest));
    const result = (await status(workspace));
    expect(result.status).toBe("RECONCILIATION_REQUIRED");
    expect(result.nextAction).toBe("RECONCILE_CAPTURE");
    expect(result.budgets.capture.recordedInvocations).toBe(1);
    await rm(workspace.candidateManifestPath);
    const missing = (await status(workspace));
    expect(missing.nextAction).toBe("RECONCILE_CAPTURE");
    expect(missing.budgets.capture.recordedInvocations).toBeNull();
  });

  it("reuses a verified preview and keeps the direct Hui checkpoint", async () => {
    const workspace = await fixture();
    const built = await preview(workspace);
    expect((await status(workspace))).toMatchObject({ status: "AWAITING_HUI_PREVIEW_APPROVAL", nextAction: "REVIEW_PREVIEW", compositeDigest: built.compositeDigest });
    await approvePrepublishPreview({ ...workspace, compositeDigest: built.compositeDigest, approvalRef: "hui-resume-test" });
    expect((await status(workspace))).toMatchObject({ status: "READY_TO_PROMOTE", nextAction: "PROMOTE_APPROVED_PREVIEW" });
  });

  it.each(["input", "review", "image", "renderer", "approval"])("rejects stale %s before any resume action", async kind => {
    const workspace = await fixture();
    await preview(workspace, true);
    const paths = { input: workspace.inputPath, review: workspace.reviewPath,
      image: join(workspace.rootDir, "private-inputs/exercise-media-candidates/resume-routine/1-1.png"),
      renderer: join(workspace.rootDir, "src/main.js"), approval: workspace.approvalPath };
    await writeFile(paths[kind], "changed");
    const result = (await status(workspace));
    expect(result.status).toBe("BLOCKED");
    expect(result.nextAction).toBe("RECONCILE_ARTIFACTS");
    expect(result.blocker).toBeTruthy();
    expect(await readdir(join(workspace.rootDir, "data/routines"))).toEqual([]);
  });

  it("detects ambiguous drafts and source revocation", async () => {
    const workspace = await fixture();
    const duplicate = join(workspace.rootDir, "data/drafts/a1B2c3D4e5F--another.json");
    await writeFile(duplicate, await readFile(workspace.draftPath));
    expect((await status(workspace)).blocker).toMatch(/AMBIGUOUS/);
    await rm(duplicate);
    const registryPath = join(workspace.rootDir, "content/sources.json");
    const registry = JSON.parse(await readFile(registryPath, "utf8"));
    registry.sources[0].status = "rejected";
    await writeFile(registryPath, JSON.stringify(registry));
    expect((await status(workspace))).toMatchObject({ status: "BLOCKED", blocker: "RESUME_SOURCE_NOT_APPROVED" });
  });

  it("does not follow private input symlinks outside the workspace", async () => {
    const workspace = await fixture();
    const other = await fixture();
    await rm(workspace.inputPath);
    await symlink(other.inputPath, workspace.inputPath);
    expect((await status(workspace)).status).toBe("BLOCKED");
  });

  it("reports busy and abandoned locks without deleting them", async () => {
    const workspace = await fixture();
    const lock = join(workspace.rootDir, "content/.exercise-media-approval.lock");
    await mkdir(lock);
    expect((await status(workspace))).toMatchObject({ status: "BUSY", nextAction: "RECONCILE_LOCK" });
    expect((await stat(lock)).isDirectory()).toBe(true);
  });

  it("verifies completed publication despite later renderer changes and detects partial media installation", async () => {
    const workspace = await fixture();
    await preview(workspace, true);
    await promoteApprovedPreview(workspace);
    await writeFile(join(workspace.rootDir, "src/main.js"), "later renderer revision");
    expect((await status(workspace))).toMatchObject({ status: "PUBLISHED", nextAction: "NONE", deployment: "NOT_CHECKED" });
    await rm(join(workspace.rootDir, "content/exercise-media-assets/resume-routine/1-1.png"));
    expect((await status(workspace)).status).toBe("BLOCKED");
  });

  it("refuses malformed CLI input", async () => {
    const workspace = await fixture();
    expect(invoke(workspace, ["--url", workspace.url]).code).toBe(1);
    expect(invoke({ ...workspace, url: "https://example.com" }).code).toBe(1);
    expect(invoke(workspace, ["--continue"]).code).toBe(1);
  });

  it("does not resume an earlier complete image set after a failed recapture", async () => {
    const workspace = await fixture();
    const manifest = JSON.parse(await readFile(workspace.candidateManifestPath, "utf8"));
    manifest.invocationCount = 2;
    manifest.captureAttempts.push({ invocationCount: 2, failures: [{ target: "1-1", message: "interrupted" }], capturedTargets: [], skippedTargets: [] });
    await writeFile(workspace.candidateManifestPath, JSON.stringify(manifest));
    expect((await status(workspace))).toMatchObject({ status: "RECONCILIATION_REQUIRED", nextAction: "RECONCILE_CAPTURE" });
  });

  it("keeps terminal rejected evidence terminal", async () => {
    const workspace = await fixture({ reviewed: false });
    const draft = JSON.parse(await readFile(workspace.draftPath, "utf8"));
    draft.status = "rejected";
    await writeFile(workspace.draftPath, JSON.stringify(draft));
    expect((await status(workspace))).toMatchObject({ status: "BLOCKED", blocker: "RESUME_TERMINAL_DRAFT" });
  });
});

describe("bounded local continuation", () => {
  it("prepares a missing preview once and preserves it while waiting for Hui", async () => {
    const workspace = await fixture();
    const before = await status(workspace);
    const first = await continuation(workspace, before.snapshotDigest);
    expect(first.error).toBe("");
    expect(first.value).toMatchObject({ status: "AWAITING_HUI_PREVIEW_APPROVAL", performed: "PREPARE_PREVIEW" });
    const saved = await privateSnapshot(join(workspace.rootDir, "private-inputs"));
    const repeat = await continuation(workspace, first.value.snapshotDigest);
    expect(repeat.value).toMatchObject({ status: "AWAITING_HUI_PREVIEW_APPROVAL", performed: "NONE" });
    expect(await privateSnapshot(join(workspace.rootDir, "private-inputs"))).toEqual(saved);
    expect(await readdir(join(workspace.rootDir, "data/routines"))).toEqual([]);
  });

  it("promotes exact Hui approval once and makes a replay a verified no-op", async () => {
    const workspace = await fixture();
    await preview(workspace, true);
    const before = await status(workspace);
    const first = await continuation(workspace, before.snapshotDigest);
    expect(first.error).toBe("");
    expect(first.value).toMatchObject({ status: "PUBLISHED", performed: "PROMOTE_APPROVED_PREVIEW" });
    const publishedPath = join(workspace.rootDir, "data/routines/resume-routine.json");
    const saved = { bytes: await readFile(publishedPath), stat: await stat(publishedPath), media: await readFile(join(workspace.rootDir, "content/exercise-media.json")) };
    const repeated = await continuation(workspace, before.snapshotDigest);
    expect(repeated.value).toMatchObject({ status: "PUBLISHED", performed: "NONE" });
    expect(await readFile(publishedPath)).toEqual(saved.bytes);
    expect((await stat(publishedPath)).mtimeMs).toBe(saved.stat.mtimeMs);
    expect(await readFile(join(workspace.rootDir, "content/exercise-media.json"))).toEqual(saved.media);
  });

  it("refuses a stale snapshot before writing", async () => {
    const workspace = await fixture();
    const before = await status(workspace);
    await writeFile(workspace.inputPath, "changed authorized evidence");
    const saved = await privateSnapshot(join(workspace.rootDir, "private-inputs"));
    const result = await continuation(workspace, before.snapshotDigest);
    expect(result.code).toBe(1);
    expect(result.error).toContain("RESUME_SNAPSHOT_CHANGED");
    expect(await privateSnapshot(join(workspace.rootDir, "private-inputs"))).toEqual(saved);
  });

  it("does not replay uncertain review or capture work", async () => {
    for (const options of [{ reviewed: false }, { captured: false }]) {
      const workspace = await fixture(options);
      const before = await status(workspace);
      const saved = await privateSnapshot(join(workspace.rootDir, "private-inputs"));
      const result = await continuation(workspace, before.snapshotDigest);
      expect(result.code).toBe(1);
      expect(result.error).toContain("RESUME_NOT_ACTIONABLE");
      expect(await privateSnapshot(join(workspace.rootDir, "private-inputs"))).toEqual(saved);
    }
  });

  it("cannot duplicate promotion when two CLI continuations overlap", async () => {
    const workspace = await fixture();
    await preview(workspace, true);
    const before = await status(workspace);
    const run = () => new Promise(resolve => execFile(process.execPath, [script, "--url", workspace.url, "--continue", "--expect", before.snapshotDigest],
      { cwd: workspace.rootDir, timeout: 15000 }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr })));
    const results = await Promise.all([run(), run()]);
    expect(results.some(result => result.code === 0 && JSON.parse(result.stdout).status === "PUBLISHED")).toBe(true);
    expect((await status(workspace)).status).toBe("PUBLISHED");
    expect(await readdir(join(workspace.rootDir, "data/routines"))).toEqual(["resume-routine.json"]);
    const registry = JSON.parse(await readFile(join(workspace.rootDir, "content/exercise-media.json"), "utf8"));
    expect(registry.media).toHaveLength(1);
  });
});
