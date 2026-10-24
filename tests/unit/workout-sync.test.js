import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkoutSync, cloudDraftKey } from "../../src/workout-sync.js";
import { WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { fakeWorkoutAdapter, memoryWorkoutStorage } from "../helpers/fake-workout-adapter.js";

const workout = { name: "Chest + Back", items: [{ exerciseId: "source:1:1", sets: null, reps: null, restSeconds: null, done: false }] };
const alice = { uid: "alice", displayName: "Alice", email: "alice@example.test" };
const bob = { uid: "bob", displayName: "Bob", email: "bob@example.test" };
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
function setup(options = {}) {
  const adapter = fakeWorkoutAdapter(), storage = memoryWorkoutStorage();
  const sync = createWorkoutSync({ adapter, storage, makeId: () => "stable-save-id", ...options });
  return { adapter, storage, sync };
}
afterEach(() => vi.useRealTimers());

describe("private workout sync controller", () => {
  it("stays explicitly local-only without cloud configuration", () => {
    const sync = createWorkoutSync({ adapter: null, storage: memoryWorkoutStorage() });
    expect(sync.getSnapshot()).toMatchObject({ configured: false, user: null, phase: "unconfigured", workouts: [] });
  });
  it("signs in and publishes only server-acknowledged named snapshots", async () => {
    const { sync, adapter } = setup();
    await sync.signIn(); await tick();
    expect(sync.getSnapshot()).toMatchObject({ user: alice, phase: "ready" });
    expect(await sync.save(workout)).toEqual({ id: "stable-save-id", created: true });
    expect(sync.getSnapshot()).toMatchObject({ phase: "ready", lastSavedId: "stable-save-id", pending: null });
    expect(adapter.records.get("alice").get("stable-save-id").workout).toEqual(workout);
  });
  it("immediately removes A's list and ignores its delayed callbacks after switching to B", async () => {
    const { sync, adapter } = setup();
    adapter.emitAuth(alice); await tick(); await sync.save(workout);
    const oldListener = adapter.listeners[0];
    adapter.emitAuth(bob);
    expect(sync.getSnapshot()).toMatchObject({ user: bob, workouts: [], phase: "loading" });
    oldListener.onData({ workouts: [{ id: "private-a", workout }], invalidCount: 0 });
    await tick();
    expect(sync.getSnapshot().workouts).toEqual([]);
  });
  it("does not apply a delayed save result to another signed-in user", async () => {
    const { sync, adapter } = setup(); const pending = deferred();
    adapter.create = () => pending.promise;
    adapter.emitAuth(alice); await tick();
    const saving = sync.save(workout); const failure = expect(saving).rejects.toThrow(/account changed/i);
    adapter.emitAuth(bob); await tick(); pending.resolve({ id: "stable-save-id", created: true });
    await failure;
    expect(sync.getSnapshot()).toMatchObject({ user: bob, workouts: [], lastSavedId: null });
  });
  it("retains a timed-out save identity across reload and does not mark it synced", async () => {
    vi.useFakeTimers();
    const { sync, adapter, storage } = setup({ saveTimeoutMs: 50 });
    adapter.create = () => new Promise(() => {});
    adapter.emitAuth(alice); await tick();
    const result = sync.save(workout); const failure = expect(result).rejects.toThrow(/taking too long/i);
    await vi.advanceTimersByTimeAsync(51); await failure;
    expect(sync.getSnapshot()).toMatchObject({ phase: "error", lastSavedId: null, pending: { id: "stable-save-id" } });
    sync.dispose();
    const nextAdapter = fakeWorkoutAdapter();
    const next = createWorkoutSync({ adapter: nextAdapter, storage, makeId: () => "must-not-be-used" });
    nextAdapter.emitAuth(alice); await tick();
    expect((await next.save(workout)).id).toBe("stable-save-id");
    expect([...nextAdapter.records.get("alice").keys()]).toEqual(["stable-save-id"]);
  });
  it("keeps recovery data account-scoped and never modifies the legacy guest key", async () => {
    const { sync, adapter, storage } = setup();
    storage.setItem(WORKOUT_STORAGE_KEY, "legacy bytes");
    adapter.emitAuth(alice); await tick(); sync.setDraft(workout);
    expect(JSON.parse(storage.getItem(cloudDraftKey("alice"))).active).toEqual(workout);
    adapter.emitAuth(bob); await tick();
    expect(sync.getSnapshot().draft.items).toEqual([]);
    expect(storage.getItem(WORKOUT_STORAGE_KEY)).toBe("legacy bytes");
  });
  it("makes explicit import idempotent while preserving local originals", async () => {
    const { sync, adapter, storage } = setup(); adapter.emitAuth(alice); await tick();
    storage.setItem(WORKOUT_STORAGE_KEY, "original bytes");
    const records = [{ id: "local-one", workout }];
    expect(await sync.importWorkouts(records)).toEqual({ created: 1, skipped: 0 });
    expect(await sync.importWorkouts(records)).toEqual({ created: 0, skipped: 1 });
    expect([...adapter.records.get("alice").keys()]).toEqual(["import-local-one"]);
    expect(storage.getItem(WORKOUT_STORAGE_KEY)).toBe("original bytes");
  });
  it("stops subsequent import writes if the account changes mid-import", async () => {
    const { sync, adapter } = setup(); adapter.emitAuth(alice); await tick();
    const first = deferred(); adapter.create = () => first.promise;
    const importing = sync.importWorkouts([{ id: "one", workout }, { id: "two", workout }]);
    const failure = expect(importing).rejects.toThrow(/account changed/i);
    adapter.emitAuth(bob); await tick(); first.resolve({ created: true }); await failure;
    expect(sync.getSnapshot()).toMatchObject({ user: bob, workouts: [], importResult: null });
  });
  it("preserves malformed recovery storage and refuses to overwrite it", async () => {
    const storage = memoryWorkoutStorage(); storage.setItem(cloudDraftKey("alice"), "broken");
    const { sync, adapter } = setup({ storage }); adapter.emitAuth(alice); await tick();
    await expect(sync.save(workout)).rejects.toThrow(/recovery/i);
    expect(storage.getItem(cloudDraftKey("alice"))).toBe("broken");
    expect(adapter.records.size).toBe(0);
  });
  it("keeps a newer selection when an earlier save completes", async () => {
    const { sync, adapter } = setup(); adapter.emitAuth(alice); await tick();
    const response = deferred(); adapter.create = () => response.promise;
    const saving = sync.save(workout);
    const newer = { ...workout, name: "Next session" }; sync.setDraft(newer);
    response.resolve({ id: "stable-save-id", created: true }); await saving;
    expect(sync.getSnapshot().draft).toEqual(newer);
  });
  it("clears displayed private data before sign-out finishes", async () => {
    const { sync, adapter } = setup(); adapter.emitAuth(alice); await tick(); await sync.save(workout);
    const response = deferred(); adapter.signOut = () => response.promise;
    const signingOut = sync.signOut();
    expect(sync.getSnapshot()).toMatchObject({ user: null, workouts: [] });
    response.resolve(); await signingOut;
    expect(sync.getSnapshot().phase).toBe("signed-out");
  });
  it("reports canceled sign-in and prevents saving without an authenticated account", async () => {
    const { sync, adapter } = setup(); adapter.signIn = async () => { throw { code: "auth/popup-closed-by-user" }; };
    await expect(sync.signIn()).rejects.toThrow(/canceled/i);
    await expect(sync.save(workout)).rejects.toThrow(/sign in/i);
    expect(sync.getSnapshot().user).toBe(null);
  });
  it.each([bob, null])("rejects a late sign-in result after the account changed to %j", async nextUser => {
    const { sync, adapter } = setup(); const response = deferred();
    adapter.emitAuth(null); adapter.signIn = () => response.promise;
    const signingIn = sync.signIn();
    const failure = expect(signingIn).rejects.toThrow(/account changed/i);
    adapter.emitAuth(alice); adapter.emitAuth(nextUser); await tick();
    response.resolve({ user: alice }); await failure;
    expect(sync.getSnapshot()).toMatchObject({ user: nextUser, workouts: [], lastSavedId: null });
    expect(adapter.records.size).toBe(0);
  });
  it("exposes copies and stops stale callbacks after disposal", async () => {
    const { sync, adapter } = setup(); adapter.emitAuth(alice); await tick();
    const copy = sync.getSnapshot(); copy.workouts.push({ id: "injected" });
    expect(sync.getSnapshot().workouts).toEqual([]);
    const listener = adapter.listeners[0]; sync.dispose();
    listener.onData({ workouts: [{ id: "late", workout }], invalidCount: 0 });
    expect(sync.getSnapshot().workouts).toEqual([]);
  });
  it("retains confirmed records on a listener failure and reconnects explicitly", async () => {
    const { sync, adapter } = setup(); adapter.emitAuth(alice); await tick(); await sync.save(workout);
    const old = adapter.listeners.at(-1); old.onError(new Error("Unavailable"));
    expect(sync.getSnapshot()).toMatchObject({ phase: "error", workouts: [{ id: "stable-save-id" }] });
    expect(sync.getSnapshot().error).toMatch(/connection/i);
    sync.refresh(); await tick();
    expect(sync.getSnapshot()).toMatchObject({ phase: "ready", error: "", workouts: [{ id: "stable-save-id" }] });
    old.onError(new Error("Late failure"));
    expect(sync.getSnapshot().phase).toBe("ready");
  });
  it("retries a partial import without replacing the completed record or changing local bytes", async () => {
    const { sync, adapter, storage } = setup(); adapter.emitAuth(alice); await tick();
    storage.setItem(WORKOUT_STORAGE_KEY, "untouched local originals");
    const create = adapter.create; let failSecond = true;
    adapter.create = async (uid, id, value, options) => {
      if (id === "import-two" && failSecond) throw new Error("Connection lost");
      return create(uid, id, value, options);
    };
    const records = [{ id: "one", workout }, { id: "two", workout: { ...workout, name: "Second" } }];
    await expect(sync.importWorkouts(records)).rejects.toThrow("Connection lost");
    expect(sync.getSnapshot()).toMatchObject({ phase: "error", importResult: { created: 1, skipped: 0 } });
    failSecond = false;
    expect(await sync.importWorkouts(records)).toEqual({ created: 1, skipped: 1 });
    expect([...adapter.records.get("alice").keys()]).toEqual(["import-one", "import-two"]);
    expect(storage.getItem(WORKOUT_STORAGE_KEY)).toBe("untouched local originals");
  });
});
