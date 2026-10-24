import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, getDocs, collection, serverTimestamp, deleteDoc } from "firebase/firestore";
import { encodeCloudWorkout } from "../../src/cloud-workout.js";

const workout = { name: "Chest + Back", items: [{ exerciseId: "source:1:1", sets: null, reps: null, restSeconds: null, done: false }] };
const google = { firebase: { sign_in_provider: "google.com" } };
let env;
const database = uid => env.authenticatedContext(uid, google).firestore();
const record = () => ({ ...encodeCloudWorkout(workout), createdAt: serverTimestamp() });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-gym-coach", firestore: { host: "127.0.0.1", port: 9080, rules: await readFile("firestore.rules", "utf8") } });
});
beforeEach(async () => env.clearFirestore());
afterAll(async () => env?.cleanup());

describe("real Firestore private-workout rules", () => {
  it("lets a Google user create, read and list their own immutable snapshots", async () => {
    const db = database("alice");
    await assertSucceeds(setDoc(doc(db, "users/alice/workouts/first"), record()));
    expect((await getDoc(doc(db, "users/alice/workouts/first"))).data().name).toBe("Chest + Back");
    expect((await getDocs(collection(db, "users/alice/workouts"))).size).toBe(1);
  });
  it("rejects user B reading or writing A's known IDs, including forged ownership", async () => {
    await setDoc(doc(database("alice"), "users/alice/workouts/first"), record());
    const bob = database("bob");
    await assertFails(getDoc(doc(bob, "users/alice/workouts/first")));
    await assertFails(getDocs(collection(bob, "users/alice/workouts")));
    await assertFails(setDoc(doc(bob, "users/alice/workouts/forged"), { ...record(), ownerUid: "alice" }));
    expect((await getDocs(collection(bob, "users/bob/workouts"))).size).toBe(0);
  });
  it("rejects guests and non-Google authentication", async () => {
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "users/alice/workouts/first"), record()));
    const anonymous = env.authenticatedContext("alice", { firebase: { sign_in_provider: "anonymous" } }).firestore();
    await assertFails(setDoc(doc(anonymous, "users/alice/workouts/first"), record()));
  });
  it("rejects replacing or deleting an existing snapshot", async () => {
    const ref = doc(database("alice"), "users/alice/workouts/first");
    await setDoc(ref, record());
    await assertFails(setDoc(ref, { ...record(), name: "Replace" }));
    await assertFails(deleteDoc(ref));
    expect((await getDoc(ref)).data().name).toBe("Chest + Back");
  });
  it("rejects malformed, oversized or forged envelope fields", async () => {
    const db = database("alice");
    const invalid = [{ ...record(), schemaVersion: 2 }, { ...record(), name: "" }, { ...record(), name: "x".repeat(81) }, { ...record(), workoutJson: "x".repeat(64001) }, { ...record(), workoutJson: [] }, { ...record(), createdAt: "yesterday" }, { ...record(), ownerUid: "alice" }];
    for (let index = 0; index < invalid.length; index++) await assertFails(setDoc(doc(db, `users/alice/workouts/invalid-${index}`), invalid[index]));
    expect((await getDocs(collection(db, "users/alice/workouts"))).size).toBe(0);
  });
  it("preserves concurrent additions from independent clients with the same user", async () => {
    const first = database("alice"), second = database("alice");
    await Promise.all([setDoc(doc(first, "users/alice/workouts/one"), record()), setDoc(doc(second, "users/alice/workouts/two"), record())]);
    expect((await getDocs(collection(first, "users/alice/workouts"))).docs.map(x => x.id).sort()).toEqual(["one", "two"]);
    expect((await getDocs(collection(second, "users/alice/workouts"))).size).toBe(2);
  });
});
