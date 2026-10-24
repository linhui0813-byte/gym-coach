// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const item = { exerciseId: "one:1:1", sets: null, reps: null, restSeconds: null, done: false };
const routines = [{ id: "one", status: "published", title: "Source", source: { videoId: "abcdefghijk" }, contentAuthority: { mode: "source_evidenced" }, blocks: [{ order: 1, exercises: [{ order: 1, name: "Chest press", aliases: [], notes: "Press.", prescription: { mode: "source_only", value: null, sets: null, unit: null, perSide: false }, restAfterSeconds: null }] }] }];
const classifications = { classificationVersion: 1, entries: { "one:1:1": { sourceName: "Chest press", group: "chest", equipment: "Machine" } } };
const alice = { uid: "alice", displayName: "Alice", email: "alice@example.test" };
function setup() {
  const adapter = fakeWorkoutAdapter();
  const sync = createWorkoutSync({ adapter, storage: localStorage, makeId: () => "saved-cloud" });
  adapter.emitAuth(null);
  const root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, routines, { classifications, storage: localStorage, sync });
  workspace.show("exercises");
  return { root, workspace, sync, adapter };
}
function nameWorkout(root, name) {
  root.querySelector('[data-select-exercise]').click();
  root.querySelector('[data-open-save]').click();
  root.querySelector('[data-workout-name]').value = name;
}
function submit(root) { root.querySelector('[data-name-workout]').dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }

describe("Google account workspace flow", () => {
  it("attaches cloud controls after catalog rendering without losing an existing selection", async () => {
    const root = document.createElement("section"); document.body.append(root);
    const workspace = mountWorkoutWorkspace(root, routines, { classifications, storage: localStorage });
    workspace.show("exercises"); root.querySelector('[data-select-exercise]').click();
    const adapter = fakeWorkoutAdapter(); const sync = createWorkoutSync({ adapter, storage: localStorage }); adapter.emitAuth(null);
    workspace.connectSync(sync);
    expect(root.querySelector('[data-selection-count]').textContent).toBe("1 exercise selected");
    expect(root.querySelector('[data-sign-in]').textContent).toContain("Google");
  });
  it("shows an explicit Google sign-in entry and singular selection wording", () => {
    const { root } = setup();
    expect(root.querySelector('[data-sign-in]')?.textContent).toContain("Google");
    nameWorkout(root, "Chest day");
    expect(root.querySelector('#name-workout-description').textContent).toContain("1 selected exercise.");
    expect(root.querySelector('[data-confirm-save]').textContent).toContain("Sign in");
  });
  it("signs in and saves the named selection online without making a guest saved record", async () => {
    const { root, adapter } = setup();
    nameWorkout(root, "Chest day"); submit(root); await flush();
    expect(root.querySelector('h1').textContent).toBe("My Workouts");
    expect(root.querySelector('[data-saved-name]').textContent).toBe("Chest day");
    expect(adapter.records.get("alice").get("saved-cloud").workout.items).toEqual([item]);
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)).workouts).toEqual([]);
  });
  it("retains the exact name and selection when Google sign-in is canceled", async () => {
    const { root, adapter } = setup(); adapter.signIn = async () => { throw { code: "auth/popup-closed-by-user" }; };
    nameWorkout(root, "Keep this name"); submit(root); await flush();
    expect(root.querySelector('dialog.workout-name-dialog').open).toBe(true);
    expect(root.querySelector('[data-workout-name]').value).toBe("Keep this name");
    expect(root.querySelector('[data-selection-count]').textContent).toBe("1 exercise selected");
    expect(root.querySelector('[data-save-error]').textContent).toMatch(/canceled/i);
  });
  it("keeps guest local saving explicitly available", async () => {
    const { root, adapter } = setup(); nameWorkout(root, "Local only");
    root.querySelector('[data-save-local]').click(); await flush();
    expect(root.querySelector('[data-saved-name]').textContent).toBe("Local only");
    expect(adapter.records.size).toBe(0);
    expect(root.textContent).toContain("this browser");
  });
  it("previews the destination account and imports only after confirmation", async () => {
    const legacy = emptyWorkoutState(); legacy.workouts = [{ id: "old", workout: { name: "1024", items: [item] } }];
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(legacy)); const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const { root, adapter, workspace } = setup(); adapter.emitAuth(alice); await flush(); workspace.show("workouts");
    expect(adapter.records.size).toBe(0);
    expect(root.querySelector('.local-import-notice').textContent).toContain("1 workout is saved only in this browser.");
    root.querySelector('[data-open-import]').click();
    const dialog = root.querySelector('[data-import-dialog]');
    expect(dialog.open).toBe(true); expect(dialog.textContent).toContain("alice@example.test"); expect(dialog.textContent).toContain("1024");
    root.querySelector('[data-confirm-import]').click(); await flush();
    expect(adapter.records.get("alice").get("import-old").workout.name).toBe("1024");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(root.querySelector('[data-saved-name]').textContent).toBe("1024");
  });
  it("never displays A's records or import preview after switching to B", async () => {
    const { root, adapter, sync, workspace } = setup(); adapter.emitAuth(alice); await flush();
    await sync.save({ name: "Alice private workout", items: [item] }); workspace.show("workouts");
    expect(root.textContent).toContain("Alice private workout");
    adapter.emitAuth({ uid: "bob", displayName: "Bob", email: "bob@example.test" }); await flush();
    expect(root.textContent).not.toContain("Alice private workout");
    expect(root.querySelector('[data-account-panel]').textContent).toContain("Bob");
  });
  it("keeps an opened workout expanded when another client adds a workout", async () => {
    const { root, adapter, sync, workspace } = setup(); adapter.emitAuth(alice); await flush();
    await sync.save({ name: "Open workout", items: [item] }); workspace.show("workouts");
    const card = root.querySelector('[data-saved-workout]'); card.open = true;
    adapter.records.get("alice").set("other-client", { id: "other-client", workout: { name: "Added on phone", items: [item] }, createdAt: 2 });
    adapter.publish("alice");
    expect(root.querySelector('[data-saved-workout="saved-cloud"]').open).toBe(true);
    expect(root.textContent).toContain("Added on phone");
    root.querySelector('[data-saved-workout="saved-cloud"]').open = false;
    adapter.publish("alice");
    expect(root.querySelector('[data-saved-workout="saved-cloud"]').open).toBe(false);
  });
  it("invalidates an import preview when the destination account changes", async () => {
    const legacy = emptyWorkoutState(); legacy.workouts = [{ id: "old", workout: { name: "1024", items: [item] } }];
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(legacy));
    const { root, adapter, workspace } = setup(); adapter.emitAuth(alice); await flush(); workspace.show("workouts");
    root.querySelector('[data-open-import]').click(); const oldConfirm = root.querySelector('[data-confirm-import]');
    adapter.emitAuth({ uid: "bob", displayName: "Bob", email: "bob@example.test" }); await flush();
    expect(root.querySelector('[data-import-dialog]').open).toBe(false);
    oldConfirm.click(); await flush();
    expect(adapter.records.size).toBe(0);
    expect(root.querySelector('[data-account-panel]').textContent).toContain("Bob");
  });
  it("keeps the dialog and selection on a failed cloud save instead of announcing success", async () => {
    const { root, adapter } = setup(); adapter.emitAuth(alice); await flush();
    adapter.create = async () => { throw new Error("Connection unavailable"); };
    nameWorkout(root, "Keep after failure"); submit(root); await flush();
    expect(root.querySelector('dialog.workout-name-dialog').open).toBe(true);
    expect(root.querySelector('[data-workout-name]').value).toBe("Keep after failure");
    expect(root.querySelector('[data-selection-count]').textContent).toBe("1 exercise selected");
    expect(root.querySelector('[data-save-error]').textContent).toMatch(/unavailable/);
    expect(root.querySelectorAll('[data-saved-name]')).toHaveLength(0);
  });
});
