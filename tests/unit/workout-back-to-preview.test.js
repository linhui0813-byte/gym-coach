// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
let workspace, root;
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });
afterEach(() => { workspace?.destroy(); vi.restoreAllMocks(); });
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
const ids = ["one:1:1", "one:1:2", "one:1:3"];
const item = exerciseId => ({ exerciseId, sets: 4, reps: 8, restSeconds: 90, done: true });
const saved = { id: "saved", workout: { name: "1106", items: [item(ids[1]), item(ids[0])] } };
const routines = [{ id: "one", status: "published", title: "Source", source: { videoId: "abcdefghijk" }, contentAuthority: { mode: "source_evidenced" }, blocks: [{ order: 1, exercises: ids.map((id, index) => ({ order: index + 1, name: ["Chest press", "Cable row", "Squat"][index], aliases: [], notes: "Source cue", prescription: { mode: "source_only", value: null, sets: null, unit: null, perSide: false }, restAfterSeconds: null })) }] }];
const alice = { uid: "alice", displayName: "Alice" };
const stored = () => JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
const get = selector => root.querySelector(selector);
const previewIds = () => [...get("[data-selection-preview]").querySelectorAll("[data-preview-exercise]")].map(row => row.dataset.previewExercise);
function mount(options = {}) {
  root = document.createElement("section"); document.body.append(root);
  workspace = mountWorkoutWorkspace(root, routines, { storage: localStorage, ...options });
  workspace.show("workouts");
}
function seed(record = saved) {
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...emptyWorkoutState(), active: { name: "Old preview", items: [item(ids[2])] }, workouts: [record] }));
}
function reopen() {
  const button = get('[data-back-to-preview="saved"]');
  expect(button?.textContent).toBe("Back to preview");
  button.click();
}

describe("Back to preview", () => {
  it("replaces the selection, navigates before opening the modal, and edits an independent copy", () => {
    seed();
    let destination;
    mount({ browseView: "exercise-library", onNavigate(view) { destination = view; workspace.show("selection"); } });
    reopen();
    expect(destination).toBe("exercise-library");
    expect(get('[data-selection-preview]').open).toBe(true);
    expect(previewIds()).toEqual([ids[1], ids[0]]);
    expect(stored().active).toEqual(saved.workout);
    expect(stored().activeId).toBe(null);
    const grip = get(`[data-preview-exercise="${ids[1]}"] [data-reorder-handle]`);
    grip.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    expect(previewIds()).toEqual([ids[0], ids[1]]);
    get(`[data-deselect-exercise="${ids[1]}"]`).click();
    workspace.selection.toggle(ids[2]);
    expect(previewIds()).toEqual([ids[0], ids[2]]);
    expect(stored().workouts).toEqual([saved]);
    get('[data-preview-save]').click();
    expect(get('[data-workout-name]').value).toBe("1106");
    get('[data-name-workout]').dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(stored().workouts).toHaveLength(2);
    expect(stored().workouts[0].workout.items.map(x => x.exerciseId)).toEqual([ids[0], ids[2]]);
    expect(stored().workouts[1]).toEqual(saved);
  });

  it("replaces rather than appends on repeated reopening and persists across remounts", () => {
    seed(); mount(); reopen();
    get('[data-close-preview]').click(); workspace.show("workouts"); reopen();
    expect(previewIds()).toEqual([ids[1], ids[0]]);
    workspace.destroy(); root.remove(); mount(); workspace.show("exercises");
    get('[data-open-preview]').click();
    expect(previewIds()).toEqual([ids[1], ids[0]]);
    expect(stored().active).toEqual(saved.workout);
    expect(stored().workouts).toEqual([saved]);
  });

  it("preserves unavailable and standalone illustration references without inventing replacements", () => {
    const missing = { ...saved, workout: { name: "Unavailable", items: [item("spike-12345678-1234-1234-1234-123456789abc")] } };
    seed(missing); mount(); reopen();
    expect(previewIds()).toEqual(["spike-12345678-1234-1234-1234-123456789abc"]);
    expect(get('[data-selection-preview]').textContent).toContain("Exercise unavailable");
    get('[data-deselect-exercise]').click();
    expect(previewIds()).toEqual([]);
    expect(stored().workouts).toEqual([missing]);
  });

  it("reads the latest saved contents and refuses a workout deleted since rendering", () => {
    seed(); mount();
    const latest = stored(); latest.workouts[0].workout.items.reverse();
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(latest)); reopen();
    expect(previewIds()).toEqual([ids[0], ids[1]]);
    get('[data-close-preview]').click(); workspace.show("workouts");
    const before = stored(); localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...before, workouts: [] }));
    reopen();
    expect(get('[data-selection-preview]').open).toBe(false);
    expect(stored().active).toEqual(before.active);
    expect(get('[data-workspace-message]').textContent).toMatch(/no longer available/i);
  });

  it("keeps the prior draft and reports a failed local write", () => {
    seed(); mount(); const before = stored();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    reopen();
    expect(get('[data-selection-preview]').open).toBe(false);
    expect(stored()).toEqual(before);
    workspace.show("exercises"); get('[data-open-preview]').click();
    expect(previewIds()).toEqual([ids[2]]);
    expect(get('[data-selection-preview]').textContent).toMatch(/could not be saved/i);
  });

  it("replaces only the current Google account draft and protects against stale account controls", async () => {
    seed(); const guestBefore = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const adapter = fakeWorkoutAdapter();
    adapter.records.set("alice", new Map([[saved.id, structuredClone(saved)]]));
    const sync = createWorkoutSync({ adapter, storage: localStorage }); adapter.emitAuth(alice); await flush();
    mount({ sync }); sync.setDraft({ name: "Other cloud preview", items: [item(ids[2])] });
    reopen();
    expect(previewIds()).toEqual([ids[1], ids[0]]);
    expect(sync.getSnapshot().draft).toEqual(saved.workout);
    get('[data-deselect-exercise]').click();
    expect(adapter.records.get("alice").get("saved")).toEqual(saved);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(guestBefore);
    workspace.show("workouts"); const stale = get('[data-back-to-preview]');
    adapter.emitAuth({ uid: "bob", displayName: "Bob" }); await flush(); stale.click();
    expect(sync.getSnapshot().draft.items).toEqual([]);
    expect(get('[data-selection-preview]').open).toBe(false);
    sync.dispose();
  });

  it("disables reopening while a cloud save is pending", async () => {
    seed(); const adapter = fakeWorkoutAdapter();
    adapter.records.set("alice", new Map([[saved.id, structuredClone(saved)]]));
    const sync = createWorkoutSync({ adapter, storage: localStorage }); adapter.emitAuth(alice); await flush(); mount({ sync });
    let release; adapter.create = () => new Promise(resolve => { release = resolve; });
    const saving = sync.save({ name: "Pending", items: [item(ids[2])] });
    expect(get('[data-back-to-preview]')?.disabled).toBe(true);
    get('[data-back-to-preview]').click(); expect(get('[data-selection-preview]').open).toBe(false);
    release({ id: "pending", created: true }); await saving; sync.dispose();
  });
});
