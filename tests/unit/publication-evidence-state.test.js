import { describe, expect, it } from "vitest";

async function controller() {
  return import("../../scripts/lib/publication-evidence-state.mjs");
}

describe("publication evidence transition controller", () => {
  it("routes transcript insufficiency to observation without a user checkpoint", async () => {
    const { resolveEvidenceTransition } = await controller();

    expect(resolveEvidenceTransition({
      inputType: "authorized_transcript",
      extractionStatus: "NEEDS_OBSERVATION",
      observationPath: null
    })).toEqual({
      action: "OBSERVE",
      authorizedInput: null,
      reason: "NEEDS_OBSERVATION",
      terminal: false
    });
  });

  it("routes an exact existing observation to the one final extraction", async () => {
    const { resolveEvidenceTransition } = await controller();
    const observationPath = "private-inputs/LoHmZh_qOE8--manual-observation.md";

    expect(resolveEvidenceTransition({
      inputType: "authorized_transcript",
      extractionStatus: "NEEDS_OBSERVATION",
      observationPath
    })).toEqual({
      action: "EXTRACT_OBSERVATION",
      authorizedInput: observationPath,
      reason: "NEEDS_OBSERVATION",
      terminal: false
    });
  });

  it("keeps a legacy transcript NEEDS_TRANSCRIPT result resumable", async () => {
    const { resolveEvidenceTransition } = await controller();
    const observationPath = "private-inputs/LoHmZh_qOE8--manual-observation.md";

    expect(resolveEvidenceTransition({
      inputType: "authorized_transcript",
      extractionStatus: "NEEDS_TRANSCRIPT",
      observationPath
    })).toEqual({
      action: "EXTRACT_OBSERVATION",
      authorizedInput: observationPath,
      reason: "NEEDS_OBSERVATION",
      terminal: false
    });
  });

  it("routes a missing transcript to observation when no observation exists", async () => {
    const { resolveEvidenceTransition } = await controller();

    expect(resolveEvidenceTransition({
      inputType: "authorized_transcript",
      extractionStatus: "NEEDS_TRANSCRIPT",
      observationPath: null
    })).toEqual({
      action: "OBSERVE",
      authorizedInput: null,
      reason: "NEEDS_OBSERVATION",
      terminal: false
    });
  });

  it("normalizes a final-input NEEDS_TRANSCRIPT result to terminal insufficiency", async () => {
    const { resolveEvidenceTransition } = await controller();

    expect(resolveEvidenceTransition({
      inputType: "manual_observation",
      extractionStatus: "NEEDS_TRANSCRIPT",
      observationPath: null
    })).toEqual({
      action: "BLOCKED",
      authorizedInput: null,
      reason: "INSUFFICIENT_EVIDENCE",
      terminal: true
    });
  });

  it("blocks only after final observation evidence remains insufficient", async () => {
    const { resolveEvidenceTransition } = await controller();

    expect(resolveEvidenceTransition({
      inputType: "manual_observation",
      extractionStatus: "INSUFFICIENT_EVIDENCE",
      observationPath: "private-inputs/LoHmZh_qOE8--manual-observation.md"
    })).toEqual({
      action: "BLOCKED",
      authorizedInput: null,
      reason: "INSUFFICIENT_EVIDENCE",
      terminal: true
    });
  });

  it.each([
    ["READY_FOR_REVIEW", "IMPORT_DRAFT", false],
    ["INVALID_SOURCE", "BLOCKED", true],
    ["SCHEMA_FAILED", "BLOCKED", true]
  ])("routes %s to %s", async (extractionStatus, action, terminal) => {
    const { resolveEvidenceTransition } = await controller();

    expect(resolveEvidenceTransition({
      inputType: "manual_observation",
      extractionStatus,
      observationPath: "private-inputs/LoHmZh_qOE8--manual-observation.md"
    })).toMatchObject({ action, terminal });
  });

  it.each([
    {
      inputType: "manual_observation",
      extractionStatus: "NEEDS_OBSERVATION",
      observationPath: "private-inputs/LoHmZh_qOE8--manual-observation.md"
    },
    {
      inputType: "authorized_transcript",
      extractionStatus: "INSUFFICIENT_EVIDENCE",
      observationPath: null
    },
    {
      inputType: "unknown",
      extractionStatus: "READY_FOR_REVIEW",
      observationPath: null
    }
  ])("rejects invalid transition pair %#", async (transition) => {
    const { resolveEvidenceTransition } = await controller();

    expect(() => resolveEvidenceTransition(transition)).toThrow("EVIDENCE_ROUTE_INVALID");
  });
});
