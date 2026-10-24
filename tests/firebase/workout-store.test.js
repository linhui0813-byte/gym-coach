import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, setDoc, serverTimestamp } from "firebase/firestore";
import { createFirestoreWorkoutStore } from "../../src/firebase-workout-store.js";
import { encodeCloudWorkout } from "../../src/cloud-workout.js";

const workout = { name: "Chest + Back", items: [{ exerciseId: "source:1:1", sets: 3, reps: null, restSeconds: null, done: false }] };
const google = { firebase: { sign_in_provider: "google.com" } };
let env;
const database = uid => env.authenticatedContext(uid, google).firestore();
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: "demo-gym-coach", firestore: { host: "127.0.0.1", port: 9080, rules: await readFile("firestore.rules", "utf8") } }); });
beforeEach(async () => env.clearFirestore());
afterAll(async () => env?.cleanup());

function waitForSnapshot(store, uid, predicate) {
  let unsubscribe;
  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Server snapshot timeout")), 10000);
    unsubscribe = store.listen(uid, result => { if (predicate(result)) { clearTimeout(timer); resolve(result); } }, error => { clearTimeout(timer); reject(error); });
  });
  return { promise, close: () => unsubscribe?.() };
}

describe("real Firebase workout store", () => {
  it("deletes only the selected snapshot, acknowledges the server and preserves other snapshots", async () => {
    const db = database("alice"), store = createFirestoreWorkoutStore(db);
    await store.create("alice", "delete-me", workout);
    await store.create("alice", "keep", { ...workout, name: "Keep" });
    await store.remove("alice", "delete-me");
    await store.remove("alice", "delete-me");
    expect((await getDoc(doc(db, "users/alice/workouts/delete-me"))).exists()).toBe(false);
    expect((await getDocs(collection(db, "users/alice/workouts"))).docs.map(x => x.id)).toEqual(["keep"]);
  });
  it("propagates deletion to an independent client through a confirmed snapshot", async () => {
    const first = createFirestoreWorkoutStore(database("alice"));
    const second = createFirestoreWorkoutStore(database("alice"));
    await first.create("alice", "one", workout);
    const present = waitForSnapshot(second, "alice", value => value.workouts.length === 1);
    try { expect((await present.promise).workouts[0].id).toBe("one"); }
    finally { present.close(); }
    const gone = waitForSnapshot(second, "alice", value => value.workouts.length === 0);
    try { await first.remove("alice", "one"); expect((await gone.promise).workouts).toEqual([]); }
    finally { gone.close(); }
  });
  it("rejects another user's deletion and invalid delete identities", async () => {
    const db = database("alice"), owner = createFirestoreWorkoutStore(db);
    await owner.create("alice", "one", workout);
    await expect(createFirestoreWorkoutStore(database("bob")).remove("alice", "one")).rejects.toBeDefined();
    await expect(owner.remove("alice", "../one")).rejects.toThrow(/identity/);
    await expect(owner.remove("../alice", "one")).rejects.toThrow(/identity/);
    expect((await getDoc(doc(db, "users/alice/workouts/one"))).data().name).toBe(workout.name);
  });
  it("retries an identical save without duplicating or changing its server timestamp", async () => {
    const db = database("alice"), store = createFirestoreWorkoutStore(db);
    expect(await store.create("alice", "one", workout)).toEqual({ id: "one", created: true });
    const first = (await getDoc(doc(db, "users/alice/workouts/one"))).data();
    expect(await store.create("alice", "one", workout)).toEqual({ id: "one", created: false });
    expect((await getDoc(doc(db, "users/alice/workouts/one"))).data()).toEqual(first);
    expect((await getDocs(collection(db, "users/alice/workouts"))).size).toBe(1);
  });
  it("rejects a changed retry and skips an existing import without overwriting it", async () => {
    const db = database("alice"), store = createFirestoreWorkoutStore(db);
    await store.create("alice", "import-one", workout);
    const changed = { ...workout, name: "Changed locally" };
    await expect(store.create("alice", "import-one", changed)).rejects.toThrow(/different/);
    expect(await store.create("alice", "import-one", changed, { skipExisting: true })).toEqual({ id: "import-one", created: false });
    expect((await getDoc(doc(db, "users/alice/workouts/import-one"))).data().name).toBe("Chest + Back");
  });
  it("shows both concurrent additions to an independent client through confirmed snapshots", async () => {
    const first = createFirestoreWorkoutStore(database("alice"));
    const second = createFirestoreWorkoutStore(database("alice"));
    const watch = waitForSnapshot(second, "alice", value => value.workouts.length === 2);
    try {
      await Promise.all([first.create("alice", "one", workout), second.create("alice", "two", { ...workout, name: "Legs" })]);
      expect((await watch.promise).workouts.map(x => x.workout.name).sort()).toEqual(["Chest + Back", "Legs"]);
    } finally { watch.close(); }
  });
  it("does not let a real user B adapter access user A's known path", async () => {
    await createFirestoreWorkoutStore(database("alice")).create("alice", "one", workout);
    await expect(createFirestoreWorkoutStore(database("bob")).create("alice", "two", workout)).rejects.toBeDefined();
    expect((await getDocs(collection(database("bob"), "users/bob/workouts"))).size).toBe(0);
  });
  it("isolates malformed serialized data while retaining valid records", async () => {
    const db = database("alice"), store = createFirestoreWorkoutStore(db);
    await store.create("alice", "valid", workout);
    await setDoc(doc(db, "users/alice/workouts/invalid"), { ...encodeCloudWorkout(workout), workoutJson: "not-json", createdAt: serverTimestamp() });
    const watch = waitForSnapshot(store, "alice", value => value.invalidCount === 1);
    try {
      const snapshot = await watch.promise;
      expect(snapshot.workouts.map(x => x.id)).toEqual(["valid"]);
      expect(snapshot.invalidCount).toBe(1);
    } finally { watch.close(); }
  });
});
