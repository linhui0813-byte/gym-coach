import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GoogleAuthProvider, inMemoryPersistence, signInWithCredential } from "firebase/auth";
import { createFirebaseWorkoutAdapter } from "../../src/firebase-workout-adapter.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { memoryWorkoutStorage } from "../helpers/fake-workout-adapter.js";
import { createServer } from "node:http";
import { loadWorkoutSync } from "../../src/workout-cloud-boot.js";

const config = { apiKey: "test-public-api-key", authDomain: "demo-gym-coach.firebaseapp.com", projectId: "demo-gym-coach", appId: "1:123:web:abc123", emulators: { authPort: 9099, firestorePort: 9080 } };
const workout = { name: "Cross-session workout", items: [{ exerciseId: "source:1:1", sets: null, reps: null, restSeconds: null, done: false }] };
const clients = [];
function client() { const c = createFirebaseWorkoutAdapter(config, { hostname: "localhost", appName: "test-" + crypto.randomUUID(), persistence: inMemoryPersistence }); clients.push(c); return c; }
async function login(c, subject) { return signInWithCredential(c.auth, GoogleAuthProvider.credential(JSON.stringify({ sub: subject, email: subject + "@example.test", email_verified: true, name: subject }))); }
beforeEach(async () => {
  await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-gym-coach/accounts", { method: "DELETE" });
  await fetch("http://127.0.0.1:9080/emulator/v1/projects/demo-gym-coach/databases/(default)/documents", { method: "DELETE" });
});
afterAll(async () => { await Promise.all(clients.map(c => c.dispose?.())); });

describe("real Google-provider authentication and private sync", () => {
  it("boots validated public configuration over real HTTP and initializes the actual SDK", async () => {
    const server = createServer((request, response) => { response.setHeader("content-type", "application/json"); response.end(JSON.stringify(config)); });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    let sync;
    try {
      sync = await loadWorkoutSync({ storage: memoryWorkoutStorage(), configUrl: `http://127.0.0.1:${server.address().port}/firebase-config.json`, adapterOptions: { hostname: "localhost", appName: "boot-" + crypto.randomUUID(), persistence: inMemoryPersistence } });
      expect(sync.getSnapshot().configured).toBe(true);
      await new Promise((resolve, reject) => {
        let stop = () => {};
        const timer = setTimeout(() => reject(new Error("Auth bootstrap timeout")), 10000);
        stop = sync.subscribe(state => { if (state.phase === "signed-out") { clearTimeout(timer); stop(); resolve(); } });
      });
      expect(sync.getSnapshot()).toMatchObject({ phase: "signed-out", user: null });
    } finally { await sync?.dispose(); await new Promise(resolve => server.close(resolve)); }
  });
  it("runs the sync controller through real authenticated save, receive, import and sign-out", async () => {
    const desktop = client(), phone = client();
    const first = createWorkoutSync({ adapter: desktop, storage: memoryWorkoutStorage(), makeId: () => "controller-save" });
    const second = createWorkoutSync({ adapter: phone, storage: memoryWorkoutStorage() });
    const observe = (sync, predicate) => new Promise((resolve, reject) => {
      let stop = () => {};
      const timer = setTimeout(() => { stop(); reject(new Error("Controller state timeout")); }, 10000);
      stop = sync.subscribe(state => { if (predicate(state)) { clearTimeout(timer); stop(); resolve(state); } });
    });
    try {
      await Promise.all([login(desktop, "controller-alice"), login(phone, "controller-alice")]);
      await Promise.all([observe(first, state => state.phase === "ready"), observe(second, state => state.phase === "ready")]);
      const orderedWorkout = { ...workout, items: [...workout.items, { ...workout.items[0], exerciseId: "source:1:2", sets: 3 }] };
      expect(await first.save(orderedWorkout)).toEqual({ id: "controller-save", created: true });
      const received = await observe(second, state => state.workouts.some(x => x.id === "controller-save"));
      expect(received.workouts.find(x => x.id === "controller-save").workout).toEqual(orderedWorkout);
      await second.reorder("controller-save", ["source:1:1", "source:1:2"], ["source:1:2", "source:1:1"]);
      const reordered = await observe(first, state => state.workouts.find(x => x.id === "controller-save")?.workout.items[0].exerciseId === "source:1:2");
      expect(reordered.workouts.find(x => x.id === "controller-save").workout).toEqual({ ...orderedWorkout, items: [...orderedWorkout.items].reverse() });
      expect(await second.importWorkouts([{ id: "older", workout }])).toEqual({ created: 1, skipped: 0 });
      expect(await second.importWorkouts([{ id: "older", workout: { ...workout, name: "Do not overwrite" } }])).toEqual({ created: 0, skipped: 1 });
      const imported = await observe(first, state => state.workouts.some(x => x.id === "import-older"));
      expect(imported.workouts.find(x => x.id === "import-older").workout.name).toBe("Cross-session workout");
      await first.signOut();
      expect(first.getSnapshot()).toMatchObject({ user: null, workouts: [], phase: "signed-out" });
      expect(second.getSnapshot().user).not.toBe(null);
    } finally { await Promise.all([first.dispose(), second.dispose()]); }
  });
  it("syncs mixed legacy and standalone IDs between same-user clients and isolates a different account", async () => {
    const desktop = client(), phone = client(), other = client();
    const [a, b, c] = await Promise.all([login(desktop, "mixed-alice"), login(phone, "mixed-alice"), login(other, "mixed-bob")]);
    const mixed = { name: "Mixed illustration workout", items: [...workout.items,
      { exerciseId: "spike-00000000-0000-4000-8000-000000000001", sets: 4, reps: 10, restSeconds: 90, done: false }] };
    await desktop.create(a.user.uid, "mixed", mixed);
    const received = await new Promise((resolve, reject) => {
      let stop; const timer = setTimeout(() => reject(new Error("Mixed sync timeout")), 10000);
      stop = phone.listen(b.user.uid, state => { if (state.workouts.length) { clearTimeout(timer); stop(); resolve(state.workouts); } }, reject);
    });
    expect(received.map(x => x.workout)).toEqual([mixed]);
    await expect(other.create(a.user.uid, "forged-mixed", mixed)).rejects.toBeDefined();
    const isolated = await new Promise((resolve, reject) => {
      let stop; stop = other.listen(c.user.uid, state => { queueMicrotask(() => stop()); resolve(state.workouts); }, reject);
    });
    expect(isolated).toEqual([]);
  });
  it("retrieves the same saved workout through independent authenticated clients", async () => {
    const desktop = client(), phone = client();
    const a = await login(desktop, "alice"), b = await login(phone, "alice");
    expect(a.user.uid).toBe(b.user.uid);
    await desktop.create(a.user.uid, "from-desktop", workout);
    const received = await new Promise((resolve, reject) => {
      let stop;
      const timer = setTimeout(() => reject(new Error("Phone did not receive workout")), 10000);
      stop = phone.listen(b.user.uid, state => { if (state.workouts.length) { clearTimeout(timer); stop(); resolve(state.workouts); } }, reject);
    });
    expect(received.map(x => x.workout)).toEqual([workout]);
  });
  it("isolates a second real identity and reports sign-out", async () => {
    const first = client(), second = client();
    const a = await login(first, "alice"), b = await login(second, "bob");
    expect(a.user.uid).not.toBe(b.user.uid);
    await first.create(a.user.uid, "private", workout);
    await expect(second.create(a.user.uid, "forged", workout)).rejects.toBeDefined();
    const signedOut = new Promise(resolve => { const stop = first.subscribeAuth(user => { if (!user) { stop(); resolve(true); } }); });
    await first.signOut();
    expect(await signedOut).toBe(true);
    expect(first.auth.currentUser).toBe(null);
  });
  it("refuses emulator configuration on a public host before initializing a client", () => {
    expect(() => createFirebaseWorkoutAdapter(config, { hostname: "hui-gym-coach-routine.pages.dev" })).toThrow(/local preview/);
  });
});
