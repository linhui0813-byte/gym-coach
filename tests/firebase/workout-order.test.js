import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { createFirestoreWorkoutStore } from "../../src/firebase-workout-store.js";
import { decodeCloudWorkout } from "../../src/cloud-workout.js";

const workout = { name: "Ordered day", items: [1, 2, 3].map(n => ({ exerciseId: `source:1:${n}`, sets: n, reps: 8, restSeconds: 60, done: n === 1 })) };
const ids = workout.items.map(i => i.exerciseId), next = [ids[2], ids[0], ids[1]];
const google = { firebase: { sign_in_provider: "google.com" } };
let env;
const db = uid => env.authenticatedContext(uid, google).firestore();
const path = "users/alice/workouts/one";
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: "demo-gym-coach", firestore: { host: "127.0.0.1", port: 9080, rules: await readFile("firestore.rules", "utf8") } }); });
beforeEach(async () => env.clearFirestore());
afterAll(async () => env?.cleanup());
async function setup() { const database = db("alice"), store = createFirestoreWorkoutStore(database); await store.create("alice", "one", workout); return { database, store, ref: doc(database, path) }; }
function watch(store, predicate) {
  let stop;
  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop?.(); reject(new Error("Server order timeout")); }, 10000);
    stop = store.listen("alice", value => { if (predicate(value)) { clearTimeout(timer); resolve(value); } }, error => { clearTimeout(timer); reject(error); });
  });
  return { promise, close: () => stop?.() };
}
describe("real cloud order persistence", () => {
  it("writes only the original-index order, retaining snapshot identity, content and creation time", async () => {
    const { store, ref } = await setup(), before = (await getDoc(ref)).data();
    await store.reorder("alice", "one", ids, next);
    const after = (await getDoc(ref)).data();
    expect(after).toEqual({ ...before, exerciseOrder: [2, 0, 1] });
    expect(decodeCloudWorkout("one", after).workout.items).toEqual([workout.items[2], workout.items[0], workout.items[1]]);
    await store.reorder("alice", "one", next, ids);
    expect((await getDoc(ref)).data()).toEqual({ ...before, exerciseOrder: [0, 1, 2] });
  });
  it("propagates the new order to an independent client through a confirmed snapshot", async () => {
    const { store } = await setup(), second = createFirestoreWorkoutStore(db("alice"));
    const listener = watch(second, v => v.workouts[0]?.workout.items[0].exerciseId === ids[2]);
    try { await store.reorder("alice", "one", ids, next); expect((await listener.promise).workouts[0].workout.items.map(i => i.exerciseId)).toEqual(next); }
    finally { listener.close(); }
  });
  it("makes a retry idempotent and preserves reordered imports", async () => {
    const { store, ref } = await setup(); await store.reorder("alice", "one", ids, next);
    const before = (await getDoc(ref)).data();
    await store.reorder("alice", "one", ids, next);
    await store.create("alice", "one", workout, { skipExisting: true });
    expect((await getDoc(ref)).data()).toEqual(before);
  });
  it("rejects stale conflicting orders and permits only one concurrent winner", async () => {
    const { store, ref } = await setup(), second = createFirestoreWorkoutStore(db("alice")), other = [ids[1], ids[2], ids[0]];
    const results = await Promise.allSettled([store.reorder("alice", "one", ids, next), second.reorder("alice", "one", ids, other)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find(r => r.status === "rejected").reason.message).toMatch(/changed.*device/i);
    const saved = decodeCloudWorkout("one", (await getDoc(ref)).data()).workout.items.map(i => i.exerciseId);
    expect([next, other]).toContainEqual(saved);
  });
  it("rejects missing, duplicated and unknown membership and never recreates deleted records", async () => {
    const { store, ref } = await setup(), before = (await getDoc(ref)).data();
    for (const bad of [ids.slice(1), [ids[0], ids[0], ids[1]], [ids[0], ids[1], "other:1:1"]]) await expect(store.reorder("alice", "one", ids, bad)).rejects.toThrow();
    expect((await getDoc(ref)).data()).toEqual(before);
    await store.remove("alice", "one"); await expect(store.reorder("alice", "one", ids, next)).rejects.toThrow(/available/i);
    expect((await getDoc(ref)).exists()).toBe(false);
  });
  it("permits owner order updates but denies original-field and unrelated-path updates", async () => {
    const { ref } = await setup(), before = (await getDoc(ref)).data();
    await assertSucceeds(updateDoc(ref, { exerciseOrder: [2, 0, 1] }));
    for (const change of [{ name: "Changed" }, { workoutJson: "{}" }, { schemaVersion: 2 }, { createdAt: before.createdAt.toMillis() }, { extra: true }, { exerciseOrder: [0, 1, 2], workoutJson: "{}" }]) await assertFails(updateDoc(ref, change));
    await assertFails(updateDoc(doc(db("alice"), "users/alice/unrelated/one"), { exerciseOrder: [0] }));
    expect((await getDoc(ref)).data()).toEqual({ ...before, exerciseOrder: [2, 0, 1] });
  });
  it("denies cross-account, guest and non-Google order updates", async () => {
    const { ref } = await setup();
    const providers = [db("bob"), env.unauthenticatedContext().firestore(), env.authenticatedContext("alice", { firebase: { sign_in_provider: "password" } }).firestore()];
    for (const database of providers) await assertFails(updateDoc(doc(database, path), { exerciseOrder: [2, 0, 1] }));
    expect((await getDoc(ref)).data().exerciseOrder).toBeUndefined();
  });
  it("denies malformed index fields and keeps creation create-only", async () => {
    const { ref, database } = await setup(), before = (await getDoc(ref)).data();
    for (const exerciseOrder of [null, "0,1,2", [], [0, 0, 1], [-1, 0, 1], [0, 1, 60], ["0", 1, 2], [0, 1.5, 2], Array.from({ length: 61 }, (_, i) => i)]) await assertFails(updateDoc(ref, { exerciseOrder }));
    await assertFails(setDoc(doc(database, "users/alice/workouts/extra"), { ...before, exerciseOrder: [0, 1, 2] }));
    expect((await getDoc(ref)).data()).toEqual(before);
  });
  it("isolates an owner-written wrong-length order instead of inventing or dropping exercises", async () => {
    const { store, ref } = await setup(); await store.create("alice", "valid", workout);
    // Rules bound the index field; only the strict decoder knows the JSON's item count.
    await updateDoc(ref, { exerciseOrder: [0] });
    const listener = watch(store, value => value.invalidCount === 1);
    try { const result = await listener.promise; expect(result.workouts.map(w => w.id)).toEqual(["valid"]); }
    finally { listener.close(); }
  });
});
