// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
const ids = [1, 2, 3].map(n => `preview-order:1:${n}`);
const items = ids.map((exerciseId, n) => ({ exerciseId, sets: n + 1, reps: 8 + n, restSeconds: n * 30, done: n === 0 }));
const draft = { name: "My selected order", items };
const saved = { id: "existing", workout: { name: "Keep this", items: [items[1]] } };
const routine = routineFixture({ id: "preview-order", status: "published" });
routine.blocks[0].exercises = ["First movement", "Second movement", "Third movement"].map((name, index) => ({
  ...structuredClone(routine.blocks[0].exercises[0]), name, order: index + 1
}));
let root, workspace, sync;
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); sync = null; });
afterEach(() => { workspace?.destroy(); sync?.dispose(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
function mount(options = {}, selected = draft) {
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...emptyWorkoutState(), active: selected, workouts: [saved] }));
  root = document.createElement("section"); document.body.append(root);
  workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage, ...options });
  workspace.show("exercises"); root.querySelector("[data-open-preview]").click();
}
const preview = () => root.querySelector("[data-selection-preview]");
const list = () => preview().querySelector("ol");
const order = () => [...list().children].map(row => row.dataset.previewExercise);
const row = id => list().querySelector(`[data-preview-exercise="${id}"]`);
const handle = (id = ids[0]) => row(id)?.querySelector("[data-reorder-handle]");
const stored = () => JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
const key = (node, key) => node.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
function pointer(node, type, y = 150, pointerType = "mouse", x = 30) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: pointerType }, isPrimary: { value: true } });
  node.dispatchEvent(event);
}
function geometry() {
  vi.spyOn(list(), "getBoundingClientRect").mockImplementation(() => ({ left: 0, right: 300, top: 100, bottom: 400, width: 300, height: 300 }));
  [...list().children].forEach(node => vi.spyOn(node, "getBoundingClientRect").mockImplementation(() => {
    const top = 100 + [...list().children].indexOf(node) * 100 - list().scrollTop;
    return { left: 0, right: 300, top, bottom: top + 100, width: 300, height: 100 };
  }));
}
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
async function account() {
  const adapter = fakeWorkoutAdapter(); sync = createWorkoutSync({ adapter, storage: localStorage, makeId: () => "pending-save" });
  adapter.emitAuth({ uid: "alice" }); await flush(); sync.setDraft(draft);
  mount({ sync }); return adapter;
}

describe("selection preview ordering", () => {
  it("reorders through arrow keys without changing items, names, counts or saved workouts", () => {
    mount(); expect(handle()).not.toBeNull();
    for (const [id, direction, expected] of [
      [ids[0], "ArrowDown", [items[1], items[0], items[2]]],
      [ids[0], "ArrowDown", [items[1], items[2], items[0]]],
      [ids[2], "ArrowUp", [items[2], items[1], items[0]]]
    ]) {
      key(handle(id), direction);
      expect(order()).toEqual(expected.map(item => item.exerciseId));
      expect(stored().active).toEqual({ ...draft, items: expected });
      expect(stored().workouts).toEqual([saved]);
      expect(root.querySelector("[data-selection-count]").textContent).toBe("3 exercises selected");
      expect(document.activeElement).toBe(handle(id));
    }
    root.querySelector("[data-close-preview]").click(); root.querySelector("[data-open-preview]").click();
    expect(order()).toEqual([ids[2], ids[1], ids[0]]);
    workspace.destroy(); workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage });
    workspace.show("exercises"); root.querySelector("[data-open-preview]").click();
    expect(order()).toEqual([ids[2], ids[1], ids[0]]);
  });

  it("offers move buttons, respects boundaries, and updates controls after deselection", () => {
    mount(); expect(handle()).not.toBeNull(); handle().click();
    expect(row(ids[0]).querySelector('[data-reorder-step="-1"]').disabled).toBe(true);
    row(ids[0]).querySelector('[data-reorder-step="1"]').click();
    expect(order()).toEqual([ids[1], ids[0], ids[2]]);
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY); key(handle(ids[1]), "ArrowUp");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    row(ids[1]).querySelector("[data-deselect-exercise]").click();
    row(ids[2]).querySelector("[data-deselect-exercise]").click();
    expect(handle().disabled).toBe(true);
    expect(order()).toEqual([ids[0]]);
    expect(stored().active.items).toEqual([items[0]]);
  });

  it.each(["mouse", "touch"])("commits a %s drag with its floating card inside the native dialog", type => {
    mount(); expect(handle()).not.toBeNull(); geometry();
    pointer(handle(), "pointerdown", 150, type); pointer(window, "pointermove", 375, type);
    const ghost = document.querySelector(".exercise-drag-preview");
    expect(ghost?.closest("dialog")).toBe(preview());
    expect(ghost.hasAttribute("inert")).toBe(true);
    expect(preview().querySelector("[data-preview-save]").disabled).toBe(true);
    expect(row(ids[1]).querySelector("[data-deselect-exercise]").disabled).toBe(true);
    pointer(window, "pointerup", 375, type);
    expect(order()).toEqual([ids[1], ids[2], ids[0]]);
    expect(stored().active.items).toEqual([items[1], items[2], items[0]]);
    expect(stored().workouts).toEqual([saved]);
    expect(document.querySelector(".exercise-drag-preview")).toBeNull();
    expect(preview().querySelector("[data-preview-save]").disabled).toBe(false);
  });

  it("scrolls the preview while leaving the page still", () => {
    mount(); expect(handle()).not.toBeNull(); geometry(); vi.useFakeTimers();
    vi.stubGlobal("scrollY", 420);
    const outerScroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    pointer(handle(), "pointerdown"); pointer(window, "pointermove", 390);
    vi.advanceTimersByTime(80);
    expect(list().scrollTop).toBeGreaterThan(0);
    expect(window.scrollY).toBe(420); expect(outerScroll).not.toHaveBeenCalled();
    pointer(window, "pointercancel", 390);
  });

  it.each(["Escape", "pointercancel", "outside", "close", "navigation", "destroy"])("cancels on %s and ignores a late drop", method => {
    mount(); expect(handle()).not.toBeNull(); geometry();
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    pointer(handle(), "pointerdown"); pointer(window, "pointermove", 375);
    if (method === "Escape") key(window, "Escape");
    if (method === "pointercancel") pointer(window, "pointercancel", 375);
    if (method === "outside") pointer(window, "pointerup", 375, "mouse", 500);
    if (method === "close") preview().querySelector("[data-close-preview]").click();
    if (method === "navigation") workspace.show("workouts");
    if (method === "destroy") workspace.destroy();
    pointer(window, "pointerup", 375);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(document.querySelector(".exercise-drag-preview")).toBeNull();
    if (["Escape", "pointercancel", "outside"].includes(method)) {
      expect(preview().open).toBe(true); expect(order()).toEqual(ids);
    }
  });

  it("saves the reordered remaining selection through the existing naming flow", () => {
    mount(); expect(handle()).not.toBeNull(); key(handle(), "ArrowDown");
    row(ids[2]).querySelector("[data-deselect-exercise]").click();
    preview().querySelector("[data-preview-save]").click();
    root.querySelector("[data-workout-name]").value = "Reordered session";
    root.querySelector("[data-name-workout]").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(stored().workouts[0].workout).toEqual({ name: "Reordered session", items: [items[1], items[0]] });
    expect(stored().workouts[1]).toEqual(saved);
  });

  it("reports a failed recovery write, keeps the visible draft, and permits retry", () => {
    mount(); expect(handle()).not.toBeNull(); const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const fail = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Full"); });
    key(handle(), "ArrowDown");
    expect(order()).toEqual([ids[1], ids[0], ids[2]]);
    expect(preview().querySelector('[role="alert"]').textContent).toMatch(/could not be saved/i);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    fail.mockRestore(); key(handle(), "ArrowDown");
    expect(stored().active.items).toEqual([items[1], items[2], items[0]]);
    expect(stored().workouts).toEqual([saved]);
  });

  it.each(["account", "draft"])("cancels a drag when the %s changes", async change => {
    const adapter = await account(); expect(handle()).not.toBeNull(); geometry();
    pointer(handle(), "pointerdown"); pointer(window, "pointermove", 375);
    if (change === "account") adapter.emitAuth({ uid: "bob" });
    else { sync.setDraft({ ...draft, items: [items[2], items[0]] }); adapter.publish("alice"); }
    pointer(window, "pointerup", 375); await flush();
    expect(document.querySelector(".exercise-drag-preview")).toBeNull();
    if (change === "account") { expect(preview().open).toBe(false); expect(sync.getSnapshot().draft.items).toEqual([]); }
    else { expect(order()).toEqual([ids[2], ids[0]]); expect(sync.getSnapshot().draft.items).toEqual([items[2], items[0]]); }
  });

  it("updates only the account draft and blocks reordering during a save", async () => {
    const adapter = await account(); expect(handle()).not.toBeNull();
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    key(handle(), "ArrowDown");
    expect(sync.getSnapshot().draft.items).toEqual([items[1], items[0], items[2]]);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    let finish; adapter.create = () => new Promise(resolve => { finish = resolve; });
    const saving = sync.save(sync.getSnapshot().draft);
    try {
      expect(handle().disabled).toBe(true); key(handle(), "ArrowDown");
      expect(sync.getSnapshot().draft.items).toEqual([items[1], items[0], items[2]]);
    } finally { finish({ id: "pending-save", created: true }); await saving; }
  });
});
