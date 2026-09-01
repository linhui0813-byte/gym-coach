import { describe, expect, it } from "vitest";
import {
  parseExtractionEnvelope,
  stableJsonStringify,
  validateRoutine
} from "../../scripts/lib/routine-data.mjs";
import {
  curatorRoutineFixture,
  extractionEnvelope,
  routineFixture
} from "../helpers/routine-fixtures.js";

describe("routine data contract", () => {
  it("accepts explicit source-evidenced and curator-authored authority", () => {
    const sourceEvidenced = routineFixture();
    const curatorAuthored = curatorRoutineFixture();

    expect(validateRoutine(sourceEvidenced)).toEqual(sourceEvidenced);
    expect(validateRoutine(curatorAuthored)).toEqual(curatorAuthored);
  });

  it.each([
    ["missing authority", (routine) => { delete routine.contentAuthority; }],
    ["source mode with curator fields", (routine) => {
      routine.contentAuthority = {
        mode: "source_evidenced",
        author: "cto"
      };
    }],
    ["curator mode with source review", (routine) => {
      routine.review.reviewKind = "source_evidence";
      routine.review.sourceMatch = "verified";
    }],
    ["curator publication without preview authority", (routine) => {
      routine.status = "published";
    }]
  ])("rejects %s", (_label, mutate) => {
    const routine = curatorRoutineFixture();
    mutate(routine);

    expect(() => validateRoutine(routine, { publication: routine.status === "published" }))
      .toThrow(/SCHEMA_INVALID|PUBLICATION_BLOCKED/);
  });

  it("accepts a published curator routine only with its preview authority", () => {
    const routine = curatorRoutineFixture({ status: "published" });
    routine.contentAuthority.approvalRef = "preview-approval:fixture";
    routine.contentAuthority.previewDigest = "b".repeat(64);

    expect(validateRoutine(routine, { publication: true })).toEqual(routine);
  });

  it.each(["straight_sets", "circuit", "superset", "interval", "emom", "amrap", "follow_along"])(
    "accepts an exact %s format configuration",
    (format) => {
      const routine = routineFixture({ format, id: `${format.replaceAll("_", "-")}-fixture` });

      expect(validateRoutine(routine)).toEqual(routine);
    }
  );

  it("rejects a source URL that does not match its video ID", () => {
    const routine = routineFixture();
    routine.source.url = "https://www.youtube.com/watch?v=z9Y8x7W6v5U";

    expect(() => validateRoutine(routine)).toThrow(
      "SOURCE_URL_MISMATCH: source.url must equal the canonical URL for source.videoId"
    );
  });

  it("rejects non-sequential exercise order", () => {
    const routine = routineFixture();
    routine.blocks[0].exercises[0].order = 2;

    expect(() => validateRoutine(routine)).toThrow(
      "ORDER_INVALID: blocks[0].exercises orders must be sequential from 1"
    );
  });

  it("rejects prescription fields that contradict the selected mode", () => {
    const routine = routineFixture();
    routine.blocks[0].exercises[0].prescription.unit = "seconds";

    expect(() => validateRoutine(routine)).toThrow(/SCHEMA_INVALID:.*prescription/);
  });

  it("rejects an evidence range whose end precedes its start", () => {
    const routine = routineFixture();
    routine.blocks[0].exercises[0].evidence.endSeconds = 5;

    expect(() => validateRoutine(routine)).toThrow(
      "EVIDENCE_RANGE_INVALID: blocks[0].exercises[0].evidence.endSeconds precedes startSeconds"
    );
  });

  it.each([
    ["traversal-like routine ID", (routine) => { routine.id = "../escape"; }, /SCHEMA_INVALID: id/],
    ["short video ID", (routine) => { routine.source.videoId = "short"; }, /SCHEMA_INVALID: source.videoId/],
    ["invalid source date", (routine) => { routine.source.checkedAt = "yesterday"; }, /SCHEMA_INVALID: source.checkedAt/],
    ["invalid provenance hash", (routine) => { routine.provenance.inputSha256 = "bad"; }, /SCHEMA_INVALID: provenance.inputSha256/],
    ["reviewed state without review", (routine) => { routine.status = "reviewed"; }, /SCHEMA_INVALID: review/],
    [
      "format/config mismatch",
      (routine) => { routine.blocks[0].formatConfig = { kind: "emom", minutes: 10, assignmentsPerMinute: 1 }; },
      /SCHEMA_INVALID: blocks\[0\].formatConfig/
    ]
  ])("rejects %s", (_label, mutate, expected) => {
    const routine = routineFixture();
    mutate(routine);

    expect(() => validateRoutine(routine)).toThrow(expected);
  });

  it("rejects fenced model output instead of repairing it", () => {
    const fenced = `\`\`\`json\n${JSON.stringify(extractionEnvelope())}\n\`\`\``;

    expect(() => parseExtractionEnvelope(fenced)).toThrow(
      "INVALID_ENVELOPE: expected exactly one JSON document"
    );
  });

  it("accepts one strict READY_FOR_REVIEW envelope", () => {
    const envelope = extractionEnvelope();

    expect(parseExtractionEnvelope(JSON.stringify(envelope))).toEqual(envelope);
  });

  it("keeps curator-authored candidates out of the exact-source extractor envelope", () => {
    const envelope = extractionEnvelope(curatorRoutineFixture({ status: "draft", review: null }));

    expect(() => parseExtractionEnvelope(JSON.stringify(envelope))).toThrow(
      "INVALID_ENVELOPE: extraction candidate must be source_evidenced"
    );
  });

  it("blocks unavailable or unacknowledged sources from publication", () => {
    const unavailable = routineFixture({ status: "published", availability: "unavailable" });
    const embedDisabled = routineFixture({ status: "published", availability: "embedding_disabled" });
    embedDisabled.review.availabilityWarningAcknowledged = false;

    expect(() => validateRoutine(unavailable, { publication: true })).toThrow(
      "PUBLICATION_BLOCKED: source availability must be available or embedding_disabled"
    );
    expect(() => validateRoutine(embedDisabled, { publication: true })).toThrow(
      "PUBLICATION_BLOCKED: embedding-disabled warning must be acknowledged"
    );
  });

  it("requires published status but preserves source-unknown prescriptions", () => {
    const reviewed = routineFixture({ status: "reviewed" });
    const sourceOnly = routineFixture({ status: "published" });
    sourceOnly.blocks[0].exercises[0].prescription = {
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide: false
    };
    const missingRepetitions = routineFixture({ status: "published" });
    missingRepetitions.blocks[0].exercises[0].prescription.value = null;
    missingRepetitions.blocks[0].exercises[0].prescription.sets = null;

    expect(() => validateRoutine(reviewed, { publication: true })).toThrow(
      "PUBLICATION_BLOCKED: status must be published"
    );
    expect(
      validateRoutine(sourceOnly, { publication: true })
    ).toEqual(sourceOnly);
    expect(
      validateRoutine(missingRepetitions, { publication: true })
    ).toEqual(missingRepetitions);
  });

  it("accepts source-unknown goals without weakening other required tag lists", () => {
    const sourceUnknownGoal = routineFixture();
    sourceUnknownGoal.goals = [];

    expect(validateRoutine(sourceUnknownGoal)).toEqual(sourceUnknownGoal);

    const missingMuscleGroups = routineFixture();
    missingMuscleGroups.muscleGroups = [];
    expect(() => validateRoutine(missingMuscleGroups)).toThrow(/SCHEMA_INVALID: muscleGroups/);

    const missingEquipment = routineFixture();
    missingEquipment.equipment = [];
    expect(() => validateRoutine(missingEquipment)).toThrow(/SCHEMA_INVALID: equipment/);
  });

  it("accepts a source-unknown routine duration", () => {
    const sourceUnknownDuration = routineFixture();
    sourceUnknownDuration.durationMinutes = null;

    expect(validateRoutine(sourceUnknownDuration)).toEqual(sourceUnknownDuration);
  });

  it("fails each strict envelope guard with a stable error", () => {
    const valid = extractionEnvelope();
    const cases = [
      ["{bad}", "INVALID_ENVELOPE: expected exactly one JSON document"],
      [JSON.stringify({ ...valid, extra: true }), "INVALID_ENVELOPE: expected only status, candidate, and warnings"],
      [JSON.stringify({ ...valid, status: "PUBLISHED" }), "INVALID_ENVELOPE: unknown status"],
      [JSON.stringify({ ...valid, warnings: [""] }), "INVALID_ENVELOPE: warnings must be non-empty strings"],
      [JSON.stringify({ ...valid, candidate: null }), "INVALID_ENVELOPE: READY_FOR_REVIEW requires one draft candidate"],
      [
        JSON.stringify({ status: "NEEDS_TRANSCRIPT", candidate: valid.candidate, warnings: [] }),
        "INVALID_ENVELOPE: non-ready status requires candidate null"
      ]
    ];

    for (const [input, message] of cases) {
      expect(() => parseExtractionEnvelope(input)).toThrow(message);
    }
    expect(
      parseExtractionEnvelope(
        JSON.stringify({ status: "NEEDS_TRANSCRIPT", candidate: null, warnings: ["Input missing"] })
      )
    ).toEqual({ status: "NEEDS_TRANSCRIPT", candidate: null, warnings: ["Input missing"] });
    expect(
      parseExtractionEnvelope(
        JSON.stringify({ status: "NEEDS_OBSERVATION", candidate: null, warnings: ["Visual facts missing"] })
      )
    ).toEqual({ status: "NEEDS_OBSERVATION", candidate: null, warnings: ["Visual facts missing"] });
    expect(
      parseExtractionEnvelope(
        JSON.stringify({ status: "INSUFFICIENT_EVIDENCE", candidate: null, warnings: ["Final evidence insufficient"] })
      )
    ).toEqual({ status: "INSUFFICIENT_EVIDENCE", candidate: null, warnings: ["Final evidence insufficient"] });
  });

  it("serializes object keys and routine arrays deterministically", () => {
    const value = {
      routines: [{ title: "Zulu", id: "z" }, { id: "a", title: "Alpha" }],
      schemaVersion: 2,
      catalogVersion: 1
    };

    expect(stableJsonStringify(value)).toBe(
      '{\n  "catalogVersion": 1,\n  "routines": [\n    {\n      "id": "z",\n      "title": "Zulu"\n    },\n    {\n      "id": "a",\n      "title": "Alpha"\n    }\n  ],\n  "schemaVersion": 2\n}\n'
    );
  });
});
