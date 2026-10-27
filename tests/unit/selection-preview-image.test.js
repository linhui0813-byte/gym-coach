// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

// Real nested modal behavior and icon placement are checked in Ego Browser.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
const routine = routineFixture({ id: "preview-image", status: "published" });
routine.blocks[0].exercises = ["First exercise", "Second exercise", "No image"].map((name, index) => ({
  ...structuredClone(routine.blocks[0].exercises[0]), name, order: index + 1,
  ...(index === 2 ? {} : { demonstrationImage: { src: `/media/exercises/preview-image/1-${index + 1}.png`, alt: name + " demonstration" } })
}));
const ids = ["preview-image:1:2", "preview-image:1:1", "preview-image:1:3"];
const draft = { name: "Selected order", items: ids.map((exerciseId, index) => ({ exerciseId, sets: index + 1, reps: 10, restSeconds: 30, done: false })) };
let root, workspace, sync;
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); sync = null; });
afterEach(() => { workspace?.destroy(); sync?.dispose(); vi.unstubAllGlobals(); });
function mount(options = {}) {
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...emptyWorkoutState(), active: draft, workouts: [{ id: "keep", workout: draft }] }));
  root = document.createElement("section"); document.body.append(root);
  workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage, ...options });
  workspace.show("exercises"); root.querySelector("[data-open-preview]").click();
}
const preview = () => root.querySelector("[data-selection-preview]");
const viewer = () => root.querySelector(".exercise-lightbox");
const trigger = (id = ids[0]) => preview().querySelector(`[data-enlarge-exercise="${id}"]`);
const order = () => [...preview().querySelectorAll("[data-preview-exercise]")].map(row => row.dataset.previewExercise);
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe("selection preview image enlargement", () => {
  it.each([".exercise-lightbox__image", ".exercise-lightbox__surface"])("returns from the phone image viewer by tapping %s without changing the selection", selector => {
    let phone = false;
    vi.stubGlobal("matchMedia", () => ({ matches: phone }));
    mount(); const before = localStorage.getItem(WORKOUT_STORAGE_KEY); trigger().click();
    viewer().querySelector(selector).click();
    expect(viewer().open).toBe(true);
    phone = true;
    viewer().querySelector(selector).click();
    expect(viewer().open).toBe(false); expect(preview().open).toBe(true);
    expect(viewer().querySelector("img").hasAttribute("src")).toBe(false);
    expect(document.activeElement).toBe(trigger());
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(order()).toEqual(ids);
  });

  it("shows magnifying-glass buttons on available images and opens the exact selected image without writes", () => {
    mount(); const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    expect(preview().querySelectorAll("[data-enlarge-exercise]")).toHaveLength(2);
    expect(trigger().querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(trigger().getAttribute("aria-label")).toBe("Enlarge image for Second exercise");
    expect(trigger().getAttribute("aria-controls")).toBe(viewer().id);
    expect(trigger().getAttribute("aria-haspopup")).toBe("dialog");
    trigger().click();
    expect(preview().open).toBe(true); expect(viewer().open).toBe(true);
    expect(viewer().querySelector("h2").textContent).toBe("Second exercise");
    expect(viewer().querySelector("img").getAttribute("src")).toBe("/media/exercises/preview-image/1-2.png");
    expect(viewer().querySelector("img").alt).toBe("Second exercise demonstration");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(order()).toEqual(ids);
  });

  it.each(["button", "cancel", "Escape", "backdrop"])("closes only the image with %s and returns focus to its preview button", method => {
    mount(); const before = localStorage.getItem(WORKOUT_STORAGE_KEY); expect(trigger()).not.toBeNull(); trigger().click();
    if (method === "button") viewer().querySelector("button").click();
    if (method === "cancel") viewer().dispatchEvent(new Event("cancel", { cancelable: true }));
    if (method === "Escape") viewer().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    if (method === "backdrop") viewer().click();
    expect(viewer().open).toBe(false); expect(preview().open).toBe(true);
    expect(viewer().querySelector("img").hasAttribute("src")).toBe(false);
    expect(document.activeElement).toBe(trigger());
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(order()).toEqual(ids);
  });

  it("keeps the correct image identity after reordering and allows deselection afterwards", () => {
    mount(); expect(trigger()).not.toBeNull();
    preview().querySelector("[data-reorder-handle]").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    trigger().click(); expect(viewer().querySelector("h2").textContent).toBe("Second exercise");
    viewer().querySelector("button").click();
    expect(order()).toEqual([ids[1], ids[0], ids[2]]);
    preview().querySelector(`[data-deselect-exercise="${ids[0]}"]`).click();
    expect(order()).toEqual([ids[1], ids[2]]);
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)).active.items.map(item => item.exerciseId)).toEqual([ids[1], ids[2]]);
  });

  it("omits controls for missing images and removes them when a thumbnail fails", () => {
    mount(); expect(trigger()).not.toBeNull(); expect(trigger(ids[2])).toBeNull();
    preview().querySelector(`[data-preview-exercise="${ids[0]}"] img`).dispatchEvent(new Event("error"));
    expect(trigger()).toBeNull(); expect(preview().querySelectorAll(".image-placeholder")).toHaveLength(2);
    expect(order()).toEqual(ids);
  });

  it.each(["navigation", "destroy"])("closes both dialogs on %s", action => {
    mount(); expect(trigger()).not.toBeNull(); trigger().click();
    if (action === "navigation") workspace.show("workouts"); else workspace.destroy();
    expect(preview().open).toBe(false); expect(viewer().open).toBe(false);
    expect(viewer().querySelector("img").hasAttribute("src")).toBe(false);
  });

  it.each([false, true])("restores focus after an account draft replaces the thumbnail, removed=%s", async removed => {
    const adapter = fakeWorkoutAdapter(); sync = createWorkoutSync({ adapter, storage: localStorage });
    adapter.emitAuth({ uid: "alice" }); await flush(); sync.setDraft(draft); mount({ sync });
    expect(trigger()).not.toBeNull(); trigger().click();
    sync.setDraft({ ...draft, items: removed ? [draft.items[1]] : [...draft.items].reverse() }); adapter.publish("alice");
    expect(viewer().open).toBe(true); expect(viewer().querySelector("h2").textContent).toBe("Second exercise");
    viewer().querySelector("button").click();
    expect(document.activeElement).toBe(removed ? preview().querySelector("[data-close-preview]") : trigger());
    expect(preview().open).toBe(true);
  });

  it("closes stale images when the Google account changes", async () => {
    const adapter = fakeWorkoutAdapter(); sync = createWorkoutSync({ adapter, storage: localStorage });
    adapter.emitAuth({ uid: "alice" }); await flush(); sync.setDraft(draft); mount({ sync });
    expect(trigger()).not.toBeNull(); trigger().click(); adapter.emitAuth({ uid: "bob" }); await flush();
    expect(viewer().open).toBe(false); expect(preview().open).toBe(false);
    expect(viewer().querySelector("img").hasAttribute("src")).toBe(false);
  });
});
