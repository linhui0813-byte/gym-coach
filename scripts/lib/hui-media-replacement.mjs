import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify } from "./routine-data.mjs";
import { verifyAdditionalCapture } from "./additional-capture.mjs";

const AUTHORIZATION_REF = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/;
const TARGET = /^[1-9]\d*-[1-9]\d*$/;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_DIMENSION = 8192;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function portablePath(path) {
  return path.split(sep).join("/");
}

function isInside(basePath, targetPath) {
  return targetPath === basePath || targetPath.startsWith(`${basePath}${sep}`);
}

function readJsonBytes(bytes) {
  try {
    return JSON.parse(bytes);
  } catch {
    throw new Error("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");
  }
}

async function confinedExistingPath(rootDir, directory, relativePath) {
  const base = await realpath(join(rootDir, directory));
  const target = await realpath(join(rootDir, ...String(relativePath).split("/")));
  if (target === base || !isInside(base, target)) {
    throw new Error("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");
  }
  return target;
}

function parsePngDimensions(bytes, target) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length < 24 ||
    !bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR"
  ) {
    throw new Error(`HUI_MEDIA_REPLACEMENT_PNG_INVALID: ${target}`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width < 1 || height < 1 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    throw new Error(`HUI_MEDIA_REPLACEMENT_DIMENSIONS_INVALID: ${target}`);
  }
  return { width, height };
}

function cropForDimensions(width, height) {
  return width * 9 === height * 16
    ? { kind: "full_frame", aspectRatio: "16:9" }
    : {
        kind: "css_object_fit_cover",
        aspectRatio: "16:9",
        objectPosition: "50% 50%"
      };
}

function capturedOrigin(entry) {
  return {
    mode: "captured",
    requestedSeconds: entry.requestedSeconds,
    reportedSeconds: entry.reportedSeconds,
    timestampSource: entry.timestampSource,
    decodedVideoWidth: entry.decodedVideoWidth,
    decodedVideoHeight: entry.decodedVideoHeight,
    lumaMean: entry.lumaMean,
    lumaStandardDeviation: entry.lumaStandardDeviation
  };
}

function normalizedEntry(entry) {
  if (entry.origin && entry.crop) return structuredClone(entry);
  return {
    target: entry.target,
    blockOrder: entry.blockOrder,
    exerciseOrder: entry.exerciseOrder,
    exerciseName: entry.exerciseName,
    evidenceStartSeconds: entry.evidenceStartSeconds,
    evidenceEndSeconds: entry.evidenceEndSeconds,
    candidatePath: entry.candidatePath,
    sha256: entry.sha256,
    width: entry.width,
    height: entry.height,
    crop: cropForDimensions(entry.width, entry.height),
    origin: capturedOrigin(entry)
  };
}

async function parseManifest(rootDir, bytes) {
  let manifest;
  try {
    manifest = JSON.parse(bytes);
  } catch {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
  }
  const completedAdditionalCapture = manifest?.additionalCapture
    ? await verifyAdditionalCapture(rootDir, manifest)
    : false;
  const correction = manifest?.semanticCorrection;
  const completedCorrectionValid = manifest?.captureManifestVersion !== 4 || (
    correction?.schemaVersion === 1 &&
    correction.kind === "captured_frame_semantic_correction" &&
    TARGET.test(String(correction.target)) &&
    /^[a-f0-9]{64}$/.test(String(correction.auditSha256)) &&
    /^[a-f0-9]{64}$/.test(String(correction.originalManifestSha256)) &&
    manifest.invocationCount === 4 &&
    correction.captureRemaining === false &&
    correction.captureStatus === "completed" &&
    correction.captureInvocation === 4
  );
  const amendment = manifest?.previewAmendment;
  const amendmentValid = manifest?.captureManifestVersion !== 5 || (
    amendment?.schemaVersion === 1 &&
    amendment.kind === "rejected_preview_evidence_amendment" &&
    amendment.suppliedTarget === "1-4" &&
    amendment.captureTarget === "1-5" &&
    Array.isArray(amendment.pendingTargets) &&
    amendment.pendingTargets.every(({ target }) => TARGET.test(String(target))) &&
    manifest.invocationCount >= 4 &&
    manifest.invocationCount <= 5 &&
    (
      (manifest.invocationCount === 4 &&
        amendment.captureRemaining === true &&
        amendment.captureStatus === "pending" &&
        amendment.captureInvocation === null) ||
      (manifest.invocationCount === 5 &&
        amendment.captureRemaining === false &&
        ["completed", "failed"].includes(amendment.captureStatus) &&
        amendment.captureInvocation === 5)
    )
  );
  const leadingAmendment = manifest?.leadingExerciseAmendment;
  const leadingAmendmentValid = manifest?.captureManifestVersion !== 6 || (
    leadingAmendment?.schemaVersion === 1 &&
    leadingAmendment.kind === "rejected_preview_leading_exercise_amendment" &&
    leadingAmendment.insertedTarget === "1-1" &&
    JSON.stringify(leadingAmendment.shiftedTargets) === JSON.stringify(["1-1", "1-6"]) &&
    /^[a-f0-9]{64}$/.test(String(leadingAmendment.auditSha256)) &&
    /^[a-f0-9]{64}$/.test(String(leadingAmendment.originalManifestSha256)) &&
    /^[a-f0-9]{64}$/.test(String(leadingAmendment.suppliedCalfSha256)) &&
    /^[a-f0-9]{64}$/.test(String(leadingAmendment.suppliedCurlSha256)) &&
    manifest.invocationCount === 2 &&
    leadingAmendment.originalInvocationCount === 2 &&
    leadingAmendment.captureInvocationAdded === false &&
    manifest.entries?.length === 7
  );
  if (
    ![2, 3, 4, 5, 6].includes(manifest?.captureManifestVersion) ||
    !completedCorrectionValid ||
    !amendmentValid ||
    !leadingAmendmentValid ||
    !manifest.routineId ||
    !manifest.videoId ||
    !Number.isInteger(manifest.invocationCount) ||
    manifest.invocationCount < 1 ||
    manifest.invocationCount > (
      manifest.captureManifestVersion === 6 ? 2 :
      manifest.captureManifestVersion === 5 ? 5 :
        manifest.captureManifestVersion === 4 ? 4 : completedAdditionalCapture ? 6 : 3
    ) ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length < 1
  ) {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
  }
  return manifest;
}

async function validateCompletedSemanticCorrection(resolvedRoot, manifest) {
  if (manifest.captureManifestVersion !== 4) return;
  const correction = manifest.semanticCorrection;
  const correctionBase =
    `private-inputs/captured-frame-semantic-corrections/${manifest.routineId}`;
  if (
    correction.auditPath !== `${correctionBase}/correction.json` ||
    correction.originalCandidateArchivePath !== `${correctionBase}/original-candidate.png` ||
    typeof manifest.reviewPath !== "string" ||
    !/^[a-f0-9]{64}$/.test(String(manifest.reviewSha256))
  ) {
    throw new Error("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");
  }

  try {
    const [auditPath, archivePath, reviewPath] = await Promise.all([
      confinedExistingPath(
        resolvedRoot,
        join("private-inputs", "captured-frame-semantic-corrections"),
        correction.auditPath
      ),
      confinedExistingPath(
        resolvedRoot,
        join("private-inputs", "captured-frame-semantic-corrections"),
        correction.originalCandidateArchivePath
      ),
      confinedExistingPath(resolvedRoot, join("data", "reviews"), manifest.reviewPath)
    ]);
    const [auditBytes, archiveBytes, reviewBytes] = await Promise.all([
      readFile(auditPath),
      readFile(archivePath),
      readFile(reviewPath)
    ]);
    const audit = readJsonBytes(auditBytes);
    const review = readJsonBytes(reviewBytes);
    const reviewedCorrection = review.semanticCorrection;
    if (
      sha256(auditBytes) !== correction.auditSha256 ||
      sha256(reviewBytes) !== manifest.reviewSha256 ||
      audit.correctionSchemaVersion !== 1 ||
      audit.correctionKind !== correction.kind ||
      audit.routineId !== manifest.routineId ||
      audit.videoId !== manifest.videoId ||
      audit.target !== correction.target ||
      audit.frame?.manifestSha256 !== correction.originalManifestSha256 ||
      audit.frame?.sha256 !== sha256(archiveBytes) ||
      review.verdict !== "approve" ||
      review.routineId !== manifest.routineId ||
      review.videoId !== manifest.videoId ||
      review.inputPath !== manifest.inputPath ||
      review.inputSha256 !== manifest.inputSha256 ||
      review.draftPath !== manifest.draftPath ||
      review.reviewedDraftSha256 !== manifest.draftSha256 ||
      reviewedCorrection?.schemaVersion !== 1 ||
      reviewedCorrection.kind !== correction.kind ||
      reviewedCorrection.target !== correction.target ||
      reviewedCorrection.auditPath !== correction.auditPath ||
      reviewedCorrection.auditSha256 !== correction.auditSha256 ||
      audit.original?.reviewJobId !== reviewedCorrection.originalReviewJobId
    ) {
      throw new Error("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");
    }
  } catch (error) {
    if (error.message === "HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID") {
      throw error;
    }
    throw new Error("HUI_MEDIA_REPLACEMENT_SEMANTIC_CORRECTION_INVALID");
  }
}

async function validatePreviewAmendment(resolvedRoot, manifest) {
  if (manifest.captureManifestVersion !== 5) return;
  const amendment = manifest.previewAmendment;
  try {
    const [auditPath, archivedTargetPath, reviewPath] = await Promise.all([
      confinedExistingPath(
        resolvedRoot,
        join("private-inputs", "rejected-preview-evidence-amendments"),
        amendment.auditPath
      ),
      confinedExistingPath(
        resolvedRoot,
        join("private-inputs", "rejected-preview-evidence-amendments"),
        amendment.originalTargetFourArchivePath
      ),
      confinedExistingPath(resolvedRoot, join("data", "reviews"), manifest.reviewPath)
    ]);
    const [auditBytes, archiveBytes, reviewBytes] = await Promise.all([
      readFile(auditPath), readFile(archivedTargetPath), readFile(reviewPath)
    ]);
    const audit = readJsonBytes(auditBytes);
    const review = readJsonBytes(reviewBytes);
    const reviewedAmendment = review.previewAmendment;
    if (
      sha256(auditBytes) !== amendment.auditSha256 ||
      sha256(archiveBytes) !== amendment.originalTargetFourSha256 ||
      sha256(reviewBytes) !== manifest.reviewSha256 ||
      audit.amendmentSchemaVersion !== 1 ||
      audit.amendmentKind !== amendment.kind ||
      audit.routineId !== manifest.routineId ||
      audit.videoId !== manifest.videoId ||
      audit.original?.mediaManifestSha256 !== amendment.originalManifestSha256 ||
      audit.original?.rejectedPreviewDigest !== amendment.rejectedPreviewDigest ||
      review.verdict !== "approve" ||
      review.routineId !== manifest.routineId ||
      review.videoId !== manifest.videoId ||
      review.inputPath !== manifest.inputPath ||
      review.inputSha256 !== manifest.inputSha256 ||
      review.draftPath !== manifest.draftPath ||
      review.reviewedDraftSha256 !== manifest.draftSha256 ||
      reviewedAmendment?.kind !== amendment.kind ||
      reviewedAmendment.auditPath !== amendment.auditPath ||
      reviewedAmendment.auditSha256 !== amendment.auditSha256 ||
      reviewedAmendment.rejectedPreviewDigest !== amendment.rejectedPreviewDigest ||
      reviewedAmendment.totalQwenCompletions !== 4
    ) {
      throw new Error("HUI_MEDIA_REPLACEMENT_PREVIEW_AMENDMENT_INVALID");
    }
  } catch (error) {
    if (error.message === "HUI_MEDIA_REPLACEMENT_PREVIEW_AMENDMENT_INVALID") throw error;
    throw new Error("HUI_MEDIA_REPLACEMENT_PREVIEW_AMENDMENT_INVALID");
  }
}

async function validateLeadingExerciseAmendment(resolvedRoot, manifest) {
  if (manifest.captureManifestVersion !== 6) return;
  const amendment = manifest.leadingExerciseAmendment;
  try {
    const [auditPath, reviewPath] = await Promise.all([
      confinedExistingPath(
        resolvedRoot,
        join("private-inputs", "rejected-preview-leading-exercise-amendments"),
        amendment.auditPath
      ),
      confinedExistingPath(resolvedRoot, join("data", "reviews"), manifest.reviewPath)
    ]);
    const [auditBytes, reviewBytes] = await Promise.all([
      readFile(auditPath),
      readFile(reviewPath)
    ]);
    const audit = readJsonBytes(auditBytes);
    const review = readJsonBytes(reviewBytes);
    const reviewedAmendment = review.leadingExerciseAmendment;
    if (
      sha256(auditBytes) !== amendment.auditSha256 ||
      sha256(reviewBytes) !== manifest.reviewSha256 ||
      audit.amendmentSchemaVersion !== 1 ||
      audit.amendmentKind !== amendment.kind ||
      audit.routineId !== manifest.routineId ||
      audit.videoId !== manifest.videoId ||
      audit.original?.mediaManifestSha256 !== amendment.originalManifestSha256 ||
      audit.original?.rejectedPreviewDigest !== amendment.rejectedPreviewDigest ||
      audit.suppliedImages?.standingMachineCalfRaise?.sha256 !==
        amendment.suppliedCalfSha256 ||
      audit.suppliedImages?.standingSingleLegCurl?.sha256 !==
        amendment.suppliedCurlSha256 ||
      review.verdict !== "approve" ||
      review.routineId !== manifest.routineId ||
      review.videoId !== manifest.videoId ||
      review.inputPath !== manifest.inputPath ||
      review.inputSha256 !== manifest.inputSha256 ||
      review.draftPath !== manifest.draftPath ||
      review.reviewedDraftSha256 !== manifest.draftSha256 ||
      reviewedAmendment?.kind !== amendment.kind ||
      reviewedAmendment.auditPath !== amendment.auditPath ||
      reviewedAmendment.auditSha256 !== amendment.auditSha256 ||
      reviewedAmendment.rejectedPreviewDigest !== amendment.rejectedPreviewDigest ||
      reviewedAmendment.totalQwenCompletions < 2 ||
      reviewedAmendment.totalQwenCompletions > 4
    ) {
      throw new Error("HUI_MEDIA_REPLACEMENT_LEADING_EXERCISE_AMENDMENT_INVALID");
    }
  } catch (error) {
    if (error.message === "HUI_MEDIA_REPLACEMENT_LEADING_EXERCISE_AMENDMENT_INVALID") {
      throw error;
    }
    throw new Error("HUI_MEDIA_REPLACEMENT_LEADING_EXERCISE_AMENDMENT_INVALID");
  }
}

export async function replaceHuiSuppliedCandidates({
  rootDir = process.cwd(),
  manifestPath,
  replacements,
  authorizationRef,
  suppliedAt = new Date().toISOString()
}) {
  if (
    !AUTHORIZATION_REF.test(String(authorizationRef)) ||
    typeof suppliedAt !== "string" ||
    Number.isNaN(Date.parse(suppliedAt)) ||
    !Array.isArray(replacements) ||
    replacements.length < 1
  ) {
    throw new Error("HUI_MEDIA_REPLACEMENT_REQUEST_INVALID");
  }
  const seenTargets = new Set();
  for (const replacement of replacements) {
    if (
      !replacement ||
      !TARGET.test(String(replacement.target)) ||
      typeof replacement.sourcePath !== "string" ||
      seenTargets.has(replacement.target)
    ) {
      throw new Error("HUI_MEDIA_REPLACEMENT_REQUEST_INVALID");
    }
    seenTargets.add(replacement.target);
  }

  const resolvedRoot = await realpath(rootDir);
  const candidateRoot = await realpath(join(
    resolvedRoot,
    "private-inputs",
    "exercise-media-candidates"
  ));
  const resolvedManifestPath = await realpath(resolve(manifestPath));
  const candidateDirectory = dirname(resolvedManifestPath);
  if (
    basename(resolvedManifestPath) !== "manifest.json" ||
    !isInside(candidateRoot, resolvedManifestPath) ||
    candidateDirectory === candidateRoot
  ) {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_PATH_INVALID");
  }

  const manifestBytes = await readFile(resolvedManifestPath);
  const manifest = await parseManifest(resolvedRoot, manifestBytes);
  await validateCompletedSemanticCorrection(resolvedRoot, manifest);
  await validatePreviewAmendment(resolvedRoot, manifest);
  await validateLeadingExerciseAmendment(resolvedRoot, manifest);
  const entryByTarget = new Map(manifest.entries.map((entry) => [entry.target, entry]));
  if (entryByTarget.size !== manifest.entries.length) {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
  }

  const currentBytes = new Map();
  for (const entry of manifest.entries) {
    if (!TARGET.test(String(entry.target)) || !entryByTarget.has(entry.target)) {
      throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
    }
    const candidatePath = await realpath(join(resolvedRoot, ...String(entry.candidatePath).split("/")));
    if (dirname(candidatePath) !== candidateDirectory || sha256(await readFile(candidatePath)) !== entry.sha256) {
      throw new Error(`HUI_MEDIA_REPLACEMENT_CANDIDATE_INVALID: ${entry.target}`);
    }
    currentBytes.set(entry.target, await readFile(candidatePath));
  }

  const expectedNames = new Set(["manifest.json", ...manifest.entries.map(({ target }) => `${target}.png`)]);
  const actualNames = await readdir(candidateDirectory);
  if (actualNames.some((name) => !expectedNames.has(name)) || actualNames.length !== expectedNames.size) {
    throw new Error("HUI_MEDIA_REPLACEMENT_DIRECTORY_INVALID");
  }

  const supplied = new Map();
  for (const replacement of replacements) {
    const pendingAmendmentTarget = manifest.captureManifestVersion === 5 &&
      replacement.target === manifest.previewAmendment.suppliedTarget &&
      manifest.previewAmendment.pendingTargets.some(
        ({ target }) => target === replacement.target
      );
    if (!entryByTarget.has(replacement.target) && !pendingAmendmentTarget) {
      throw new Error(`HUI_MEDIA_REPLACEMENT_TARGET_UNKNOWN: ${replacement.target}`);
    }
    const sourcePath = await realpath(resolve(replacement.sourcePath));
    if (isInside(candidateDirectory, sourcePath)) {
      throw new Error(`HUI_MEDIA_REPLACEMENT_SOURCE_INVALID: ${replacement.target}`);
    }
    const bytes = await readFile(sourcePath);
    const dimensions = parsePngDimensions(bytes, replacement.target);
    supplied.set(replacement.target, {
      bytes,
      sha256: sha256(bytes),
      ...dimensions
    });
  }

  const entries = manifest.entries.map((original) => {
    const entry = normalizedEntry(original);
    const replacement = supplied.get(entry.target);
    if (!replacement) return entry;
    return {
      target: entry.target,
      blockOrder: entry.blockOrder,
      exerciseOrder: entry.exerciseOrder,
      exerciseName: entry.exerciseName,
      evidenceStartSeconds: entry.evidenceStartSeconds,
      evidenceEndSeconds: entry.evidenceEndSeconds,
      candidatePath: entry.candidatePath,
      sha256: replacement.sha256,
      width: replacement.width,
      height: replacement.height,
      crop: cropForDimensions(replacement.width, replacement.height),
      origin: {
        mode: "direct_hui_supplied",
        suppliedBy: "Hui",
        authorizationRef,
        suppliedAt
      }
    };
  });
  if (manifest.captureManifestVersion === 5) {
    const suppliedTarget = manifest.previewAmendment.suppliedTarget;
    const replacement = supplied.get(suppliedTarget);
    if (replacement && !entryByTarget.has(suppliedTarget)) {
      const pending = manifest.previewAmendment.pendingTargets.find(
        ({ target }) => target === suppliedTarget
      );
      entries.push({
        target: pending.target,
        blockOrder: pending.blockOrder,
        exerciseOrder: pending.exerciseOrder,
        exerciseName: pending.exerciseName,
        evidenceStartSeconds: pending.evidenceStartSeconds,
        evidenceEndSeconds: pending.evidenceEndSeconds,
        candidatePath: pending.candidatePath,
        sha256: replacement.sha256,
        width: replacement.width,
        height: replacement.height,
        crop: cropForDimensions(replacement.width, replacement.height),
        origin: {
          mode: "direct_hui_supplied",
          suppliedBy: "Hui",
          authorizationRef,
          suppliedAt
        }
      });
      entries.sort((left, right) =>
        left.blockOrder - right.blockOrder || left.exerciseOrder - right.exerciseOrder
      );
    }
  }
  const batch = {
    replacementBatchVersion: 1,
    approvalMode: "direct_hui_supplied",
    suppliedBy: "Hui",
    authorizationRef,
    suppliedAt,
    replacements: replacements.map(({ target }) => {
      const replacement = supplied.get(target);
      return {
        target,
        sha256: replacement.sha256,
        width: replacement.width,
        height: replacement.height
      };
    })
  };
  const nextManifest = {
    ...manifest,
    captureManifestVersion: manifest.captureManifestVersion === 6
      ? 6
      : manifest.captureManifestVersion === 5
      ? 5
      : manifest.captureManifestVersion === 4 ? 4 : 3,
    huiReplacementBatches: [...(manifest.huiReplacementBatches ?? []), batch],
    ...(manifest.captureManifestVersion === 5 ? {
      previewAmendment: {
        ...manifest.previewAmendment,
        pendingTargets: manifest.previewAmendment.pendingTargets.filter(
          ({ target }) => !supplied.has(target)
        )
      }
    } : {}),
    entries
  };
  const nextManifestBytes = Buffer.from(stableJsonStringify(nextManifest));
  const stagingDirectory = await mkdtemp(join(dirname(candidateDirectory), `.${basename(candidateDirectory)}-replacement-`));
  try {
    await mkdir(stagingDirectory, { recursive: true });
    for (const entry of entries) {
      const bytes = supplied.get(entry.target)?.bytes ?? currentBytes.get(entry.target);
      await writeFile(join(stagingDirectory, `${entry.target}.png`), bytes, { flag: "wx" });
    }
    await writeFile(join(stagingDirectory, "manifest.json"), nextManifestBytes, { flag: "wx" });
    if (!(await readFile(join(stagingDirectory, "manifest.json"))).equals(nextManifestBytes)) {
      throw new Error("HUI_MEDIA_REPLACEMENT_WRITE_VERIFY_FAILED: manifest.json");
    }
    for (const entry of entries) {
      const saved = await readFile(join(stagingDirectory, `${entry.target}.png`));
      if (sha256(saved) !== entry.sha256) {
        throw new Error(`HUI_MEDIA_REPLACEMENT_WRITE_VERIFY_FAILED: ${entry.target}`);
      }
    }

    const rollbackDirectory = `${candidateDirectory}.before-hui-replacement-${sha256(manifestBytes).slice(0, 12)}`;
    try {
      await rename(candidateDirectory, rollbackDirectory);
      try {
        await rename(stagingDirectory, candidateDirectory);
      } catch (error) {
        await rename(rollbackDirectory, candidateDirectory);
        throw error;
      }
    } catch (error) {
      throw new Error(`HUI_MEDIA_REPLACEMENT_SWAP_FAILED: ${error.message}`);
    }

    return {
      manifestRelativePath: portablePath(relative(resolvedRoot, join(candidateDirectory, "manifest.json"))),
      rollbackRelativePath: portablePath(relative(resolvedRoot, rollbackDirectory)),
      replaced: replacements.length,
      targets: replacements.map(({ target }) => target)
    };
  } catch (error) {
    await rm(stagingDirectory, { recursive: true, force: true }).catch(() => {});
    throw error;
  }
}
