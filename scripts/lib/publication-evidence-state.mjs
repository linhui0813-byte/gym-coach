const INPUT_TYPES = new Set([
  "authorized_caption",
  "authorized_transcript",
  "authorized_notes",
  "manual_observation"
]);
const RECOVERABLE_INPUT_TYPES = new Set([
  "authorized_caption",
  "authorized_transcript"
]);
const FINAL_INPUT_TYPES = new Set([
  "authorized_notes",
  "manual_observation"
]);

function invalidTransition(message) {
  throw new Error(`EVIDENCE_ROUTE_INVALID: ${message}`);
}

export function resolveEvidenceTransition({
  inputType,
  extractionStatus,
  observationPath = null
}) {
  if (!INPUT_TYPES.has(inputType)) invalidTransition("unknown input type");
  if (observationPath !== null && (
    typeof observationPath !== "string" || observationPath.length === 0
  )) {
    invalidTransition("observation path must be null or a non-empty string");
  }

  if (extractionStatus === "READY_FOR_REVIEW") {
    return {
      action: "IMPORT_DRAFT",
      authorizedInput: null,
      reason: "READY_FOR_REVIEW",
      terminal: false
    };
  }

  if (["INVALID_SOURCE", "SCHEMA_FAILED"].includes(extractionStatus)) {
    return {
      action: "BLOCKED",
      authorizedInput: null,
      reason: extractionStatus,
      terminal: true
    };
  }

  if (["NEEDS_OBSERVATION", "NEEDS_TRANSCRIPT"].includes(extractionStatus)) {
    if (!RECOVERABLE_INPUT_TYPES.has(inputType)) {
      if (extractionStatus === "NEEDS_TRANSCRIPT" && FINAL_INPUT_TYPES.has(inputType)) {
        return {
          action: "BLOCKED",
          authorizedInput: null,
          reason: "INSUFFICIENT_EVIDENCE",
          terminal: true
        };
      }
      invalidTransition(`${extractionStatus} is not valid for ${inputType}`);
    }

    if (observationPath) {
      return {
        action: "EXTRACT_OBSERVATION",
        authorizedInput: observationPath,
        reason: "NEEDS_OBSERVATION",
        terminal: false
      };
    }
    return {
      action: "OBSERVE",
      authorizedInput: null,
      reason: "NEEDS_OBSERVATION",
      terminal: false
    };
  }

  if (extractionStatus === "INSUFFICIENT_EVIDENCE") {
    if (!FINAL_INPUT_TYPES.has(inputType)) {
      invalidTransition(`INSUFFICIENT_EVIDENCE is not valid for ${inputType}`);
    }
    return {
      action: "BLOCKED",
      authorizedInput: null,
      reason: "INSUFFICIENT_EVIDENCE",
      terminal: true
    };
  }

  invalidTransition("unknown extraction status");
}
