import { describe, expect, it } from "vitest";
import { cloudImportId, decodeCloudWorkout, encodeCloudWorkout, sameCloudWorkout } from "../../src/cloud-workout.js";

const workout = { name: "Chest + Back", items: [{ exerciseId: "source-one:1:2", sets: 3, reps: 10, restSeconds: 75, done: true }] };
const timestamp = { toMillis: () => 1700000000000 };

describe("private cloud workout contract", () => {
  it("round-trips source identity, order, and older authored targets", () => {
    const encoded = encodeCloudWorkout(workout);
    expect(encoded.name).toBe("Chest + Back");
    expect(decodeCloudWorkout("saved-1", { ...encoded, createdAt: timestamp })).toEqual({ id: "saved-1", workout, createdAt: 1700000000000 });
    expect(workout.items[0].done).toBe(true);
  });
  it("preserves unavailable source references instead of discarding them", () => {
    const older = { ...workout, items: [{ ...workout.items[0], exerciseId: "old-source:3:9" }] };
    expect(decodeCloudWorkout("older", { ...encodeCloudWorkout(older), createdAt: timestamp }).workout).toEqual(older);
  });
  it("rejects empty uploads and repeated exercises", () => {
    expect(() => encodeCloudWorkout({ name: "Empty", items: [] })).toThrow();
    expect(() => encodeCloudWorkout({ ...workout, items: [workout.items[0], workout.items[0]] })).toThrow();
  });
  it("rejects invalid versions, extra fields, malformed payloads, and name mismatches", () => {
    const valid = { ...encodeCloudWorkout(workout), createdAt: timestamp };
    for (const invalid of [{ ...valid, schemaVersion: 2 }, { ...valid, owner: "somebody" }, { ...valid, workoutJson: "{" }, { ...valid, name: "Another" }, { ...valid, createdAt: null }]) {
      expect(() => decodeCloudWorkout("saved-1", invalid)).toThrow();
    }
  });
  it("rejects unsafe document paths and oversized serialized data", () => {
    const valid = { ...encodeCloudWorkout(workout), createdAt: timestamp };
    for (const id of ["../other", "a/b", "", "x".repeat(129)]) expect(() => decodeCloudWorkout(id, valid)).toThrow();
    expect(() => decodeCloudWorkout("safe", { ...valid, workoutJson: "x".repeat(64001) })).toThrow();
  });
  it("makes repeat imports deterministic without names determining identity", () => {
    expect(cloudImportId("local-uuid")).toBe("import-local-uuid");
    expect(cloudImportId("local-uuid")).toBe(cloudImportId("local-uuid"));
    expect(cloudImportId("x".repeat(100))).toHaveLength(107);
    expect(() => cloudImportId("../another")).toThrow();
  });
  it("compares canonical snapshots without treating a different name as a retry", () => {
    expect(sameCloudWorkout(encodeCloudWorkout(workout), workout)).toBe(true);
    expect(sameCloudWorkout(encodeCloudWorkout(workout), { ...workout, name: "Another" })).toBe(false);
  });
});
