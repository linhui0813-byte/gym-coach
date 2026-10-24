import { createHash } from "node:crypto";
import { verifyAdditionalCapture } from "./additional-capture.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { buildIsolatedSite, copyStaticPublic } from "./isolated-site-build.mjs";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify, validateRoutine } from "./routine-data.mjs";
import { captureTimestampMatchesEvidence } from "./capture-evidence.mjs";

const APPROVAL_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const APPROVAL_KEYS = [
  "prepublishApprovalVersion",
  "approvalMode",
  "approvedBy",
  "approvedAt",
  "approvalRef",
  "routineId",
  "videoId",
  "manifestPath",
  "compositeDigest"
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function portablePath(path) {
  return path.split(sep).join("/");
}

function exactKeys(value, expected) {
  return Boolean(
    value &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort())
  );
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

async function pathExists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function confinedExistingPath(rootDir, directory, targetPath, code) {
  const base = await realpath(join(rootDir, directory));
  const target = await realpath(resolve(targetPath));
  if (!isInside(base, target) || target === base) {
    throw new Error(`${code}: path must stay under ${directory}/`);
  }
  return target;
}

async function confinedOutputDirectory(rootDir, directory) {
  const root = await realpath(rootDir);
  const output = join(root, directory);
  await mkdir(output, { recursive: true });
  const confined = await realpath(output);
  if (!isInside(root, confined) || confined === root) {
    throw new Error(`PREPUBLISH_OUTPUT_INVALID: ${directory}/ escaped the workspace`);
  }
  return confined;
}

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  }));
  return nested.flat();
}

async function hashedFiles(directory, paths) {
  const result = [];
  for (const path of [...paths].sort()) {
    const bytes = await readFile(join(directory, ...path.split("/")));
    result.push({ path, sha256: sha256(bytes), size: bytes.length });
  }
  return result;
}

async function rendererInputs(projectRoot) {
  const fixed = ["index.html", "package.json", "package-lock.json", "vite.config.mjs"];
  try {
    await access(join(projectRoot, "public/firebase-config.json"));
    fixed.push("public/firebase-config.json");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const sourceFiles = (await filesUnder(join(projectRoot, "src")))
    .map((path) => portablePath(relative(projectRoot, path)));
  return hashedFiles(projectRoot, [...fixed, ...sourceFiles]);
}

function parseJson(bytes, code) {
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error(`${code}: expected valid JSON`);
  }
}

async function readReviewedTriple(rootDir, { inputPath, draftPath, reviewPath }) {
  const [input, draft, review] = await Promise.all([
    confinedExistingPath(rootDir, "private-inputs", inputPath, "PREPUBLISH_INPUT_INVALID"),
    confinedExistingPath(rootDir, join("data", "drafts"), draftPath, "PREPUBLISH_DRAFT_INVALID"),
    confinedExistingPath(rootDir, join("data", "reviews"), reviewPath, "PREPUBLISH_REVIEW_INVALID")
  ]);
  const [inputBytes, draftBytes, reviewBytes] = await Promise.all([
    readFile(input),
    readFile(draft),
    readFile(review)
  ]);
  const routine = parseJson(draftBytes, "PREPUBLISH_DRAFT_INVALID");
  const reviewRecord = parseJson(reviewBytes, "PREPUBLISH_REVIEW_INVALID");
  validateRoutine(routine);
  const inputRelativePath = portablePath(relative(rootDir, input));
  const draftRelativePath = portablePath(relative(rootDir, draft));
  const reviewRelativePath = portablePath(relative(rootDir, review));
  const expectedName = `${routine.source.videoId}--${routine.id}.json`;
  const curator = routine.contentAuthority.mode === "curator_authored";
  if (
    routine.status !== "reviewed" ||
    !routine.review ||
    basename(draft) !== expectedName ||
    basename(review) !== expectedName ||
    reviewRecord.verdict !== "approve" ||
    reviewRecord.routineId !== routine.id ||
    reviewRecord.videoId !== routine.source.videoId ||
    reviewRecord.draftPath !== draftRelativePath ||
    reviewRecord.reviewedDraftSha256 !== sha256(draftBytes) ||
    (curator ? reviewRecord.specificationPath : reviewRecord.inputPath) !== inputRelativePath ||
    (curator ? reviewRecord.specificationSha256 : reviewRecord.inputSha256) !== sha256(inputBytes) ||
    routine.provenance.inputSha256 !== sha256(inputBytes)
  ) {
    throw new Error("PREPUBLISH_REVIEW_INVALID: reviewed triple hash or identity mismatch");
  }
  return {
    routine,
    reviewRecord,
    inputBytes,
    draftBytes,
    reviewBytes,
    inputRelativePath,
    draftRelativePath,
    reviewRelativePath
  };
}

async function readCandidateSet(rootDir, candidateManifestPath, triple) {
  const manifestPath = await confinedExistingPath(
    rootDir,
    join("private-inputs", "exercise-media-candidates"),
    candidateManifestPath,
    "PREPUBLISH_CANDIDATES_INVALID"
  );
  const manifestBytes = await readFile(manifestPath);
  const manifest = parseJson(manifestBytes, "PREPUBLISH_CANDIDATES_INVALID");
  const exercises = triple.routine.blocks.flatMap((block) =>
    block.exercises.map((exercise) => ({ block, exercise }))
  );
  const completedAdditionalCapture = await verifyAdditionalCapture(rootDir, manifest);
  let completedCorrectionValid = true;
  if (manifest.captureManifestVersion === 4) {
    const correction = manifest.semanticCorrection;
    const reviewedCorrection = triple.reviewRecord.semanticCorrection;
    completedCorrectionValid = Boolean(
      exactKeys(correction, [
        "schemaVersion",
        "kind",
        "target",
        "auditPath",
        "auditSha256",
        "originalManifestSha256",
        "originalCandidateArchivePath",
        "reboundAt",
        "captureRemaining",
        "captureStatus",
        "captureInvocation"
      ]) &&
      correction.schemaVersion === 1 &&
      correction.kind === "captured_frame_semantic_correction" &&
      /^[1-9]\d*-[1-9]\d*$/.test(String(correction.target)) &&
      SHA256.test(String(correction.auditSha256)) &&
      SHA256.test(String(correction.originalManifestSha256)) &&
      manifest.invocationCount === 4 &&
      correction.captureRemaining === false &&
      correction.captureStatus === "completed" &&
      correction.captureInvocation === 4 &&
      reviewedCorrection?.schemaVersion === 1 &&
      reviewedCorrection.kind === correction.kind &&
      reviewedCorrection.target === correction.target &&
      reviewedCorrection.auditPath === correction.auditPath &&
      reviewedCorrection.auditSha256 === correction.auditSha256 &&
      triple.routine.contentAuthority.mode === "source_evidenced"
    );
    if (completedCorrectionValid) {
      try {
        const [auditPath, archivePath] = await Promise.all([
          confinedExistingPath(
            rootDir,
            join("private-inputs", "captured-frame-semantic-corrections"),
            join(rootDir, ...correction.auditPath.split("/")),
            "PREPUBLISH_CANDIDATES_INVALID"
          ),
          confinedExistingPath(
            rootDir,
            join("private-inputs", "captured-frame-semantic-corrections"),
            join(rootDir, ...correction.originalCandidateArchivePath.split("/")),
            "PREPUBLISH_CANDIDATES_INVALID"
          )
        ]);
        const auditBytes = await readFile(auditPath);
        const audit = parseJson(auditBytes, "PREPUBLISH_CANDIDATES_INVALID");
        const archiveBytes = await readFile(archivePath);
        completedCorrectionValid =
          sha256(auditBytes) === correction.auditSha256 &&
          audit.correctionSchemaVersion === 1 &&
          audit.correctionKind === correction.kind &&
          audit.routineId === triple.routine.id &&
          audit.videoId === triple.routine.source.videoId &&
          audit.target === correction.target &&
          audit.frame?.manifestSha256 === correction.originalManifestSha256 &&
          audit.frame?.sha256 === sha256(archiveBytes) &&
          audit.original?.reviewJobId === reviewedCorrection.originalReviewJobId;
      } catch {
        completedCorrectionValid = false;
      }
    }
  }
  let completedAmendmentValid = true;
  if (manifest.captureManifestVersion === 5) {
    const amendment = manifest.previewAmendment;
    const reviewedAmendment = triple.reviewRecord.previewAmendment;
    completedAmendmentValid = Boolean(
      exactKeys(amendment, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "rejectedPreviewDigest",
        "originalManifestSha256",
        "originalTargetFourArchivePath",
        "originalTargetFourSha256",
        "reboundAt",
        "suppliedTarget",
        "captureTarget",
        "pendingTargets",
        "captureRemaining",
        "captureStatus",
        "captureInvocation"
      ]) &&
      amendment.schemaVersion === 1 &&
      amendment.kind === "rejected_preview_evidence_amendment" &&
      amendment.suppliedTarget === "1-4" &&
      amendment.captureTarget === "1-5" &&
      SHA256.test(String(amendment.auditSha256)) &&
      SHA256.test(String(amendment.rejectedPreviewDigest)) &&
      SHA256.test(String(amendment.originalManifestSha256)) &&
      SHA256.test(String(amendment.originalTargetFourSha256)) &&
      manifest.invocationCount === 5 &&
      amendment.captureRemaining === false &&
      amendment.captureStatus === "completed" &&
      amendment.captureInvocation === 5 &&
      Array.isArray(amendment.pendingTargets) &&
      amendment.pendingTargets.length === 0 &&
      reviewedAmendment?.schemaVersion === 1 &&
      reviewedAmendment.kind === amendment.kind &&
      reviewedAmendment.auditPath === amendment.auditPath &&
      reviewedAmendment.auditSha256 === amendment.auditSha256 &&
      reviewedAmendment.rejectedPreviewDigest === amendment.rejectedPreviewDigest &&
      reviewedAmendment.targetFour === amendment.suppliedTarget &&
      reviewedAmendment.targetFive === amendment.captureTarget &&
      reviewedAmendment.totalQwenCompletions === 4 &&
      triple.routine.contentAuthority.mode === "source_evidenced"
    );
    if (completedAmendmentValid) {
      try {
        const [auditPath, archivedTargetPath] = await Promise.all([
          confinedExistingPath(
            rootDir,
            join("private-inputs", "rejected-preview-evidence-amendments"),
            join(rootDir, ...amendment.auditPath.split("/")),
            "PREPUBLISH_CANDIDATES_INVALID"
          ),
          confinedExistingPath(
            rootDir,
            join("private-inputs", "rejected-preview-evidence-amendments"),
            join(rootDir, ...amendment.originalTargetFourArchivePath.split("/")),
            "PREPUBLISH_CANDIDATES_INVALID"
          )
        ]);
        const auditBytes = await readFile(auditPath);
        const audit = parseJson(auditBytes, "PREPUBLISH_CANDIDATES_INVALID");
        completedAmendmentValid =
          sha256(auditBytes) === amendment.auditSha256 &&
          sha256(await readFile(archivedTargetPath)) === amendment.originalTargetFourSha256 &&
          audit.amendmentSchemaVersion === 1 &&
          audit.amendmentKind === amendment.kind &&
          audit.routineId === triple.routine.id &&
          audit.videoId === triple.routine.source.videoId &&
          audit.original?.mediaManifestSha256 === amendment.originalManifestSha256 &&
          audit.original?.rejectedPreviewDigest === amendment.rejectedPreviewDigest;
      } catch {
        completedAmendmentValid = false;
      }
    }
  }
  let completedLeadingExerciseAmendmentValid = true;
  if (manifest.captureManifestVersion === 6) {
    const amendment = manifest.leadingExerciseAmendment;
    const reviewedAmendment = triple.reviewRecord.leadingExerciseAmendment;
    completedLeadingExerciseAmendmentValid = Boolean(
      exactKeys(amendment, [
        "schemaVersion",
        "kind",
        "auditPath",
        "auditSha256",
        "rejectedPreviewDigest",
        "originalManifestSha256",
        "originalCandidatesArchivePath",
        "originalCandidatesTreeSha256",
        "insertedTarget",
        "shiftedTargets",
        "suppliedCalfSha256",
        "suppliedCurlSha256",
        "originalInvocationCount",
        "captureInvocationAdded",
        "reboundAt"
      ]) &&
      amendment.schemaVersion === 1 &&
      amendment.kind === "rejected_preview_leading_exercise_amendment" &&
      amendment.insertedTarget === "1-1" &&
      JSON.stringify(amendment.shiftedTargets) === JSON.stringify(["1-1", "1-6"]) &&
      SHA256.test(String(amendment.auditSha256)) &&
      SHA256.test(String(amendment.rejectedPreviewDigest)) &&
      SHA256.test(String(amendment.originalManifestSha256)) &&
      SHA256.test(String(amendment.originalCandidatesTreeSha256)) &&
      SHA256.test(String(amendment.suppliedCalfSha256)) &&
      SHA256.test(String(amendment.suppliedCurlSha256)) &&
      manifest.invocationCount === 2 &&
      amendment.originalInvocationCount === 2 &&
      amendment.captureInvocationAdded === false &&
      reviewedAmendment?.schemaVersion === 1 &&
      reviewedAmendment.kind === amendment.kind &&
      reviewedAmendment.auditPath === amendment.auditPath &&
      reviewedAmendment.auditSha256 === amendment.auditSha256 &&
      reviewedAmendment.rejectedPreviewDigest === amendment.rejectedPreviewDigest &&
      reviewedAmendment.insertedTarget === amendment.insertedTarget &&
      JSON.stringify(reviewedAmendment.shiftedTargets) ===
        JSON.stringify(amendment.shiftedTargets) &&
      reviewedAmendment.suppliedImageSha256 === amendment.suppliedCalfSha256 &&
      reviewedAmendment.totalQwenCompletions >= 2 &&
      reviewedAmendment.totalQwenCompletions <= 4 &&
      triple.routine.contentAuthority.mode === "source_evidenced"
    );
    if (completedLeadingExerciseAmendmentValid) {
      try {
        const auditPath = await confinedExistingPath(
          rootDir,
          join("private-inputs", "rejected-preview-leading-exercise-amendments"),
          join(rootDir, ...amendment.auditPath.split("/")),
          "PREPUBLISH_CANDIDATES_INVALID"
        );
        const auditBytes = await readFile(auditPath);
        const audit = parseJson(auditBytes, "PREPUBLISH_CANDIDATES_INVALID");
        const suppliedPath = await confinedExistingPath(
          rootDir,
          join("private-inputs", "rejected-preview-leading-exercise-amendments"),
          join(
            rootDir,
            "private-inputs",
            "rejected-preview-leading-exercise-amendments",
            triple.routine.id,
            "supplied-standing-machine-calf-raise.png"
          ),
          "PREPUBLISH_CANDIDATES_INVALID"
        );
        completedLeadingExerciseAmendmentValid =
          sha256(auditBytes) === amendment.auditSha256 &&
          sha256(await readFile(suppliedPath)) === amendment.suppliedCalfSha256 &&
          audit.amendmentSchemaVersion === 1 &&
          audit.amendmentKind === amendment.kind &&
          audit.routineId === triple.routine.id &&
          audit.videoId === triple.routine.source.videoId &&
          audit.original?.mediaManifestSha256 === amendment.originalManifestSha256 &&
          audit.original?.candidatesTreeSha256 === amendment.originalCandidatesTreeSha256 &&
          audit.original?.rejectedPreviewDigest === amendment.rejectedPreviewDigest &&
          audit.suppliedImages?.standingMachineCalfRaise?.sha256 ===
            amendment.suppliedCalfSha256 &&
          audit.suppliedImages?.standingSingleLegCurl?.sha256 ===
            amendment.suppliedCurlSha256;
      } catch {
        completedLeadingExerciseAmendmentValid = false;
      }
    }
  }
  if (
    ![2, 3, 4, 5, 6].includes(manifest.captureManifestVersion) ||
    !completedCorrectionValid ||
    !completedAmendmentValid ||
    !completedLeadingExerciseAmendmentValid ||
    manifest.routineId !== triple.routine.id ||
    manifest.videoId !== triple.routine.source.videoId ||
    manifest.inputPath !== triple.inputRelativePath ||
    manifest.inputSha256 !== sha256(triple.inputBytes) ||
    manifest.draftPath !== triple.draftRelativePath ||
    manifest.draftSha256 !== sha256(triple.draftBytes) ||
    manifest.reviewPath !== triple.reviewRelativePath ||
    manifest.reviewSha256 !== sha256(triple.reviewBytes) ||
    !Number.isInteger(manifest.invocationCount) ||
    manifest.invocationCount < 1 ||
    manifest.invocationCount > (
      manifest.captureManifestVersion === 6 ? 2 :
      manifest.captureManifestVersion === 5 ? 5 :
        manifest.captureManifestVersion === 4 ? 4 : completedAdditionalCapture ? 6 : 3
    ) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length !== exercises.length
  ) {
    throw new Error("PREPUBLISH_CANDIDATES_INVALID: manifest binding or completeness mismatch");
  }

  const images = [];
  for (const [index, { block, exercise }] of exercises.entries()) {
    const entry = manifest.entries[index];
    const target = `${block.order}-${exercise.order}`;
    if (Number.isInteger(exercise.evidence?.startSeconds) && exercise.evidence.endSeconds === null &&
        entry.origin?.mode !== "direct_hui_supplied" && (
          entry.evidenceStartSeconds !== exercise.evidence.startSeconds ||
          entry.evidenceEndSeconds !== null ||
          entry.requestedSeconds !== exercise.evidence.startSeconds ||
          !captureTimestampMatchesEvidence(entry.reportedSeconds, exercise.evidence.startSeconds, null)
        )) {
      throw new Error(`PREPUBLISH_CANDIDATE_TIMESTAMP_INVALID: ${target}`);
    }
    if (
      entry.target !== target ||
      entry.blockOrder !== block.order ||
      entry.exerciseOrder !== exercise.order ||
      entry.exerciseName !== exercise.name ||
      !Number.isInteger(entry.width) ||
      !Number.isInteger(entry.height) ||
      entry.width < 1 ||
      entry.height < 1 ||
      entry.width > 8192 ||
      entry.height > 8192
    ) {
      throw new Error(`PREPUBLISH_CANDIDATES_INVALID: ordered entry mismatch for ${target}`);
    }
    if (
      [5, 6].includes(manifest.captureManifestVersion) &&
      !["captured", "direct_hui_supplied"].includes(entry.origin?.mode ?? "captured")
    ) {
      throw new Error(`PREPUBLISH_CANDIDATES_INVALID: origin mismatch for ${target}`);
    }
    const candidatePath = await confinedExistingPath(
      rootDir,
      join("private-inputs", "exercise-media-candidates"),
      join(rootDir, ...entry.candidatePath.split("/")),
      "PREPUBLISH_CANDIDATE_PATH_INVALID"
    );
    const bytes = await readFile(candidatePath);
    if (sha256(bytes) !== entry.sha256) {
      throw new Error(`PREPUBLISH_CANDIDATE_HASH_MISMATCH: ${target}`);
    }
    const crop = entry.crop ?? (
      entry.width * 9 === entry.height * 16
        ? { kind: "full_frame", aspectRatio: "16:9" }
        : {
            kind: "css_object_fit_cover",
            aspectRatio: "16:9",
            objectPosition: "50% 50%"
          }
    );
    if (
      crop?.aspectRatio !== "16:9" ||
      !(
        crop.kind === "full_frame" ||
        (crop.kind === "css_object_fit_cover" && crop.objectPosition === "50% 50%")
      )
    ) {
      throw new Error(`PREPUBLISH_CANDIDATE_CROP_INVALID: ${target}`);
    }
    images.push({
      target,
      blockOrder: block.order,
      exerciseOrder: exercise.order,
      exerciseName: exercise.name,
      candidatePath: entry.candidatePath,
      sha256: entry.sha256,
      width: entry.width,
      height: entry.height,
      crop,
      bytes
    });
  }
  return {
    manifest,
    manifestPath,
    manifestRelativePath: portablePath(relative(rootDir, manifestPath)),
    manifestBytes,
    images
  };
}

function publicationShapedRoutine(routine, images) {
  const preview = structuredClone(routine);
  preview.status = "published";
  if (preview.contentAuthority.mode === "curator_authored") {
    preview.contentAuthority.approvalRef = "preview-pending:direct-hui";
    preview.contentAuthority.previewDigest = "0".repeat(64);
  }
  const byTarget = new Map(images.map((image) => [image.target, image]));
  for (const block of preview.blocks) {
    for (const exercise of block.exercises) {
      const image = byTarget.get(`${block.order}-${exercise.order}`);
      exercise.demonstrationImage = {
        src: `/media/exercises/${preview.id}/${image.target}.png`,
        alt: `Exercise demonstration: ${exercise.name}`
      };
    }
  }
  return preview;
}

async function withPreviewWorkspace(previewDirectory, operation) {
  const lock = join(previewDirectory, ".build-lock");
  const deadline = Date.now() + 120000;
  while (true) {
    try { await mkdir(lock); break; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (Date.now() >= deadline) throw new Error("PREPUBLISH_BUILD_BUSY: another build owns this preview");
      await delay(100);
    }
  }
  let workspace;
  let preserve = false;
  try {
    workspace = await mkdtemp(join(previewDirectory, ".build-"));
    return await operation(workspace);
  } catch (error) {
    preserve = error.preserveWorkspace === true;
    throw error;
  } finally {
    try {
      if (workspace && !preserve) await rm(workspace, { recursive: true, force: true });
    } finally {
      await rm(lock, { recursive: true });
    }
  }
}

async function installPreview(workspace, previewDirectory) {
  const site = join(previewDirectory, "site");
  const stagedSite = join(workspace, "site");
  const backup = join(workspace, "previous-site");
  const hadSite = await pathExists(site);
  if (hadSite) await rename(site, backup);
  let installed = false;
  try {
    await rename(stagedSite, site);
    installed = true;
    await rename(join(workspace, "manifest.json"), join(previewDirectory, "manifest.json"));
  } catch (error) {
    try {
      if (installed) await rename(site, stagedSite);
      if (hadSite) await rename(backup, site);
    } catch (rollbackError) {
      throw Object.assign(new AggregateError([error, rollbackError], `PREPUBLISH_ROLLBACK_FAILED: preserved ${workspace}`), { preserveWorkspace: true });
    }
    throw error;
  }
}

function manifestDigest(manifestWithoutDigest) {
  return sha256(stableJsonStringify(manifestWithoutDigest));
}

export async function verifyPrepublishCandidates({ rootDir = process.cwd(), inputPath, draftPath, reviewPath, candidateManifestPath }) {
  const root = await realpath(rootDir);
  const triple = await readReviewedTriple(root, { inputPath, draftPath, reviewPath });
  return readCandidateSet(root, candidateManifestPath, triple);
}

export async function preparePrepublishPreview({
  rootDir = process.cwd(),
  projectRoot = rootDir,
  inputPath,
  draftPath,
  reviewPath,
  candidateManifestPath
}) {
  const resolvedRoot = await realpath(rootDir);
  const resolvedProjectRoot = await realpath(projectRoot);
  const triple = await readReviewedTriple(resolvedRoot, { inputPath, draftPath, reviewPath });
  const candidates = await readCandidateSet(resolvedRoot, candidateManifestPath, triple);
  const previewDirectory = await confinedOutputDirectory(
    resolvedRoot,
    join("private-inputs", "prepublish-previews", triple.routine.id)
  );
  return withPreviewWorkspace(previewDirectory, async workspace => {
    const publicDirectory = join(workspace, ".staged-public");
    const outputDirectory = join(workspace, "site");
    await mkdir(publicDirectory, { recursive: true });
    const projectPublic = join(resolvedProjectRoot, "public");
    await copyStaticPublic(projectPublic, publicDirectory);

    const previewRoutine = publicationShapedRoutine(triple.routine, candidates.images);
    const catalog = {
      catalogVersion: 4,
      schemaVersion: 3,
      count: 1,
      routines: [previewRoutine]
    };
    await mkdir(join(publicDirectory, "data"), { recursive: true });
    await writeFile(join(publicDirectory, "data", "catalog.json"), stableJsonStringify(catalog));
    for (const image of candidates.images) {
      const output = join(publicDirectory, "media", "exercises", triple.routine.id, `${image.target}.png`);
      await mkdir(join(output, ".."), { recursive: true });
      await writeFile(output, image.bytes, { flag: "wx" });
    }

    await buildIsolatedSite({
      projectRoot: resolvedProjectRoot,
      publicDirectory,
      outputDirectory
    });
    await rm(publicDirectory, { recursive: true, force: true });
    const clientDirectory = join(outputDirectory, "client");
    const builtRoot = await pathExists(clientDirectory) ? clientDirectory : outputDirectory;
    const builtClientFiles = await hashedFiles(
      builtRoot,
      (await filesUnder(builtRoot)).map((path) => portablePath(relative(builtRoot, path)))
    );
    const inputs = await rendererInputs(resolvedProjectRoot);
    const installedRoot = join(previewDirectory, "site", relative(outputDirectory, builtRoot));
    const manifestWithoutDigest = {
      prepublishManifestVersion: 1,
      state: "AWAITING_HUI_PREVIEW_APPROVAL",
      routineId: triple.routine.id,
      videoId: triple.routine.source.videoId,
      inputPath: triple.inputRelativePath,
      inputSha256: sha256(triple.inputBytes),
      draftPath: triple.draftRelativePath,
      draftSha256: sha256(triple.draftBytes),
      reviewPath: triple.reviewRelativePath,
      reviewSha256: sha256(triple.reviewBytes),
      candidateManifestPath: candidates.manifestRelativePath,
      candidateManifestSha256: sha256(candidates.manifestBytes),
      siteRoot: portablePath(relative(resolvedRoot, installedRoot)),
      images: candidates.images.map(({ bytes: _bytes, ...image }) => image),
      rendererInputs: inputs,
      builtClientFiles
    };
    const manifest = {
      ...manifestWithoutDigest,
      compositeDigest: manifestDigest(manifestWithoutDigest)
    };
    const manifestPath = join(previewDirectory, "manifest.json");
    const manifestBytes = stableJsonStringify(manifest);
    const stagedManifest = join(workspace, "manifest.json");
    await writeFile(stagedManifest, manifestBytes, { flag: "wx" });
    if (await readFile(stagedManifest, "utf8") !== manifestBytes) {
      throw new Error("PREPUBLISH_MANIFEST_WRITE_FAILED");
    }
    await installPreview(workspace, previewDirectory);
    return {
      manifestRelativePath: portablePath(relative(resolvedRoot, manifestPath)),
      siteRelativePath: portablePath(relative(resolvedRoot, installedRoot)),
      compositeDigest: manifest.compositeDigest,
      imageCount: manifest.images.length
    };
  });
}

async function verifyManifestFiles(rootDir, projectRoot, manifest) {
  const checks = [
    [manifest.inputPath, manifest.inputSha256],
    [manifest.draftPath, manifest.draftSha256],
    [manifest.reviewPath, manifest.reviewSha256],
    [manifest.candidateManifestPath, manifest.candidateManifestSha256]
  ];
  for (const [path, expected] of checks) {
    if (sha256(await readFile(join(rootDir, ...path.split("/")))) !== expected) {
      throw new Error("PREPUBLISH_APPROVAL_BOUND_BYTES_CHANGED");
    }
  }
  for (const image of manifest.images) {
    if (sha256(await readFile(join(rootDir, ...image.candidatePath.split("/")))) !== image.sha256) {
      throw new Error("PREPUBLISH_APPROVAL_BOUND_BYTES_CHANGED");
    }
  }
  for (const input of manifest.rendererInputs) {
    if (sha256(await readFile(join(projectRoot, ...input.path.split("/")))) !== input.sha256) {
      throw new Error("PREPUBLISH_APPROVAL_BOUND_BYTES_CHANGED");
    }
  }
  for (const file of manifest.builtClientFiles) {
    if (sha256(await readFile(join(rootDir, ...manifest.siteRoot.split("/"), ...file.path.split("/")))) !== file.sha256) {
      throw new Error("PREPUBLISH_APPROVAL_BOUND_BYTES_CHANGED");
    }
  }
}

export async function verifyApprovedPrepublishPreview(options) {
  return verifyPrepublishPreview(options, true);
}

export async function verifyPendingPrepublishPreview(options) {
  return verifyPrepublishPreview(options, false);
}

async function verifyPrepublishPreview({
  rootDir = process.cwd(),
  projectRoot = rootDir,
  inputPath,
  draftPath,
  reviewPath,
  manifestPath,
  approvalPath
}, requireApproval) {
  if (!inputPath || !draftPath || !reviewPath || !manifestPath || (requireApproval && !approvalPath)) {
    throw new Error(
      "PREPUBLISH_PROMOTION_USAGE: inputPath, draftPath, reviewPath, manifestPath, and approvalPath are required"
    );
  }
  const resolvedRoot = await realpath(rootDir);
  const resolvedProjectRoot = await realpath(projectRoot);
  const confinedManifest = await confinedExistingPath(
    resolvedRoot,
    join("private-inputs", "prepublish-previews"),
    manifestPath,
    "PREPUBLISH_PROMOTION_MANIFEST_PATH_INVALID"
  );
  const confinedApproval = requireApproval ? await confinedExistingPath(
    resolvedRoot,
    join("private-inputs", "prepublish-previews"),
    approvalPath,
    "PREPUBLISH_PROMOTION_APPROVAL_PATH_INVALID"
  ) : null;
  if (
    basename(confinedManifest) !== "manifest.json" ||
    (requireApproval && (basename(confinedApproval) !== "approval.json" ||
    resolve(confinedManifest, "..") !== resolve(confinedApproval, "..")))
  ) {
    throw new Error("PREPUBLISH_PROMOTION_APPROVAL_MISMATCH");
  }

  const manifest = parseJson(
    await readFile(confinedManifest),
    "PREPUBLISH_PROMOTION_MANIFEST_INVALID"
  );
  const approval = requireApproval ? parseJson(
    await readFile(confinedApproval),
    "PREPUBLISH_PROMOTION_APPROVAL_INVALID"
  ) : null;
  const { compositeDigest, ...manifestWithoutDigest } = manifest;
  if (
    manifest.prepublishManifestVersion !== 1 ||
    manifest.state !== "AWAITING_HUI_PREVIEW_APPROVAL" ||
    !SHA256.test(String(compositeDigest)) ||
    compositeDigest !== manifestDigest(manifestWithoutDigest)
  ) {
    throw new Error("PREPUBLISH_PROMOTION_MANIFEST_MISMATCH");
  }

  const triple = await readReviewedTriple(resolvedRoot, { inputPath, draftPath, reviewPath });
  const candidates = await readCandidateSet(
    resolvedRoot,
    join(resolvedRoot, ...String(manifest.candidateManifestPath ?? "").split("/")),
    triple
  );
  const expectedImages = candidates.images.map(({ bytes: _bytes, ...image }) => image);
  const currentRendererInputs = await rendererInputs(resolvedProjectRoot);
  if (
    manifest.routineId !== triple.routine.id ||
    manifest.videoId !== triple.routine.source.videoId ||
    manifest.inputPath !== triple.inputRelativePath ||
    manifest.inputSha256 !== sha256(triple.inputBytes) ||
    manifest.draftPath !== triple.draftRelativePath ||
    manifest.draftSha256 !== sha256(triple.draftBytes) ||
    manifest.reviewPath !== triple.reviewRelativePath ||
    manifest.reviewSha256 !== sha256(triple.reviewBytes) ||
    manifest.candidateManifestPath !== candidates.manifestRelativePath ||
    manifest.candidateManifestSha256 !== sha256(candidates.manifestBytes) ||
    stableJsonStringify(manifest.images) !== stableJsonStringify(expectedImages) ||
    stableJsonStringify(manifest.rendererInputs) !== stableJsonStringify(currentRendererInputs)
  ) {
    throw new Error("PREPUBLISH_PROMOTION_MANIFEST_MISMATCH");
  }

  const confinedSite = await confinedExistingPath(
    resolvedRoot,
    join("private-inputs", "prepublish-previews", triple.routine.id),
    join(resolvedRoot, ...String(manifest.siteRoot ?? "").split("/")),
    "PREPUBLISH_PROMOTION_SITE_PATH_INVALID"
  );
  const actualBuiltFiles = await hashedFiles(
    confinedSite,
    (await filesUnder(confinedSite)).map((path) => portablePath(relative(confinedSite, path)))
  );
  if (stableJsonStringify(manifest.builtClientFiles) !== stableJsonStringify(actualBuiltFiles)) {
    throw new Error("PREPUBLISH_PROMOTION_MANIFEST_MISMATCH");
  }
  await verifyManifestFiles(resolvedRoot, resolvedProjectRoot, manifest);

  if (!requireApproval) return { manifest, images: candidates.images, compositeDigest };

  const manifestRelativePath = portablePath(relative(resolvedRoot, confinedManifest));
  if (
    !exactKeys(approval, APPROVAL_KEYS) ||
    approval.prepublishApprovalVersion !== 1 ||
    approval.approvalMode !== "direct_hui" ||
    approval.approvedBy !== "Hui" ||
    typeof approval.approvedAt !== "string" ||
    Number.isNaN(Date.parse(approval.approvedAt)) ||
    !APPROVAL_REF.test(String(approval.approvalRef)) ||
    approval.routineId !== manifest.routineId ||
    approval.videoId !== manifest.videoId ||
    approval.manifestPath !== manifestRelativePath ||
    approval.compositeDigest !== compositeDigest
  ) {
    throw new Error("PREPUBLISH_PROMOTION_APPROVAL_MISMATCH");
  }

  const publishedRoutine = structuredClone(triple.routine);
  publishedRoutine.status = "published";
  if (publishedRoutine.contentAuthority.mode === "curator_authored") {
    publishedRoutine.contentAuthority.approvalRef = approval.approvalRef;
    publishedRoutine.contentAuthority.previewDigest = compositeDigest;
  }
  validateRoutine(publishedRoutine, { publication: true });
  return {
    approval,
    manifest,
    publishedRoutine,
    images: candidates.images,
    compositeDigest
  };
}

export async function approvePrepublishPreview({
  rootDir = process.cwd(),
  projectRoot = rootDir,
  manifestPath,
  compositeDigest,
  approvalRef,
  approvedAt = new Date().toISOString()
}) {
  if (!SHA256.test(String(compositeDigest))) {
    throw new Error("PREPUBLISH_APPROVAL_DIGEST_INVALID");
  }
  if (!APPROVAL_REF.test(String(approvalRef))) {
    throw new Error("PREPUBLISH_APPROVAL_REF_INVALID");
  }
  if (typeof approvedAt !== "string" || Number.isNaN(Date.parse(approvedAt))) {
    throw new Error("PREPUBLISH_APPROVAL_DATE_INVALID");
  }
  const resolvedRoot = await realpath(rootDir);
  const resolvedProjectRoot = await realpath(projectRoot);
  const confinedManifest = await confinedExistingPath(
    resolvedRoot,
    join("private-inputs", "prepublish-previews"),
    manifestPath,
    "PREPUBLISH_MANIFEST_PATH_INVALID"
  );
  const manifest = parseJson(await readFile(confinedManifest), "PREPUBLISH_MANIFEST_INVALID");
  const { compositeDigest: storedDigest, ...withoutDigest } = manifest;
  if (
    manifest.prepublishManifestVersion !== 1 ||
    manifest.state !== "AWAITING_HUI_PREVIEW_APPROVAL" ||
    storedDigest !== manifestDigest(withoutDigest) ||
    storedDigest !== compositeDigest
  ) {
    throw new Error("PREPUBLISH_APPROVAL_DIGEST_MISMATCH");
  }
  await verifyManifestFiles(resolvedRoot, resolvedProjectRoot, manifest);
  const approvalPath = join(confinedManifest, "..", "approval.json");
  if (await pathExists(approvalPath)) throw new Error("PREPUBLISH_APPROVAL_EXISTS");
  const approval = {
    prepublishApprovalVersion: 1,
    approvalMode: "direct_hui",
    approvedBy: "Hui",
    approvedAt,
    approvalRef,
    routineId: manifest.routineId,
    videoId: manifest.videoId,
    manifestPath: portablePath(relative(resolvedRoot, confinedManifest)),
    compositeDigest
  };
  const bytes = stableJsonStringify(approval);
  await writeFile(approvalPath, bytes, { flag: "wx" });
  if (await readFile(approvalPath, "utf8") !== bytes) {
    throw new Error("PREPUBLISH_APPROVAL_WRITE_FAILED");
  }
  return {
    approvalRelativePath: portablePath(relative(resolvedRoot, approvalPath)),
    compositeDigest
  };
}
