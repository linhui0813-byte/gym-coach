import { describe, expect, it } from "vitest";
import { reorderWorkout } from "../../src/workout-plan.js";
import { decodeCloudWorkout, encodeCloudWorkout } from "../../src/cloud-workout.js";

const item = (n, values = {}) => ({ exerciseId: `source:1:${n}`, sets: null, reps: null, restSeconds: null, done: false, ...values });
const workout = { name: "My day", items: [item(1, { sets: 3, done: true }), item(2, { reps: 8 }), item(3, { restSeconds: 75 })] };
const ids = workout.items.map(i => i.exerciseId);
const timestamp = { toMillis: () => 1700000000000 };

describe("saved exercise ordering", () => {
  it("changes only order and retains every authored value without mutating the source", () => {
    const before = structuredClone(workout);
    expect(reorderWorkout(workout, [ids[2], ids[0], ids[1]])).toEqual({ name: workout.name, items: [workout.items[2], workout.items[0], workout.items[1]] });
    expect(workout).toEqual(before);
    expect(reorderWorkout(workout, ids)).toEqual(workout);
  });
  it("rejects missing, extra, repeated, unknown and non-array orders", () => {
    for (const order of [null, "1,2,3", [], ids.slice(1), [...ids, "source:1:4"], [ids[0], ids[0], ids[1]], [ids[0], ids[1], "other:1:1"]]) {
      expect(() => reorderWorkout(workout, order)).toThrow(/order|exercise/i);
    }
  });
  it("reads optional cloud order while preserving the immutable snapshot", () => {
    const data = { ...encodeCloudWorkout(workout), createdAt: timestamp, exerciseOrder: [2, 0, 1] };
    const before = data.workoutJson;
    expect(decodeCloudWorkout("saved", data).workout).toEqual(reorderWorkout(workout, [ids[2], ids[0], ids[1]]));
    expect(data.workoutJson).toBe(before);
    delete data.exerciseOrder;
    expect(decodeCloudWorkout("saved", data).workout).toEqual(workout);
  });
  it("rejects malformed cloud permutations and unknown envelope fields", () => {
    const data = { ...encodeCloudWorkout(workout), createdAt: timestamp };
    for (const exerciseOrder of [null, {}, [], [0], [0, 0, 1], [0, 1, 3], [-1, 0, 1], [0, 1.5, 2], ["0", 1, 2]]) {
      expect(() => decodeCloudWorkout("saved", { ...data, exerciseOrder })).toThrow();
    }
    expect(() => decodeCloudWorkout("saved", { ...data, exerciseOrder: [2, 1, 0], owner: "forged" })).toThrow();
  });
});
