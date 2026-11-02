import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { rendererWorkspace } from "./renderer-workspace.js";
import { INPUT_TEXT, VIDEO_ID, routineFixture, sourceRegistry } from "./routine-fixtures.js";
import { acceptQwenReview, importDraft } from "../../scripts/lib/content-pipeline.mjs";
import { captureExerciseMediaCandidates } from "../../scripts/lib/exercise-media-capture.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");

export async function publicationResumeWorkspace({ reviewed = true, captured = true } = {}) {
  const rootDir = await rendererWorkspace();
  await rm(join(rootDir, "data/routines"), { recursive: true });
  await rm(join(rootDir, "content/exercise-media-assets"), { recursive: true });
  await rm(join(rootDir, "content/illustration-assets"), { recursive: true, force: true });
  await mkdir(join(rootDir, "data/routines"));
  await mkdir(join(rootDir, "private-inputs"));
  for (const [name, value] of Object.entries({
    "sources.json": sourceRegistry(),
    "exercise-media.json": { registryVersion: 2, media: [] },
    "exercise-illustrations.json": { registryVersion: 1, approval: null, entries: [] },
    "catalog-policy.json": { policyVersion: 1, status: "unconfirmed", targetPublishedRoutines: null }
  })) await writeFile(join(rootDir, "content", name), JSON.stringify(value));
  const candidate = routineFixture({ id: "resume-routine", inputSha256: hash(INPUT_TEXT) });
  const inputRelativePath = "private-inputs/resume-notes.txt";
  const draftRelativePath = `data/drafts/${VIDEO_ID}--${candidate.id}.json`;
  const reviewRelativePath = `data/reviews/${VIDEO_ID}--${candidate.id}.json`;
  const inputPath = join(rootDir, inputRelativePath);
  const draftPath = join(rootDir, draftRelativePath);
  const reviewPath = join(rootDir, reviewRelativePath);
  await writeFile(inputPath, INPUT_TEXT);
  await importDraft({ rootDir, inputText: JSON.stringify({ status: "READY_FOR_REVIEW", candidate, warnings: [] }) });
  if (reviewed) {
    const result = {
      reviewSchemaVersion: 2, verdict: "approve", summary: "The authorized notes support this routine.",
      checks: Object.fromEntries(["sourceIdentity", "routineMetadata", "exerciseOrder", "exerciseIdentity", "prescriptions", "timestamps", "movementCues", "safety"].map(key => [key, "supported"])),
      exerciseChecks: [{ name: "Goblet squat", status: "supported", evidenceRef: "00:10-00:40", note: "The authorized notes support this exercise." }],
      blockedReasons: []
    };
    const wrapper = { jobId: "qwen-resume-fixture", status: "completed", targetsVerified: true,
      rawOutput: JSON.stringify(result), attempts: [{ attempt: 1, purpose: "review", outcome: "completed", toolBoundaryVerified: true,
        toolCalls: [{ name: "read_file", path: inputRelativePath }, { name: "read_file", path: draftRelativePath }] }] };
    await acceptQwenReview({ rootDir, inputPath, draftPath, wrapperText: JSON.stringify(wrapper) });
  }
  if (reviewed && captured) {
    await captureExerciseMediaCandidates({ rootDir, inputPath, draftPath, reviewPath,
      permissionConfirmed: true, authorizationRef: "resume-fixture", captureFrame: async target => {
        const pngBytes = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.from("resume-fixture")]);
        return { pngBytes, sha256: hash(pngBytes), videoId: VIDEO_ID, reportedSeconds: target.requestedSeconds, playerState: "paused",
          width: 1920, height: 1080, decodedVideoWidth: 1920, decodedVideoHeight: 1080, lumaMean: 80, lumaStandardDeviation: 20 };
      } });
  }
  return { rootDir, projectRoot: rootDir, inputPath, draftPath, reviewPath, routineId: candidate.id,
    url: candidate.source.url, candidateManifestPath: join(rootDir, "private-inputs/exercise-media-candidates/resume-routine/manifest.json"),
    manifestPath: join(rootDir, "private-inputs/prepublish-previews/resume-routine/manifest.json"),
    approvalPath: join(rootDir, "private-inputs/prepublish-previews/resume-routine/approval.json") };
}
