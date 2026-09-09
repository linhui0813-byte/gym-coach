import { createHash } from "node:crypto";
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { parseYouTubeUrl } from "./youtube-evidence.mjs";
import { stableJsonStringify, validateRoutine } from "./routine-data.mjs";
import { promoteApprovedPreview, validateRepository, verifyReviewedSourceDraft } from "./content-pipeline.mjs";
import { preparePrepublishPreview, verifyApprovedPrepublishPreview, verifyPendingPrepublishPreview, verifyPrepublishCandidates } from "./prepublish-preview.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const fail = code => { throw new Error(code); };
const same = (left, right) => stableJsonStringify(left) === stableJsonStringify(right);

// The view is derived on every call. These fingerprints are returned, never
// saved as a second publication state or interpreted as an attempt reservation.
async function artifactReader(root) {
  const fingerprints = {};
  async function pathFor(path) {
    if (typeof path !== "string" || path.includes("\\")) fail("RESUME_PATH_INVALID");
    const absolute = resolve(root, path);
    if (!absolute.startsWith(`${root}${sep}`)) fail("RESUME_PATH_INVALID");
    try { await lstat(absolute); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      fingerprints[path] = null;
      return null;
    }
    if (await realpath(absolute) !== absolute) fail("RESUME_PATH_INVALID");
    return absolute;
  }
  async function read(path) {
    const absolute = await pathFor(path);
    if (!absolute) return null;
    const bytes = await readFile(absolute);
    fingerprints[path] = hash(bytes);
    return bytes;
  }
  async function json(path) {
    const bytes = await read(path);
    if (bytes === null) return null;
    try { return JSON.parse(bytes); } catch { fail("RESUME_JSON_INVALID"); }
  }
  async function list(path) {
    const absolute = await pathFor(path);
    if (!absolute) return [];
    const names = (await readdir(absolute)).sort();
    fingerprints[`${path}/`] = hash(stableJsonStringify(names));
    return names;
  }
  async function tree(path) {
    for (const name of await list(path)) {
      const child = `${path}/${name}`;
      const absolute = await pathFor(child);
      if (!absolute) fail("RESUME_ARTIFACT_CHANGED");
      if ((await lstat(absolute)).isDirectory()) await tree(child);
      else await read(child);
    }
  }
  return { fingerprints, pathFor, read, json, list, tree };
}

export async function inspectPublication({ rootDir = process.cwd(), url }) {
  const source = parseYouTubeUrl(url);
  const root = await realpath(rootDir);
  const files = await artifactReader(root);
  const result = {
    resumeVersion: 1, ...source, routineId: null, status: "RECONCILIATION_REQUIRED", completedStages: [],
    artifacts: {}, budgets: {
      extraction: { recordedCompletions: null, remaining: null },
      review: { recordedCompletions: null, remaining: null },
      capture: { recordedInvocations: null, remaining: null },
      note: "Saved records do not prove an interrupted attempt never started. Remaining budgets require reconciliation; resumption grants no new attempts."
    },
    nextAction: "RECONCILE_EVIDENCE", blocker: null, compositeDigest: null, deployment: "NOT_CHECKED"
  };
  const finish = (status, nextAction, blocker = null) => {
    Object.assign(result, { status, nextAction, blocker });
    return { ...result, snapshotDigest: hash(stableJsonStringify({ result, fingerprints: files.fingerprints })) };
  };
  try {
    const registry = await files.json("content/sources.json");
    const sources = registry?.sources?.filter(entry => entry.videoId === source.videoId) ?? [];
    if (sources.length > 1) fail("RESUME_SOURCE_AMBIGUOUS");
    if (sources.length !== 1 || sources[0].platform !== "youtube" || sources[0].canonicalUrl !== source.canonicalUrl || sources[0].status !== "approved") fail("RESUME_SOURCE_NOT_APPROVED");
    result.completedStages.push("source_approved");
    for (const path of ["content/.source-approval.lock", "content/.exercise-media-approval.lock"]) {
      if (await files.pathFor(path)) return finish("BUSY", "RECONCILE_LOCK", path);
    }
    const draftNames = (await files.list("data/drafts")).filter(name => name.startsWith(`${source.videoId}--`) && name.endsWith(".json"));
    if (draftNames.length > 1) fail("RESUME_DRAFT_AMBIGUOUS");
    const published = [];
    for (const name of (await files.list("data/routines")).filter(name => name.endsWith(".json"))) {
      const routine = await files.json(`data/routines/${name}`);
      if (routine?.source?.videoId === source.videoId) published.push({ routine, path: `data/routines/${name}` });
    }
    if (published.length > 1) fail("RESUME_PUBLICATION_AMBIGUOUS");
    let routine = null;
    let review = null;
    if (draftNames.length) {
      result.artifacts.draftPath = `data/drafts/${draftNames[0]}`;
      routine = await files.json(result.artifacts.draftPath);
      validateRoutine(routine);
      if (routine.source.videoId !== source.videoId || routine.source.url !== source.canonicalUrl || draftNames[0] !== `${source.videoId}--${routine.id}.json`) fail("RESUME_DRAFT_IDENTITY_MISMATCH");
      result.routineId = routine.id;
      if (routine.contentAuthority.mode !== "source_evidenced") fail("RESUME_SOURCE_EVIDENCE_REQUIRED");
      if (routine.status === "rejected") fail("RESUME_TERMINAL_DRAFT");
      result.artifacts.reviewPath = `data/reviews/${draftNames[0]}`;
      review = await files.json(result.artifacts.reviewPath);
      if (routine.status === "reviewed") {
        if (!review) fail("RESUME_ACCEPTED_REVIEW_MISSING");
        result.artifacts.inputPath = review.inputPath;
        await files.read(review.inputPath);
        await verifyReviewedSourceDraft({ rootDir: root, ...absolutePaths(root, result.artifacts) });
        result.completedStages.push("review_accepted");
        const correction = review.semanticCorrection ?? review.previewAmendment ?? review.leadingExerciseAmendment ?? review.goalCorrection;
        result.budgets.review.recordedCompletions = correction?.totalQwenCompletions ?? 1 + (review.contractRepair?.repairJobIds?.length ?? 0);
      } else if (review) fail("RESUME_REVIEW_LIFECYCLE_MISMATCH");
    }
    if (published.length) {
      const item = published[0];
      result.routineId = item.routine.id;
      result.artifacts.publishedPath = item.path;
      if (routine && (!review || !same({ ...routine, status: "published" }, item.routine))) fail("RESUME_PUBLICATION_MISMATCH");
      const media = await files.json("content/exercise-media.json");
      const entries = media?.media?.filter(entry => entry.routineId === item.routine.id) ?? [];
      const targets = item.routine.blocks.flatMap(block => block.exercises.map(exercise => `${block.order}-${exercise.order}`));
      if (entries.length !== targets.length || entries.some(entry => entry.approvedBy !== "Hui") ||
          !same(entries.map(entry => `${entry.blockOrder}-${entry.exerciseOrder}`).sort(), targets.sort())) fail("RESUME_PARTIAL_PUBLICATION");
      for (const entry of entries) await files.read(entry.assetPath);
      await validateRepository({ rootDir: root });
      result.completedStages.push("local_publication_verified");
      return finish("PUBLISHED", "NONE");
    }
    if (!routine) return finish("RECONCILIATION_REQUIRED", "RECONCILE_EVIDENCE");
    if (!review) return finish("RECONCILIATION_REQUIRED", "RECONCILE_REVIEW");

    const mediaRegistry = await files.json("content/exercise-media.json");
    if (mediaRegistry?.media?.some(entry => entry.routineId === routine.id) || await files.pathFor(`content/exercise-media-assets/${routine.id}`)) fail("RESUME_PARTIAL_PUBLICATION");
    const candidateDirectory = `private-inputs/exercise-media-candidates/${routine.id}`;
    result.artifacts.candidateManifestPath = `${candidateDirectory}/manifest.json`;
    const candidates = await files.json(result.artifacts.candidateManifestPath);
    await files.tree(candidateDirectory);
    if (!candidates) return finish("RECONCILIATION_REQUIRED", "RECONCILE_CAPTURE");
    const bindings = [["inputPath", "inputSha256"], ["draftPath", "draftSha256"], ["reviewPath", "reviewSha256"]];
    if (candidates.routineId !== routine.id || candidates.videoId !== source.videoId || bindings.some(([path, sha]) => candidates[path] !== result.artifacts[path] || candidates[sha] !== files.fingerprints[result.artifacts[path]])) fail("RESUME_CAPTURE_BINDING_MISMATCH");
    if (!Number.isInteger(candidates.invocationCount) || candidates.invocationCount < 1) fail("RESUME_CAPTURE_COUNT_INVALID");
    result.budgets.capture.recordedInvocations = candidates.invocationCount;
    const lastAttempt = candidates.captureAttempts?.at(-1);
    if (lastAttempt?.failures?.length || lastAttempt?.skippedTargets?.length) return finish("RECONCILIATION_REQUIRED", "RECONCILE_CAPTURE");
    const exerciseCount = routine.blocks.reduce((count, block) => count + block.exercises.length, 0);
    if (!Array.isArray(candidates.entries)) fail("RESUME_CAPTURE_INVALID");
    if (candidates.entries.length < exerciseCount) return finish("RECONCILIATION_REQUIRED", "RECONCILE_CAPTURE");
    await verifyPrepublishCandidates({ rootDir: root, ...absolutePaths(root, result.artifacts) });
    result.completedStages.push("candidates_verified");
    const previewDirectory = `private-inputs/prepublish-previews/${routine.id}`;
    result.artifacts.manifestPath = `${previewDirectory}/manifest.json`;
    result.artifacts.approvalPath = `${previewDirectory}/approval.json`;
    const names = await files.list(previewDirectory);
    if (names.includes(".build-lock")) return finish("BUSY", "RECONCILE_LOCK", `${previewDirectory}/.build-lock`);
    const manifest = await files.json(result.artifacts.manifestPath);
    const approval = await files.json(result.artifacts.approvalPath);
    for (const path of ["index.html", "package.json", "package-lock.json", "vite.config.mjs", "content/vocabularies.json"]) await files.read(path);
    await files.tree("src");
    if (!manifest) {
      if (approval || names.length) fail("RESUME_INCOMPLETE_PREVIEW");
      return finish("READY_TO_PREPARE_PREVIEW", "PREPARE_PREVIEW");
    }
    // Confine every retained path before asking the existing preview validator
    // to compare the reviewed evidence, candidates, renderer, and public bytes.
    await files.tree(`${previewDirectory}/site`);
    const paths = absolutePaths(root, result.artifacts);
    await verifyPendingPrepublishPreview({ rootDir: root, ...paths });
    result.compositeDigest = manifest.compositeDigest;
    result.completedStages.push("preview_verified");
    if (!approval) return finish("AWAITING_HUI_PREVIEW_APPROVAL", "REVIEW_PREVIEW");
    await verifyApprovedPrepublishPreview({ rootDir: root, ...paths });
    result.completedStages.push("hui_preview_approved");
    return finish("READY_TO_PROMOTE", "PROMOTE_APPROVED_PREVIEW");
  } catch (error) {
    const code = /^[A-Z][A-Z0-9_]+(?=:|$)/.exec(error.message)?.[0] ?? "RESUME_ARTIFACT_INVALID";
    return finish("BLOCKED", "RECONCILE_ARTIFACTS", code);
  }
}

function absolutePaths(root, artifacts) {
  return Object.fromEntries(Object.entries(artifacts).map(([key, path]) => [key, resolve(root, path)]));
}

export async function continuePublication({ rootDir = process.cwd(), url, expectedSnapshot }) {
  if (!/^[a-f0-9]{64}$/.test(expectedSnapshot ?? "")) fail("RESUME_EXPECTED_SNAPSHOT_REQUIRED");
  const current = await inspectPublication({ rootDir, url });
  // A verified completed publication is a no-op even when a caller replays the
  // snapshot from immediately before its successful promotion.
  if (current.status === "PUBLISHED") return { ...current, performed: "NONE" };
  if (current.snapshotDigest !== expectedSnapshot) fail("RESUME_SNAPSHOT_CHANGED");
  if (current.status === "AWAITING_HUI_PREVIEW_APPROVAL") return { ...current, performed: "NONE" };
  const options = { rootDir, ...absolutePaths(rootDir, current.artifacts) };
  if (current.status === "READY_TO_PREPARE_PREVIEW") {
    const first = await preparePrepublishPreview(options);
    const second = await preparePrepublishPreview(options);
    if (first.compositeDigest !== second.compositeDigest) fail("RESUME_PREVIEW_NOT_DETERMINISTIC");
  } else if (current.status === "READY_TO_PROMOTE") {
    // Existing promotion performs its own final hash checks and exclusive
    // writes. An overlapping caller cannot bypass those gates.
    await promoteApprovedPreview(options);
  } else {
    fail(`RESUME_NOT_ACTIONABLE: ${current.nextAction}`);
  }
  return { ...await inspectPublication({ rootDir, url }), performed: current.nextAction };
}
