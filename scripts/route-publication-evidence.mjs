#!/usr/bin/env node

import { lstat, readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { resolveEvidenceTransition } from "./lib/publication-evidence-state.mjs";
import { parseExtractionEnvelope } from "./lib/routine-data.mjs";
import { parseYouTubeUrl } from "./lib/youtube-evidence.mjs";

const INPUT_TYPES = new Set([
  "authorized_caption",
  "authorized_transcript",
  "authorized_notes",
  "manual_observation"
]);
const USAGE = "EVIDENCE_ROUTE_USAGE: require --url, --input, --input-type; use --observation for routing or --check-observation with optional --transcript for preflight";
const SOURCE_PROPERTIES = JSON.parse(await readFile(
  new URL("../schema/routine.schema.json", import.meta.url), "utf8"
)).$defs.source.properties;
const METADATA_LABELS = { videoTitle: "Video title", channelName: "Channel name" };

function parseArguments(argv) {
  const allowed = new Set(["--url", "--input", "--input-type", "--observation", "--transcript"]);
  const values = new Map();
  let checkObservation = false;
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--check-observation") {
      if (checkObservation) throw new Error(USAGE);
      checkObservation = true;
      continue;
    }
    const value = argv[++index];
    if (!allowed.has(flag) || values.has(flag) || !value || value.startsWith("--")) {
      throw new Error(USAGE);
    }
    values.set(flag, value);
  }
  if (!["--url", "--input", "--input-type"].every((flag) => values.has(flag))) {
    throw new Error(USAGE);
  }
  if (!INPUT_TYPES.has(values.get("--input-type"))) {
    throw new Error("EVIDENCE_ROUTE_INPUT_TYPE_INVALID: unsupported input type");
  }
  if (
    (checkObservation && (values.get("--input-type") !== "manual_observation" || values.has("--observation"))) ||
    (!checkObservation && values.has("--transcript"))
  ) throw new Error(USAGE);
  return {
    url: values.get("--url"),
    inputPath: values.get("--input"),
    inputType: values.get("--input-type"),
    observationPath: values.get("--observation") ?? null,
    checkObservation,
    transcriptPath: values.get("--transcript") ?? null
  };
}

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

function isWithin(parent, child) {
  const path = relative(parent, child);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

function privateInputTarget(rootDir, relativePath, code) {
  if (
    typeof relativePath !== "string" ||
    relativePath.length === 0 ||
    isAbsolute(relativePath)
  ) {
    throw new Error(`${code}: path must be repository-relative under private-inputs/`);
  }
  const root = resolve(rootDir);
  const privateRoot = resolve(root, "private-inputs");
  const target = resolve(root, relativePath);
  if (!isWithin(privateRoot, target)) {
    throw new Error(`${code}: path must remain under private-inputs/`);
  }
  return { root, privateRoot, target };
}

async function readPrivateInput(rootDir, relativePath, code, { allowMissing = false } = {}) {
  const { root, privateRoot, target } = privateInputTarget(
    rootDir,
    relativePath,
    code
  );

  // Missing legacy transcript files may recover, but existing or dangling
  // symlinks and unreadable evidence must still pass the confinement checks.
  try {
    await lstat(target);
  } catch (error) {
    if (allowMissing && error.code === "ENOENT") return null;
    throw new Error(`${code}: evidence file is missing or unreadable`);
  }

  let resolvedPrivateRoot;
  let resolvedTarget;
  try {
    [resolvedPrivateRoot, resolvedTarget] = await Promise.all([
      realpath(privateRoot),
      realpath(target)
    ]);
  } catch {
    throw new Error(`${code}: evidence file is missing or unreadable`);
  }
  if (!isWithin(resolvedPrivateRoot, resolvedTarget)) {
    throw new Error(`${code}: resolved path escaped private-inputs/`);
  }
  return {
    relativePath: relative(root, resolvedTarget).split(sep).join("/"),
    text: await readFile(resolvedTarget, "utf8")
  };
}

function validateTranscript(text, source) {
  let packet;
  try {
    packet = JSON.parse(text);
  } catch {
    throw new Error("EVIDENCE_ROUTE_INPUT_INVALID: transcript must be one JSON packet");
  }
  if (
    packet?.source?.videoId !== source.videoId ||
    packet?.source?.url !== source.canonicalUrl
  ) {
    throw new Error("EVIDENCE_ROUTE_INPUT_INVALID: transcript source identity mismatch");
  }
  return validateMetadata(packet.source, "EVIDENCE_ROUTE_INPUT_INVALID");
}

function validateMetadata(metadata, code) {
  for (const [key, label] of Object.entries(METADATA_LABELS)) {
    const value = metadata[key];
    if (typeof value !== "string" || !value.trim() || /[\r\n]/.test(value) ||
      [...value].length > SOURCE_PROPERTIES[key].maxLength) {
      throw new Error(`${code}: ${label} must be nonblank, single-line, and within the source schema limit`);
    }
  }
  return { videoTitle: metadata.videoTitle, channelName: metadata.channelName };
}

function compareMetadata(observation, transcript) {
  for (const [key, label] of Object.entries(METADATA_LABELS)) {
    if (observation[key] !== transcript[key]) {
      throw new Error(`EVIDENCE_ROUTE_OBSERVATION_METADATA_MISMATCH: ${label} differs from the authorized transcript`);
    }
  }
}

function validateManualObservation(text, source) {
  const required = [
    `- Canonical URL: ${source.canonicalUrl}`,
    `- Video ID: ${source.videoId}`,
    "- Observer: cto through Ego Browser"
  ];
  const lines = text.split(/\r?\n/);
  const timestampedObservation = lines
    .some((line) => !line.startsWith("- Coverage:") && /\b\d{2}:\d{2}\b/.test(line));
  if (
    required.some((marker) => !lines.includes(marker)) ||
    !/^- Authorization reference:[ \t]*\S.+$/m.test(text) ||
    !/^- Observation date:[ \t]*\d{4}-\d{2}-\d{2}[ \t]*$/m.test(text) ||
    !/^- Coverage:[ \t]*.*Start-to-finish.*\b\d{2}:\d{2}\b.*$/im.test(text) ||
    !timestampedObservation
  ) {
    throw new Error(
      "EVIDENCE_ROUTE_OBSERVATION_INVALID: exact identity, authorization, coverage, and timestamp markers are required"
    );
  }
  const metadata = {};
  for (const [key, label] of Object.entries(METADATA_LABELS)) {
    const marker = `- ${label}:`;
    const matches = lines.filter((line) => line.startsWith(marker));
    if (matches.length !== 1) {
      throw new Error(`EVIDENCE_ROUTE_OBSERVATION_METADATA_INVALID: require exactly one ${marker} field`);
    }
    metadata[key] = matches[0].slice(marker.length).trim();
  }
  return validateMetadata(metadata, "EVIDENCE_ROUTE_OBSERVATION_METADATA_INVALID");
}

async function checkObservationInput({ rootDir, url, inputPath, transcriptPath }) {
  const source = parseYouTubeUrl(url);
  const input = await readPrivateInput(rootDir, inputPath, "EVIDENCE_ROUTE_OBSERVATION_INVALID");
  const metadata = validateManualObservation(input.text, source);
  if (transcriptPath) {
    const transcript = await readPrivateInput(rootDir, transcriptPath, "EVIDENCE_ROUTE_INPUT_INVALID");
    compareMetadata(metadata, validateTranscript(transcript.text, source));
  }
  return {
    status: "OBSERVATION_VALID",
    videoId: source.videoId,
    canonicalUrl: source.canonicalUrl,
    authorizedInput: input.relativePath,
    inputType: "manual_observation"
  };
}

export async function routePublicationEvidence({
  rootDir,
  url,
  inputPath,
  inputType,
  observationPath,
  envelopeText
}) {
  const source = parseYouTubeUrl(url);
  const envelope = parseExtractionEnvelope(envelopeText);
  privateInputTarget(rootDir, inputPath, "EVIDENCE_ROUTE_PATH_INVALID");

  let observation = null;
  let observationMetadata = null;
  if (observationPath) {
    observation = await readPrivateInput(
      rootDir,
      observationPath,
      "EVIDENCE_ROUTE_OBSERVATION_INVALID"
    );
    observationMetadata = validateManualObservation(observation.text, source);
  }

  const transition = resolveEvidenceTransition({
    inputType,
    extractionStatus: envelope.status,
    observationPath: observation?.relativePath ?? null
  });
  const inputMayBeMissing = envelope.status === "NEEDS_TRANSCRIPT" &&
    ["OBSERVE", "EXTRACT_OBSERVATION", "BLOCKED"].includes(transition.action);
  const input = await readPrivateInput(rootDir, inputPath, "EVIDENCE_ROUTE_PATH_INVALID", {
    allowMissing: inputMayBeMissing
  });
  if (inputType === "authorized_transcript" && input) {
    const transcriptMetadata = validateTranscript(input.text, source);
    if (observationMetadata) compareMetadata(observationMetadata, transcriptMetadata);
  }
  if (inputType === "manual_observation" && input) validateManualObservation(input.text, source);

  if (
    transition.action === "IMPORT_DRAFT" &&
    (
      envelope.candidate.source.videoId !== source.videoId ||
      envelope.candidate.source.url !== source.canonicalUrl
    )
  ) {
    throw new Error("EVIDENCE_ROUTE_INPUT_INVALID: candidate source identity mismatch");
  }

  const nextInputType = transition.action === "EXTRACT_OBSERVATION"
    ? "manual_observation"
    : inputType;
  const authorizedInput = transition.action === "IMPORT_DRAFT"
    ? input.relativePath
    : transition.authorizedInput;

  return {
    routeVersion: 1,
    videoId: source.videoId,
    canonicalUrl: source.canonicalUrl,
    action: transition.action,
    authorizedInput,
    inputType: nextInputType,
    reason: transition.reason,
    terminal: transition.terminal
  };
}

async function main() {
  const args = parseArguments(process.argv.slice(2));
  const result = args.checkObservation ? await checkObservationInput({
    rootDir: process.cwd(),
    ...args
  }) : await routePublicationEvidence({
    rootDir: process.cwd(),
    ...args,
    envelopeText: await readStandardInput()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
