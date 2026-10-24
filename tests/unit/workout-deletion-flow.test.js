// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
import axe from "axe-core";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const item = { exerciseId: "one:1:1", sets: null, reps: null, restSeconds: null, done: false };
const workout = name => ({ name, items: [item] });
const routines = [{ id: "one", status: "published", title: "Source", source: { videoId: "abcdefghijk" }, contentAuthority: { mode: "source_evidenced" }, blocks: [{ order: 1, exercises: [{ order: 1, name: "Chest press", aliases: [], notes: "Press.", prescription: { mode: "source_only", value: null, sets: null, unit: null, perSide: false }, restAfterSeconds: null }] }] }];
const classifications = { classificationVersion: 1, entries: { "one:1:1": { sourceName: "Chest press", group: "chest", equipment: "Machine" } } };
const alice = { uid: "alice", displayName: "Alice" };
async function setup(cloud = false) {
  const legacy = emptyWorkoutState(); legacy.active = workout("Current selection");
  legacy.workouts = [{ id: "one", workout: workout("Chest day") }, { id: "keep", workout: workout("Keep this") }];
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(legacy));
  const adapter = cloud ? fakeWorkoutAdapter() : null;
  const sync = createWorkoutSync({ adapter, storage: localStorage });
  if (adapter) { adapter.emitAuth(alice); await flush(); await adapter.create("alice", "one", workout("Cloud chest")); await adapter.create("alice", "keep", workout("Cloud keep")); }
  const root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, routines, { classifications, storage: localStorage, sync }); workspace.show("workouts");
  return { root, workspace, sync, adapter };
}
const open = root => { root.querySelector('[data-delete-workout="one"]').click(); return root.querySelector('[data-delete-dialog]'); };

describe("saved-workout Delete flow", () => {
  it("keeps disclosure and deletion separately accessible instead of nesting interactive controls", async () => {
    const { root } = await setup();
    const result = await axe.run(root, { runOnly: { type: "rule", values: ["nested-interactive"] } });
    expect(result.violations).toEqual([]);
  });
  it("offers Delete on a collapsed card and names the target; Cancel keeps data and restores focus", async () => {
    const { root } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const card = root.querySelector('[data-saved-workout="one"]'); expect(card.open).toBe(false);
    const dialog = open(root); expect(dialog.open).toBe(true); expect(card.open).toBe(false);
    expect(dialog.textContent).toContain("Chest day"); expect(dialog.textContent).toContain("this browser");
    root.querySelector('[data-cancel-delete]').click();
    expect(dialog.open).toBe(false); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(document.activeElement).toBe(root.querySelector('[data-delete-workout="one"]'));
  });
  it("treats Escape as cancellation", async () => {
    const { root } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const dialog = open(root); dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(dialog.open).toBe(false); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });
  it("deletes only the selected local snapshot, preserves the selection, and stays deleted after reload", async () => {
    const { root } = await setup(); open(root); root.querySelector('[data-confirm-delete]').click(); await flush();
    const stored = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(stored.workouts.map(x => x.id)).toEqual(["keep"]); expect(stored.active.name).toBe("Current selection");
    expect(root.querySelector('[data-saved-workout="one"]')).toBe(null);
    expect(root.querySelector('[data-workspace-message]').textContent).toMatch(/deleted/i);
    expect(document.activeElement).toBe(root.querySelector('[data-browse-exercises]'));
    const next = document.createElement("section"); document.body.append(next);
    mountWorkoutWorkspace(next, routines, { classifications, storage: localStorage }).show("workouts");
    expect([...next.querySelectorAll('[data-saved-name]')].map(n => n.textContent)).toEqual(["Keep this"]);
  });
  it("rereads local storage before deleting so newer records and active selections are preserved", async () => {
    const { root } = await setup(); open(root);
    const latest = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)); latest.activeId = "one";
    latest.active = workout("Newer selection"); latest.workouts.push({ id: "new", workout: workout("Added in another tab") });
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(latest)); root.querySelector('[data-confirm-delete]').click(); await flush();
    const stored = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(stored.workouts.map(x => x.id)).toEqual(["keep", "new"]); expect(stored.activeId).toBe(null); expect(stored.active.name).toBe("Newer selection");
  });
  it("keeps the card and confirmation on storage failure and permits retry", async () => {
    const { root } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); const dialog = open(root);
    const failure = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Full"); });
    root.querySelector('[data-confirm-delete]').click(); await flush();
    expect(dialog.open).toBe(true); expect(root.querySelector('[data-delete-error]').textContent).toMatch(/could not/);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(root.querySelector('[data-saved-workout="one"]')).not.toBe(null);
    failure.mockRestore(); root.querySelector('[data-confirm-delete]').click(); await flush();
    expect(root.querySelector('[data-saved-workout="one"]')).toBe(null);
  });
  it("does not overwrite unreadable local storage during deletion", async () => {
    const { root } = await setup(); const dialog = open(root); localStorage.setItem(WORKOUT_STORAGE_KEY, "unreadable");
    root.querySelector('[data-confirm-delete]').click(); await flush();
    expect(dialog.open).toBe(true); expect(root.querySelector('[data-delete-error]').textContent).toMatch(/could not be loaded/);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe("unreadable");
  });
  it("waits for the cloud acknowledgement, blocks duplicate actions, and keeps local originals", async () => {
    const { root, adapter } = await setup(true), before = localStorage.getItem(WORKOUT_STORAGE_KEY), remove = adapter.remove;
    let finish; adapter.remove = async (...args) => { await new Promise(resolve => { finish = resolve; }); return remove(...args); };
    const dialog = open(root); expect(dialog.textContent).toContain("Cloud chest"); expect(dialog.textContent).toContain("all synced devices");
    root.querySelector('[data-confirm-delete]').click();
    expect(root.querySelector('[data-confirm-delete]').disabled).toBe(true); expect(root.querySelector('[data-cancel-delete]').disabled).toBe(true);
    expect(root.querySelector('[data-sign-out]').disabled).toBe(true); expect(root.querySelector('[data-saved-workout="one"]')).not.toBe(null);
    dialog.dispatchEvent(new Event("cancel", { cancelable: true })); expect(dialog.open).toBe(true);
    finish(); await flush();
    expect(root.querySelector('[data-saved-workout="one"]')).toBe(null); expect(root.querySelector('[data-saved-name]').textContent).toBe("Cloud keep");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });
  it("keeps a failed cloud deletion visible and retryable", async () => {
    const { root, adapter } = await setup(true), remove = adapter.remove; adapter.remove = async () => { throw new Error("Unavailable"); };
    const dialog = open(root); root.querySelector('[data-confirm-delete]').click(); await flush();
    expect(dialog.open).toBe(true); expect(root.querySelector('[data-delete-error]').textContent).toMatch(/could not be deleted/);
    expect(root.querySelector('[data-saved-workout="one"]')).not.toBe(null); expect(root.querySelector('[data-workspace-message]').textContent).not.toMatch(/deleted/i);
    adapter.remove = remove; root.querySelector('[data-confirm-delete]').click(); await flush();
    expect(root.querySelector('[data-saved-workout="one"]')).toBe(null);
  });
  it("invalidates a confirmation when the account changes", async () => {
    const { root, adapter } = await setup(true); const dialog = open(root), stale = root.querySelector('[data-confirm-delete]');
    adapter.emitAuth({ uid: "bob", displayName: "Bob" }); await flush(); stale.click(); await flush();
    expect(dialog.open).toBe(false); expect(root.textContent).not.toContain("Cloud chest");
    expect(adapter.records.get("alice").has("one")).toBe(true); expect(adapter.records.get("bob")?.size ?? 0).toBe(0);
  });
  it("ignores a late delete result after the account changes", async () => {
    const { root, adapter } = await setup(true); let finish; adapter.remove = () => new Promise(resolve => { finish = resolve; });
    open(root); root.querySelector('[data-confirm-delete]').click(); adapter.emitAuth({ uid: "bob" }); await flush(); finish(); await flush();
    expect(root.querySelector('[data-delete-dialog]').open).toBe(false); expect(root.textContent).not.toContain("Cloud chest");
    expect(root.querySelector('[data-workspace-message]').textContent).not.toMatch(/deleted/i);
  });
});
