import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { stableJsonStringify } from "./routine-data.mjs";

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

function parseManifest(bytes) {
  let manifest;
  try {
    manifest = JSON.parse(bytes);
  } catch {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
  }
  if (
    ![2, 3].includes(manifest?.captureManifestVersion) ||
    !manifest.routineId ||
    !manifest.videoId ||
    !Number.isInteger(manifest.invocationCount) ||
    manifest.invocationCount < 1 ||
    manifest.invocationCount > 3 ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length < 1
  ) {
    throw new Error("HUI_MEDIA_REPLACEMENT_MANIFEST_INVALID");
  }
  return manifest;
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
  const manifest = parseManifest(manifestBytes);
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
    if (!entryByTarget.has(replacement.target)) {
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
    captureManifestVersion: 3,
    huiReplacementBatches: [...(manifest.huiReplacementBatches ?? []), batch],
    entries
  };
  const nextManifestBytes = Buffer.from(stableJsonStringify(nextManifest));
  const stagingDirectory = await mkdtemp(join(dirname(candidateDirectory), `.${basename(candidateDirectory)}-replacement-`));
  await mkdir(stagingDirectory, { recursive: true });
  for (const entry of entries) {
    const bytes = supplied.get(entry.target)?.bytes ?? currentBytes.get(entry.target);
    await writeFile(join(stagingDirectory, `${entry.target}.png`), bytes, { flag: "wx" });
  }
  await writeFile(join(stagingDirectory, "manifest.json"), nextManifestBytes, { flag: "wx" });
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
}
