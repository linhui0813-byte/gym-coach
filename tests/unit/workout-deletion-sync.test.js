import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkoutSync, cloudDraftKey } from "../../src/workout-sync.js";
import { WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { fakeWorkoutAdapter, memoryWorkoutStorage } from "../helpers/fake-workout-adapter.js";

const workout = { name: "Chest", items: [{ exerciseId: "source:1:1", sets: null, reps: null, restSeconds: null, done: false }] };
const alice = { uid: "alice" }, bob = { uid: "bob" };
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
async function setup(options = {}) {
  const adapter = fakeWorkoutAdapter(), storage = memoryWorkoutStorage();
  const sync = createWorkoutSync({ adapter, storage, ...options });
  adapter.emitAuth(alice); await tick();
  await adapter.create("alice", "one", workout);
  await adapter.create("alice", "two", { ...workout, name: "Keep" });
  return { sync, adapter, storage };
}
afterEach(() => vi.useRealTimers());

describe("saved-workout deletion sync", () => {
  it("keeps the card until acknowledgement, removes only its ID, and preserves drafts and local originals", async () => {
    const { sync, adapter, storage } = await setup();
    const pending = deferred(), remove = adapter.remove;
    adapter.remove = async (...args) => { await pending.promise; return remove(...args); };
    sync.setDraft({ ...workout, name: "Next selection" });
    storage.setItem(WORKOUT_STORAGE_KEY, "local original bytes");
    const deleting = sync.remove("one");
    expect(sync.getSnapshot()).toMatchObject({ phase: "deleting", workouts: [{ id: "one" }, { id: "two" }] });
    await expect(sync.remove("two")).rejects.toThrow(/wait/i);
    await expect(sync.save(workout)).rejects.toThrow(/wait/i);
    await expect(sync.importWorkouts([])).rejects.toThrow(/wait/i);
    pending.resolve(); await deleting;
    expect(sync.getSnapshot()).toMatchObject({ phase: "ready", workouts: [{ id: "two" }], draft: { name: "Next selection" } });
    expect([...adapter.records.get("alice").keys()]).toEqual(["two"]);
    expect(storage.getItem(WORKOUT_STORAGE_KEY)).toBe("local original bytes");
  });
  it("retains the workout on rejection and supports a successful retry", async () => {
    const { sync, adapter } = await setup(), remove = adapter.remove;
    adapter.remove = async () => { throw new Error("permission-denied"); };
    await expect(sync.remove("one")).rejects.toThrow(/could not be deleted/i);
    expect(sync.getSnapshot()).toMatchObject({ phase: "error", workouts: [{ id: "one" }, { id: "two" }] });
    adapter.remove = remove; await sync.remove("one");
    expect(sync.getSnapshot()).toMatchObject({ phase: "ready", error: "", workouts: [{ id: "two" }] });
  });
  it("reports an uncertain timeout without hiding the card or claiming success", async () => {
    const { sync, adapter } = await setup({ saveTimeoutMs: 50 }); vi.useFakeTimers();
    adapter.remove = () => new Promise(() => {});
    const deleting = sync.remove("one"), failure = expect(deleting).rejects.toThrow(/not confirmed/i);
    await vi.advanceTimersByTimeAsync(51); await failure;
    expect(sync.getSnapshot()).toMatchObject({ phase: "error", workouts: [{ id: "one" }, { id: "two" }] });
  });
  it.each([bob, null])("does not apply a delayed delete to a changed account %j", async next => {
    const { sync, adapter } = await setup(), pending = deferred(); adapter.remove = () => pending.promise;
    const deleting = sync.remove("one"), failure = expect(deleting).rejects.toThrow(/account changed/i);
    adapter.emitAuth(next); await tick(); pending.resolve(); await failure;
    expect(sync.getSnapshot()).toMatchObject({ user: next ? { uid: "bob" } : null, workouts: [], error: "" });
  });
  it("requires authentication and a valid snapshot ID, and allows an already-removed ID to be retried", async () => {
    const { sync, adapter } = await setup();
    await expect(sync.remove("../one")).rejects.toThrow(/identity/i);
    await sync.remove("missing");
    expect(sync.getSnapshot().workouts.map(x => x.id)).toEqual(["one", "two"]);
    adapter.emitAuth(null); await expect(sync.remove("one")).rejects.toThrow(/sign in/i);
    expect([...adapter.records.get("alice").keys()]).toEqual(["one", "two"]);
  });
  it("clears a pending retry for the deleted snapshot without discarding the unfinished selection", async () => {
    const adapter = fakeWorkoutAdapter(), storage = memoryWorkoutStorage();
    storage.setItem(cloudDraftKey("alice"), JSON.stringify({ recoveryVersion: 1, active: workout, pending: { id: "one", workout } }));
    const sync = createWorkoutSync({ adapter, storage }); adapter.emitAuth(alice); await tick();
    await adapter.create("alice", "one", workout); await sync.remove("one");
    expect(sync.getSnapshot()).toMatchObject({ pending: null, draft: workout, workouts: [] });
    expect(JSON.parse(storage.getItem(cloudDraftKey("alice"))).pending).toBe(null);
  });
});
