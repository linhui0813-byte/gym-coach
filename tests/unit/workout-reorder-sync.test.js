import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter, memoryWorkoutStorage } from "../helpers/fake-workout-adapter.js";
const workout = { name: "My workout", items: [1, 2, 3].map(n => ({ exerciseId: `source:1:${n}`, sets: n, reps: 8, restSeconds: 60, done: n === 1 })) };
const ids = workout.items.map(i => i.exerciseId), next = [ids[2], ids[0], ids[1]];
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
async function setup(options = {}) {
  const adapter = fakeWorkoutAdapter(), storage = memoryWorkoutStorage(), sync = createWorkoutSync({ adapter, storage, ...options });
  adapter.emitAuth({ uid: "alice" }); await tick(); await adapter.create("alice", "saved", workout);
  return { adapter, storage, sync };
}
const order = sync => sync.getSnapshot().workouts[0]?.workout.items.map(i => i.exerciseId);
afterEach(() => vi.useRealTimers());
describe("saved workout order sync", () => {
  it("saves an order without modifying targets, the draft, or local import originals", async () => {
    const { sync, storage, adapter } = await setup(); storage.setItem("gym-coach.workouts.v1", "local originals");
    const draft = sync.getSnapshot().draft;
    await sync.reorder("saved", ids, next);
    expect(order(sync)).toEqual(next); expect(sync.getSnapshot().draft).toEqual(draft);
    expect(adapter.records.get("alice").get("saved").workout.items).toEqual([workout.items[2], workout.items[0], workout.items[1]]);
    expect(storage.getItem("gym-coach.workouts.v1")).toBe("local originals");
    expect(sync.getSnapshot().phase).toBe("ready"); sync.dispose();
  });
  it("waits for acknowledgement and rejects duplicate saves, deletions and reorders", async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorder; let release;
    adapter.reorder = async (...args) => { await new Promise(resolve => { release = resolve; }); return reorder(...args); };
    const saving = sync.reorder("saved", ids, next);
    expect(order(sync)).toEqual(ids); expect(sync.getSnapshot().phase).toBe("reordering");
    await expect(sync.reorder("saved", ids, next)).rejects.toThrow(/wait/i);
    await expect(sync.remove("saved")).rejects.toThrow(/wait/i);
    await expect(sync.save(workout)).rejects.toThrow(/wait/i);
    release(); await saving; expect(order(sync)).toEqual(next); sync.dispose();
  });
  it("keeps confirmed data on failure and permits retry", async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorder;
    adapter.reorder = async () => { throw new Error("Unavailable"); };
    await expect(sync.reorder("saved", ids, next)).rejects.toThrow(/order/i);
    expect(order(sync)).toEqual(ids); expect(sync.getSnapshot().phase).toBe("error");
    adapter.reorder = reorder; await sync.reorder("saved", ids, next); expect(order(sync)).toEqual(next); sync.dispose();
  });
  it("reports an uncertain timeout without claiming the order was saved", async () => {
    vi.useFakeTimers(); const { sync, adapter } = await setup({ saveTimeoutMs: 40 });
    adapter.reorder = () => new Promise(() => {});
    const result = sync.reorder("saved", ids, next), rejected = expect(result).rejects.toThrow(/not confirmed/i);
    await vi.advanceTimersByTimeAsync(41); await rejected;
    expect(order(sync)).toEqual(ids); expect(sync.getSnapshot().phase).toBe("error"); sync.dispose();
  });
  it("ignores late results after switching accounts", async () => {
    const { sync, adapter } = await setup(); let release;
    adapter.reorder = () => new Promise(resolve => { release = resolve; });
    const result = sync.reorder("saved", ids, next), rejected = expect(result).rejects.toThrow(/account changed/i);
    adapter.emitAuth({ uid: "bob" }); await tick(); release({ id: "saved", workout }); await rejected;
    expect(sync.getSnapshot().user.uid).toBe("bob"); expect(sync.getSnapshot().workouts).toEqual([]); sync.dispose();
  });
  it("rejects stale order and invalid membership before saving", async () => {
    const { sync, adapter } = await setup(); await adapter.reorder("alice", "saved", ids, next);
    await expect(sync.reorder("saved", ids, [ids[1], ids[2], ids[0]])).rejects.toThrow(/changed|order/i);
    await expect(sync.reorder("saved", next, [ids[0]])).rejects.toThrow(/every exercise/i);
    await expect(sync.reorder("missing", ids, next)).rejects.toThrow(/available|missing/i);
    expect(order(sync)).toEqual(next); sync.dispose();
  });
  it("does not replace a newer server order with an older operation result", async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorder; let release;
    adapter.reorder = async (...args) => { const result = await reorder(...args); await new Promise(resolve => { release = resolve; }); return result; };
    const saving = sync.reorder("saved", ids, next); await tick();
    const newest = [ids[1], ids[0], ids[2]]; await reorder("alice", "saved", next, newest);
    release(); await saving; expect(order(sync)).toEqual(newest); sync.dispose();
  });
});
