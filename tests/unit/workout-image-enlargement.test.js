// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { renderRoutineDetail } from "../../src/detail.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

// jsdom supplies DOM behavior; native modal and keyboard behavior are verified
// separately in Ego Browser against the built application.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => { delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; });
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });

const routine = routineFixture({ id: "image-routine", status: "published" });
const exercise = routine.blocks[0].exercises[0];
exercise.demonstrationImage = { src: "/media/exercises/image-routine/1-1.png", alt: "Reviewed squat demonstration" };
const withoutImage = { ...structuredClone(exercise), order: 2, name: "Another exercise" };
delete withoutImage.demonstrationImage;
routine.blocks[0].exercises.push(withoutImage);
const id = "image-routine:1:1";
const workout = { name: "My session", items: [{ exerciseId: id, sets: null, reps: null, restSeconds: null, done: false }] };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

function setup(options = {}) {
  const state = emptyWorkoutState(); state.workouts = [{ id: "saved", workout }];
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(state));
  const root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage, ...options });
  workspace.show("exercises");
  return { root, workspace };
}
const triggerFor = root => root.querySelector(`[data-enlarge-exercise="${id}"]`);
const lightbox = root => root.querySelector(".exercise-lightbox");

describe("exercise image enlargement", () => {
  it("opens the correct approved image without selecting the card or writing storage", () => {
    const { root } = setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const trigger = triggerFor(root); expect(trigger).not.toBeNull(); trigger.click();
    expect(lightbox(root).open).toBe(true);
    expect(lightbox(root).querySelector("h2").textContent).toBe(exercise.name);
    expect(lightbox(root).querySelector("img").getAttribute("src")).toBe(exercise.demonstrationImage.src);
    expect(lightbox(root).querySelector("img").alt).toBe(exercise.demonstrationImage.alt);
    expect(root.querySelector("[data-select-exercise]").checked).toBe(false);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(trigger.getAttribute("aria-controls")).toBe(lightbox(root).id);
  });

  it("keeps image and card clicks selecting while the enlargement button leaves an existing selection intact", () => {
    const { root } = setup(); root.querySelector(".library-card__image").click();
    expect(root.querySelector("[data-select-exercise]").checked).toBe(true);
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY); triggerFor(root).click();
    expect(lightbox(root).open).toBe(true);
    expect(root.querySelector("[data-select-exercise]").checked).toBe(true);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
  });

  for (const method of ["button", "cancel", "Escape", "backdrop"]) {
    it(`closes with ${method}, clears the full image, and restores focus`, () => {
      const { root } = setup(), trigger = triggerFor(root); trigger.click();
      const dialog = lightbox(root);
      expect(document.activeElement).toBe(dialog.querySelector("button"));
      if (method === "button") dialog.querySelector("button").click();
      if (method === "cancel") dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      if (method === "Escape") dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
      if (method === "backdrop") dialog.click();
      expect(dialog.open).toBe(false); expect(dialog.querySelector("img").hasAttribute("src")).toBe(false);
      expect(document.activeElement).toBe(trigger);
    });
  }

  it("enlarges a saved image without changing or deleting the saved workout", () => {
    const { root, workspace } = setup(); workspace.show("workouts");
    const card = root.querySelector("[data-saved-workout]"); card.open = true;
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    root.querySelector(".saved-exercise__image").click();
    expect(lightbox(root).open).toBe(true); expect(card.open).toBe(true);
    expect(lightbox(root).querySelector("h2").textContent).toBe(exercise.name);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    lightbox(root).querySelector("button").click();
    expect(document.activeElement).toBe(triggerFor(root));
  });

  it("has no enlargement control for missing images and removes it when thumbnails fail", () => {
    const { root, workspace } = setup();
    expect(root.querySelector('[data-exercise-card="image-routine:1:2"] [data-enlarge-exercise]')).toBeNull();
    root.querySelector(`[data-exercise-card="${id}"] img`).dispatchEvent(new Event("error"));
    expect(triggerFor(root)).toBeNull(); expect(root.querySelector(".image-placeholder")).not.toBeNull();
    root.querySelector(`[data-exercise-card="${id}"] h2`).click();
    expect(root.querySelector(`[data-select-exercise="${id}"]`).checked).toBe(true);
    workspace.show("workouts"); root.querySelector(".saved-exercise__image").dispatchEvent(new Event("error"));
    expect(triggerFor(root)).toBeNull(); expect(root.querySelector(".image-placeholder")).not.toBeNull();
  });

  it("uses distinct dialog labels when the video-note detail is also mounted", () => {
    const detail = document.createElement("section"); document.body.append(detail); renderRoutineDetail(detail, routine, { onBack() {} });
    const { root } = setup(); triggerFor(root).click();
    const dialogs = [...document.querySelectorAll(".exercise-lightbox")];
    expect(new Set(dialogs.map(d => d.id)).size).toBe(2);
    expect(new Set(dialogs.map(d => d.getAttribute("aria-labelledby"))).size).toBe(2);
    expect(document.getElementById(lightbox(root).getAttribute("aria-labelledby")).textContent).toBe(exercise.name);
  });

  it("closes on workspace navigation and destruction", () => {
    const { root, workspace } = setup(); triggerFor(root).click(); workspace.show("workouts");
    expect(lightbox(root).open).toBe(false); expect(lightbox(root).querySelector("img").hasAttribute("src")).toBe(false);
    root.querySelector(".saved-exercise__image").click(); workspace.destroy(); expect(lightbox(root).open).toBe(false);
  });

  it("keeps the image open during a same-account update and closes it on an account switch", async () => {
    const adapter = fakeWorkoutAdapter(), sync = createWorkoutSync({ adapter, storage: localStorage });
    adapter.emitAuth({ uid: "alice" }); await flush(); await adapter.create("alice", "saved", workout);
    const { root, workspace } = setup({ sync }); workspace.show("workouts");
    root.querySelector("[data-saved-workout]").open = true; root.querySelector(".saved-exercise__image").click();
    await adapter.create("alice", "another", workout); await flush();
    expect(lightbox(root).open).toBe(true);
    adapter.emitAuth({ uid: "bob" }); await flush();
    expect(lightbox(root).open).toBe(false); expect(lightbox(root).querySelector("img").hasAttribute("src")).toBe(false);
    expect(root.querySelector("[data-saved-workout]")).toBeNull(); workspace.destroy(); sync.dispose();
  });

  it("shows cloud changes received while an image was open after it closes", async () => {
    const adapter = fakeWorkoutAdapter(), sync = createWorkoutSync({ adapter, storage: localStorage });
    adapter.emitAuth({ uid: "alice" }); await flush(); await adapter.create("alice", "saved", workout);
    const { root, workspace } = setup({ sync }); workspace.show("workouts");
    root.querySelector("[data-saved-workout]").open = true; root.querySelector(".saved-exercise__image").click();
    await adapter.create("alice", "another", workout); await flush(); lightbox(root).querySelector("button").click();
    expect(root.querySelectorAll("[data-saved-workout]")).toHaveLength(2);
    expect(document.activeElement).toBe(root.querySelector('[data-saved-workout="saved"] [data-enlarge-exercise]'));
    workspace.destroy(); sync.dispose();
  });
});
