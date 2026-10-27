// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

// Native modal focus, Escape and responsive layout are verified in Ego Browser.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });

const routine = routineFixture({ id: "preview", status: "published", title: "Source workout" });
const original = routine.blocks[0].exercises[0];
routine.blocks[0].exercises = ["Chest press", "Cable row", '<img src=x onerror="alert(1)">'].map((name, index) => ({
  ...structuredClone(original), order: index + 1, name,
  ...(index === 1 ? {} : { demonstrationImage: { src: `/media/exercises/preview/1-${index + 1}.png`, alt: name + " demonstration" } })
}));
const ids = ["preview:1:1", "preview:1:2", "preview:1:3"];
const item = exerciseId => ({ exerciseId, sets: 3, reps: 12, restSeconds: 60, done: true });
const existing = { id: "saved", workout: { name: "Already saved", items: [item(ids[1])] } };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
let root, workspace;
function mount(options = {}, selection = []) {
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...emptyWorkoutState(),
    active: { name: "Today's workout", items: selection.map(item) }, workouts: [existing] }));
  root = document.createElement("section"); document.body.append(root);
  workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage, ...options });
  workspace.show("exercises");
}
const get = selector => root.querySelector(selector);
const click = selector => get(selector).click();
const preview = () => get("[data-selection-preview]");
const previewIds = () => [...preview().querySelectorAll("[data-preview-exercise]")].map(row => row.dataset.previewExercise);
const stored = () => JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
function openPreview() { click("[data-open-preview]"); }
function remove(id) { click(`[data-deselect-exercise="${id}"]`); }

describe("selected exercise preview", () => {
  it("disables Preview when empty and shows a selected exercise with its image and source", () => {
    mount();
    expect(get("[data-open-preview]")?.disabled).toBe(true);
    click(`[data-select-exercise="${ids[0]}"]`); openPreview();
    expect(preview().open).toBe(true);
    expect(preview().getAttribute("aria-labelledby")).toBe(preview().querySelector("h2").id);
    expect(previewIds()).toEqual([ids[0]]);
    expect(preview().querySelector("h3").textContent).toBe("Chest press");
    expect(preview().querySelector("img").getAttribute("src")).toBe("/media/exercises/preview/1-1.png");
    expect(preview().textContent).toContain("Source workout");
    expect(preview().querySelector("[data-deselect-exercise]").getAttribute("aria-label")).toBe("Deselect Chest press");
  });

  it("previews the entire selection in order across filters without changing stored bytes", () => {
    mount({}, [ids[2], ids[0], ids[1]]);
    const input = get("[data-exercise-search]"); input.value = "Chest press";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    expect(root.querySelectorAll("[data-exercise-card]")).toHaveLength(1);
    openPreview();
    expect(previewIds()).toEqual([ids[2], ids[0], ids[1]]);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(preview().querySelector("[onerror]")).toBeNull();
    expect(preview().textContent).toContain('<img src=x onerror="alert(1)">');
    click("[data-close-preview]");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });

  it.each([[1, 0, 2], [2, 1, 0], [0, 2, 1]])("removes only each targeted item and preserves remaining values and saved workouts: %j", (...order) => {
    let remaining = [ids[2], ids[0], ids[1]].map(item);
    mount({}, remaining.map(entry => entry.exerciseId)); openPreview();
    for (const index of order) {
      remove(ids[index]); remaining = remaining.filter(entry => entry.exerciseId !== ids[index]);
      expect(stored().active.items).toEqual(remaining);
      expect(stored().workouts).toEqual([existing]);
      expect(previewIds()).toEqual(remaining.map(entry => entry.exerciseId));
      expect(get("[data-selection-count]").textContent).toBe(`${remaining.length} ${remaining.length === 1 ? "exercise" : "exercises"} selected`);
      expect([...root.querySelectorAll("[data-select-exercise]:checked")].map(node => node.dataset.selectExercise).sort())
        .toEqual(remaining.map(entry => entry.exerciseId).sort());
    }
    expect(preview().open).toBe(true);
    expect(preview().textContent).toContain("No exercises selected");
    expect(get("[data-preview-save]").disabled).toBe(true);
    expect(get("[data-open-preview]").disabled).toBe(true);
    expect(get("[data-open-save]").disabled).toBe(true);
    expect(document.activeElement).toBe(get("[data-close-preview]"));
  });

  it("deselects an exercise hidden by search and keeps the visible selection intact", () => {
    mount({}, [ids[0], ids[1]]);
    const input = get("[data-exercise-search]"); input.value = "Chest press";
    input.dispatchEvent(new Event("input", { bubbles: true })); openPreview(); remove(ids[1]);
    expect(previewIds()).toEqual([ids[0]]);
    expect(stored().active.items).toEqual([item(ids[0])]);
    expect(get("[data-select-exercise]").checked).toBe(true);
  });

  it.each(["button", "cancel"])("closes with %s, returns focus and keeps the draft unchanged", method => {
    mount({}, [ids[0]]); openPreview();
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    if (method === "button") click("[data-close-preview]");
    else preview().dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(preview().open).toBe(false);
    expect(document.activeElement).toBe(get("[data-open-preview]"));
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });

  it("keeps focus on the next deselection action after removing a middle row", () => {
    mount({}, ids); openPreview(); remove(ids[1]);
    expect(document.activeElement).toBe(get(`[data-deselect-exercise="${ids[2]}"]`));
  });

  it("opens the existing naming flow and saves only the remaining exercises", () => {
    mount({}, ids); openPreview(); remove(ids[1]); click("[data-preview-save]");
    expect(preview().open).toBe(false);
    expect(get(".workout-name-dialog").open).toBe(true);
    expect(document.activeElement).toBe(get("[data-workout-name]"));
    get("[data-workout-name]").value = "Chosen exercises";
    get("[data-name-workout]").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    expect(stored().workouts[0].workout).toEqual({ name: "Chosen exercises", items: [item(ids[0]), item(ids[2])] });
    expect(stored().workouts[1]).toEqual(existing);
  });

  it.each(["navigation", "destroy"])("closes stale previews on %s", action => {
    mount({}, [ids[0]]); openPreview(); const opened = preview();
    if (action === "navigation") workspace.show("workouts");
    else workspace.destroy();
    expect(opened.open).toBe(false);
  });

  it("uses placeholders for missing and failed images", () => {
    mount({}, ids); openPreview();
    expect(preview().querySelectorAll(".image-placeholder")).toHaveLength(1);
    preview().querySelector("img").dispatchEvent(new Event("error"));
    expect(preview().querySelectorAll(".image-placeholder")).toHaveLength(2);
    expect(previewIds()).toEqual(ids);
  });

  it("keeps deselection usable in memory and reports a failed browser write", () => {
    mount({ storage: { getItem: key => localStorage.getItem(key), setItem() { throw new Error("full"); } } }, ids);
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    openPreview(); remove(ids[1]);
    expect(previewIds()).toEqual([ids[0], ids[2]]);
    expect(root.querySelector(".storage-notice").textContent).toMatch(/could not be saved/i);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });

  it("updates an open account draft preview and closes it when the account changes", async () => {
    const adapter = fakeWorkoutAdapter();
    const sync = createWorkoutSync({ adapter, storage: localStorage });
    adapter.emitAuth({ uid: "alice" }); await flush();
    sync.setDraft({ name: "Account draft", items: ids.map(item) });
    mount({ sync }); sync.setDraft({ name: "Account draft", items: ids.map(item) }); openPreview();
    sync.setDraft({ name: "Account draft", items: [item(ids[1])] });
    adapter.publish("alice"); // setDraft persists locally; an adapter event delivers the next snapshot.
    expect(previewIds()).toEqual([ids[1]]);
    remove(ids[1]); expect(sync.getSnapshot().draft.items).toEqual([]);
    sync.setDraft({ name: "Account draft", items: ids.map(item) });
    adapter.emitAuth({ uid: "bob" }); await flush();
    expect(preview().open).toBe(false);
    expect(root.querySelectorAll("[data-select-exercise]:checked")).toHaveLength(0);
    workspace.destroy(); sync.dispose();
  });

  it("prevents deselection while an account save is running", async () => {
    const adapter = fakeWorkoutAdapter();
    let finishSave;
    adapter.create = () => new Promise(resolve => { finishSave = resolve; });
    const sync = createWorkoutSync({ adapter, storage: localStorage, makeId: () => "pending-save" });
    adapter.emitAuth({ uid: "alice" }); await flush();
    sync.setDraft({ name: "Account draft", items: ids.map(item) });
    mount({ sync }); sync.setDraft({ name: "Account draft", items: ids.map(item) }); openPreview();
    const saving = sync.save(sync.getSnapshot().draft);
    try {
      expect(get("[data-open-preview]").disabled).toBe(true);
      expect(get("[data-preview-save]").disabled).toBe(true);
      expect(get("[data-deselect-exercise]").disabled).toBe(true);
      remove(ids[0]);
      expect(sync.getSnapshot().draft.items).toEqual(ids.map(item));
    } finally {
      finishSave({ id: "pending-save", created: true }); await saving;
      workspace.destroy(); sync.dispose();
    }
  });

  it("keeps a retired exercise in an account draft readable and lets the user deselect it", async () => {
    const adapter = fakeWorkoutAdapter();
    const sync = createWorkoutSync({ adapter, storage: localStorage });
    const retired = "retired-source:1:1";
    adapter.emitAuth({ uid: "alice" }); await flush();
    sync.setDraft({ name: "Older draft", items: [item(ids[0]), item(retired)] });
    mount({ sync });
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    try {
      openPreview();
      expect(previewIds()).toEqual([ids[0], retired]);
      const unavailable = get(`[data-preview-exercise="${retired}"]`);
      expect(unavailable.textContent).toContain("Exercise unavailable");
      expect(unavailable.querySelector("[data-enlarge-exercise]")).toBeNull();
      remove(retired);
      expect(previewIds()).toEqual([ids[0]]);
      expect(sync.getSnapshot().draft.items).toEqual([item(ids[0])]);
      expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    } finally { workspace.destroy(); sync.dispose(); }
  });
});
