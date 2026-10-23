// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { WORKOUT_STORAGE_KEY, createWorkout, updateWorkout, emptyWorkoutState,
  serializeWorkout, parseWorkout, loadWorkoutState, persistWorkoutState } from "../../src/workout-plan.js";

const first = "one:1:1", second = "two:1:2";
const ids = new Set([first, second]);
const add = (plan, exerciseId) => updateWorkout(plan, { type: "add", exerciseId });

describe("personal workout plans", () => {
  beforeEach(() => localStorage.clear());

  it("starts with blank personal targets and does not duplicate a source entry", () => {
    const original = createWorkout();
    const plan = add(original, first);
    expect(original).toEqual({ name: "Today's workout", items: [] });
    expect(plan.items).toEqual([{ exerciseId: first, sets: null, reps: null, restSeconds: null, done: false }]);
    expect(add(plan, first)).toEqual(plan);
  });

  it("moves, removes, renames, and resets completion without mutating input", () => {
    const original = add(add(createWorkout(), first), second);
    const moved = updateWorkout(original, { type: "move", exerciseId: second, direction: -1 });
    expect(moved.items.map(i => i.exerciseId)).toEqual([second, first]);
    expect(updateWorkout(moved, { type: "move", exerciseId: second, direction: -1 })).toEqual(moved);
    expect(updateWorkout(moved, { type: "move", exerciseId: first, direction: 1 })).toEqual(moved);
    const checked = updateWorkout(moved, { type: "toggle", exerciseId: first });
    expect(checked.items[1].done).toBe(true);
    expect(updateWorkout(checked, { type: "reset" }).items.every(i => !i.done)).toBe(true);
    const renamed = updateWorkout(checked, { type: "rename", name: "  Chest A  " });
    expect(renamed.name).toBe("Chest A");
    expect(updateWorkout(renamed, { type: "remove", exerciseId: second }).items.map(i => i.exerciseId)).toEqual([first]);
    expect(original.items.map(i => i.exerciseId)).toEqual([first, second]);
    expect(original.items.every(i => !i.done)).toBe(true);
  });

  it("keeps personal targets independent and accepts zero rest or blank values", () => {
    const plan = add(createWorkout(), first);
    const edited = updateWorkout(plan, { type: "target", exerciseId: first, field: "sets", value: 3 });
    expect(edited.items[0].sets).toBe(3);
    expect(plan.items[0].sets).toBeNull();
    expect(updateWorkout(edited, { type: "target", exerciseId: first, field: "restSeconds", value: 0 }).items[0].restSeconds).toBe(0);
    expect(updateWorkout(edited, { type: "target", exerciseId: first, field: "sets", value: null }).items[0].sets).toBeNull();
  });

  it.each([
    { type: "target", exerciseId: first, field: "sets", value: 0 },
    { type: "target", exerciseId: first, field: "reps", value: 1.5 },
    { type: "target", exerciseId: first, field: "restSeconds", value: -1 },
    { type: "target", exerciseId: first, field: "name", value: 4 },
    { type: "target", exerciseId: first, field: "__proto__", value: null },
    { type: "rename", name: " " },
    { type: "add", exerciseId: "../arbitrary" },
    { type: "move", exerciseId: first, direction: 100 },
    { type: "unknown" }
  ])("rejects invalid edits: %j", action => {
    expect(() => updateWorkout(add(createWorkout(), first), action)).toThrow();
  });

  it("exports and imports a plan without its local saved identity", () => {
    const plan = updateWorkout(add(createWorkout(), first), { type: "rename", name: "Chest A" });
    const text = serializeWorkout(plan);
    expect(JSON.parse(text)).toEqual({ workoutVersion: 1, workout: plan });
    expect(parseWorkout(text, ids)).toEqual(plan);
    expect(() => parseWorkout(text, new Set())).toThrow(/unavailable/i);
  });

  it.each([
    "not json", "null", JSON.stringify({ workoutVersion: 9, workout: {} }),
    JSON.stringify({ workoutVersion: 1, workout: { name: "A", items: [{}] } }),
    JSON.stringify({ workoutVersion: 1, workout: { name: "A", items: [], extra: "bad" } })
  ])("rejects damaged transfers: %s", text => {
    expect(() => parseWorkout(text, ids)).toThrow();
  });

  it("rejects duplicate entries, oversized plans and invalid imported targets", () => {
    const plan = add(createWorkout(), first);
    const wrap = workout => JSON.stringify({ workoutVersion: 1, workout });
    expect(() => parseWorkout(wrap({ ...plan, items: [plan.items[0], plan.items[0]] }), ids)).toThrow();
    expect(() => parseWorkout(wrap({ ...plan, items: Array(61).fill(plan.items[0]) }), ids)).toThrow();
    expect(() => parseWorkout(wrap({ ...plan, items: [{ ...plan.items[0], sets: 101 }] }), ids)).toThrow();
    expect(() => parseWorkout(" ".repeat(200001), ids)).toThrow();
  });

  it("round-trips active and named plans through real localStorage, retaining unavailable references", () => {
    const state = { ...emptyWorkoutState(), active: add(createWorkout(), first), activeId: "saved-1",
      workouts: [{ id: "saved-1", workout: add(createWorkout(), second) }] };
    expect(persistWorkoutState(localStorage, state)).toBeNull();
    expect(loadWorkoutState(localStorage)).toEqual({ state, error: null });
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY))).toEqual(state);
  });

  it("reports unavailable storage and preserves damaged stored bytes", () => {
    localStorage.setItem(WORKOUT_STORAGE_KEY, "damaged");
    expect(loadWorkoutState(localStorage).error).toMatch(/could not be loaded/i);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe("damaged");
    expect(loadWorkoutState({ getItem() { throw new Error("denied"); } }).error).toMatch(/could not be loaded/i);
    expect(persistWorkoutState({ setItem() { throw new Error("full"); } }, emptyWorkoutState())).toMatch(/could not be saved/i);
    expect(loadWorkoutState(localStorage).state).toEqual(emptyWorkoutState());
  });
});
