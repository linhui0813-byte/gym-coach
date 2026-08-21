import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const schema = JSON.parse(
  readFileSync(new URL("../../schema/routine.schema.json", import.meta.url), "utf8")
);

const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
addFormats(ajv);
const validateSchema = ajv.compile(schema);

const ENVELOPE_KEYS = ["candidate", "status", "warnings"];
const RESPONSE_STATUSES = new Set([
  "READY_FOR_REVIEW",
  "NEEDS_TRANSCRIPT",
  "INVALID_SOURCE",
  "SCHEMA_FAILED"
]);

function pathFromPointer(pointer) {
  if (!pointer) return "routine";
  return pointer
    .split("/")
    .filter(Boolean)
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"))
    .map((part) => (/^\d+$/.test(part) ? `[${part}]` : part))
    .join(".")
    .replaceAll(".[", "[");
}

function schemaError(errors) {
  const useful = [...(errors ?? [])].sort((left, right) => {
    const depth = right.instancePath.split("/").length - left.instancePath.split("/").length;
    if (depth !== 0) return depth;
    const generic = new Set(["if", "oneOf", "allOf"]);
    return Number(generic.has(left.keyword)) - Number(generic.has(right.keyword));
  })[0];
  const path = pathFromPointer(useful?.instancePath ?? "");
  return new Error(`SCHEMA_INVALID: ${path} ${useful?.message ?? "does not match schema"}`);
}

function assertSequential(items, label) {
  const valid = items.every((item, index) => item.order === index + 1);
  if (!valid) {
    throw new Error(`ORDER_INVALID: ${label} orders must be sequential from 1`);
  }
}

function sortObjectKeys(value) {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortObjectKeys(value[key])])
  );
}

export function stableJsonStringify(value) {
  return `${JSON.stringify(sortObjectKeys(value), null, 2)}\n`;
}

export function canonicalYouTubeUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function validateRoutine(routine, { publication = false } = {}) {
  if (!validateSchema(routine)) throw schemaError(validateSchema.errors);

  if (routine.source.url !== canonicalYouTubeUrl(routine.source.videoId)) {
    throw new Error(
      "SOURCE_URL_MISMATCH: source.url must equal the canonical URL for source.videoId"
    );
  }

  assertSequential(routine.blocks, "blocks");
  routine.blocks.forEach((block, blockIndex) => {
    assertSequential(block.exercises, `blocks[${blockIndex}].exercises`);

    block.exercises.forEach((exercise, exerciseIndex) => {
      const evidence = exercise.evidence;
      if (
        evidence &&
        evidence.startSeconds !== null &&
        evidence.endSeconds !== null &&
        evidence.endSeconds < evidence.startSeconds
      ) {
        throw new Error(
          `EVIDENCE_RANGE_INVALID: blocks[${blockIndex}].exercises[${exerciseIndex}].evidence.endSeconds precedes startSeconds`
        );
      }
    });
  });

  if (!publication) return routine;

  if (routine.status !== "published") {
    throw new Error("PUBLICATION_BLOCKED: status must be published");
  }
  if (!["available", "embedding_disabled"].includes(routine.source.availability)) {
    throw new Error(
      "PUBLICATION_BLOCKED: source availability must be available or embedding_disabled"
    );
  }
  if (
    routine.source.availability === "embedding_disabled" &&
    routine.review.availabilityWarningAcknowledged !== true
  ) {
    throw new Error(
      "PUBLICATION_BLOCKED: embedding-disabled warning must be acknowledged"
    );
  }

  for (const block of routine.blocks) {
    for (const exercise of block.exercises) {
      if (
        exercise.prescription.mode === "source_only" ||
        exercise.prescription.value === null
      ) {
        throw new Error(
          `PUBLICATION_BLOCKED: unresolved prescription for exercise ${exercise.name}`
        );
      }
    }
  }

  return routine;
}

export function parseExtractionEnvelope(inputText) {
  const trimmed = String(inputText).trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
    throw new Error("INVALID_ENVELOPE: expected exactly one JSON document");
  }

  let envelope;
  try {
    envelope = JSON.parse(trimmed);
  } catch {
    throw new Error("INVALID_ENVELOPE: expected exactly one JSON document");
  }

  if (!envelope || Array.isArray(envelope) || typeof envelope !== "object") {
    throw new Error("INVALID_ENVELOPE: root must be an object");
  }
  const keys = Object.keys(envelope).sort();
  if (JSON.stringify(keys) !== JSON.stringify(ENVELOPE_KEYS)) {
    throw new Error("INVALID_ENVELOPE: expected only status, candidate, and warnings");
  }
  if (!RESPONSE_STATUSES.has(envelope.status)) {
    throw new Error("INVALID_ENVELOPE: unknown status");
  }
  if (
    !Array.isArray(envelope.warnings) ||
    envelope.warnings.some((warning) => typeof warning !== "string" || warning.length === 0)
  ) {
    throw new Error("INVALID_ENVELOPE: warnings must be non-empty strings");
  }

  if (envelope.status === "READY_FOR_REVIEW") {
    if (!envelope.candidate || envelope.candidate.status !== "draft") {
      throw new Error("INVALID_ENVELOPE: READY_FOR_REVIEW requires one draft candidate");
    }
    validateRoutine(envelope.candidate);
  } else if (envelope.candidate !== null) {
    throw new Error("INVALID_ENVELOPE: non-ready status requires candidate null");
  }

  return envelope;
}
