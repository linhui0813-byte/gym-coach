// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { WORKOUT_STORAGE_KEY, emptyWorkoutState } from "../../src/workout-plan.js";
import { createWorkoutSync } from '../../src/workout-sync.js';
import { fakeWorkoutAdapter } from '../helpers/fake-workout-adapter.js';

// jsdom lacks the native dialog boundary; real modal/focus/Escape behavior is
// checked separately through Ego Browser against the production build.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value() { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value() { this.open = false; this.dispatchEvent(new Event("close")); } });
});
afterAll(() => {
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
});

const first = "one:1:1", second = "one:1:2";
const blankItem = exerciseId => ({ exerciseId, sets: null, reps: null, restSeconds: null, done: false });
const routines = [{
  id: "one", status: "published", title: "Source session", contentAuthority: { mode: "source_evidenced" },
  source: { videoId: "abcdefghijk" }, blocks: [{ order: 1, exercises: [
    { order: 1, name: "Chest press", aliases: [], notes: "Press the handles.",
      prescription: { mode: "reps", value: 10, unit: "reps", sets: 3, perSide: false }, restAfterSeconds: 60,
      evidence: { startSeconds: 42 } },
    { order: 2, name: "Cable row", aliases: [], notes: null,
      prescription: { mode: "source_only", value: null, unit: null, sets: null, perSide: false }, restAfterSeconds: null,
      evidence: null }
  ] }]
}];
const classifications = { classificationVersion: 1, entries: {
  [first]: { sourceName: "Chest press", group: "chest", equipment: "Machine" },
  [second]: { sourceName: "Cable row", group: "back", equipment: "Cable machine" }
} };
let root;
function mount(options = {}) {
  root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, routines, { classifications, storage: localStorage, ...options });
  workspace.show("exercises"); return workspace;
}
function select(id) { root.querySelector(`[data-select-exercise="${id}"]`).click(); }
function openSave() { root.querySelector('[data-open-save]').click(); }
function submitName(name) {
  root.querySelector('[data-workout-name]').value = name;
  root.querySelector('[data-name-workout]').dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

describe("select cards and save a workout", () => {
  beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });

  it("shows selection through the card state without separate Select text", () => {
    mount();
    const card = root.querySelector(`[data-exercise-card="${first}"]`);
    const checkbox = card.querySelector('[data-select-exercise]');
    expect(card.textContent).not.toContain("Select");
    expect(checkbox.getAttribute("aria-label")).toBe("Select Chest press");
    card.querySelector("h2").click();
    expect(checkbox.checked).toBe(true);
    expect(card.classList.contains("library-card--selected")).toBe(true);
    expect(root.querySelector('[data-selection-count]').textContent).toBe("1 exercise selected");
    expect(card.textContent).not.toContain("Select");
    card.querySelector("h2").click();
    expect(checkbox.checked).toBe(false);
    expect(card.classList.contains("library-card--selected")).toBe(false);
    expect(root.querySelector('[data-selection-count]').textContent).toBe("0 exercises selected");
  });

  it("toggles whole cards and checkboxes while source notes remain independent", () => {
    mount();
    expect(root.querySelector('[data-open-save]').disabled).toBe(true);
    root.querySelector(`[data-exercise-card="${first}"] h2`).click();
    expect(root.querySelector(`[data-select-exercise="${first}"]`).checked).toBe(true);
    expect(root.querySelector(`[data-exercise-card="${first}"]`).classList.contains('library-card--selected')).toBe(true);
    root.querySelector(`[data-exercise-card="${first}"] summary`).click();
    expect(root.querySelector('[data-selection-count]').textContent).toContain("1 exercise selected");
    select(first);
    expect(root.querySelector('[data-open-save]').disabled).toBe(true);
    expect(root.querySelector('.workout-builder, .equipment-row')).toBeNull();
  });

  it("keeps selections across filters, search, and a remount", () => {
    mount(); select(first);
    root.querySelector('[data-group="back"]').click(); select(second);
    expect(root.querySelector('[data-selection-count]').textContent).toContain("2 exercises selected");
    root.querySelector('[data-group="back"]').click();
    const input = root.querySelector('[data-exercise-search]'); input.value = "press";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelectorAll('[data-exercise-card]')).toHaveLength(1);
    expect(root.querySelector('[data-selection-count]').textContent).toContain("2 exercises selected");
    root.remove(); mount();
    expect(root.querySelectorAll('[data-select-exercise]:checked')).toHaveLength(2);
  });

  it("names a selected workout, stores its exact order, and reopens it in My Workouts", () => {
    const before = structuredClone(routines);
    const workspace = mount(); select(second); select(first); openSave();
    expect(root.querySelector('dialog').open).toBe(true);
    submitName("  Chest + Back  ");
    expect(root.querySelector('h1').textContent).toBe("My Workouts");
    expect(root.querySelector('[data-saved-name]').textContent).toBe("Chest + Back");
    const stored = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(stored.workouts[0].workout).toEqual({ name: "Chest + Back", items: [blankItem(second), blankItem(first)] });
    expect(stored.active.items).toEqual([]);
    expect(routines).toEqual(before);
    expect([...root.querySelectorAll('[data-saved-exercise]')].map(n => n.dataset.savedExercise)).toEqual([second, first]);
    workspace.show("exercises");
    expect(root.querySelectorAll('[data-select-exercise]:checked')).toHaveLength(0);
    root.remove(); const reopened = mount(); reopened.show("workouts");
    expect(root.querySelector('[data-saved-name]').textContent).toBe("Chest + Back");
  });

  it("retains selection on cancel and Escape, and rejects an empty name", () => {
    mount(); select(first); openSave();
    root.querySelector('[data-cancel-save]').click();
    expect(root.querySelector('dialog').open).toBe(false);
    openSave(); root.querySelector('dialog').dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(root.querySelector('dialog').open).toBe(false);
    openSave(); submitName(" ");
    expect(root.querySelector('dialog').open).toBe(true);
    expect(root.querySelector('[data-save-error]').textContent).toMatch(/name/i);
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)).workouts).toHaveLength(0);
    expect(root.querySelector('[data-select-exercise]:checked')).not.toBeNull();
    const input = root.querySelector('[data-workout-name]');
    input.value = "Chest A";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelector('[data-save-error]').textContent).toBe("");
  });

  it.each([false, true])('puts new local saves first and keeps the chosen older order, configured guest=%s', configured => {
    const older = ['chosen-second', 'chosen-first'].map((id, index) => ({
      id, workout: { name: id, items: [{ ...blankItem(first), sets: index + 2, done: true }] }
    }));
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify({ ...emptyWorkoutState(), workouts: older }));
    const adapter = configured ? fakeWorkoutAdapter() : null;
    const sync = configured ? createWorkoutSync({ adapter, storage: localStorage }) : null;
    adapter?.emitAuth(null);
    try {
      const workspace = mount(sync ? { sync } : {});
      for (const name of ['New workout', 'Newest workout']) {
        select(second); openSave();
        if (configured) {
          root.querySelector('[data-workout-name]').value = name;
          expect(root.querySelector('[data-save-local]').hidden).toBe(false);
          root.querySelector('[data-save-local]').click();
        } else submitName(name);
        const stored = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
        expect(stored.workouts[0].workout.name).toBe(name);
        expect(stored.workouts.slice(-2)).toEqual(older);
        expect(root.querySelector('[data-saved-name]').textContent).toBe(name);
        workspace.show('exercises');
      }
      root.remove(); mount(sync ? { sync } : {}).show('workouts');
      expect([...root.querySelectorAll('[data-saved-name]')].map(node => node.textContent)).toEqual(['Newest workout', 'New workout', ...older.map(record => record.workout.name)]);
    } finally { sync?.dispose(); }
  });

  it("preserves older saved workouts and treats saved names as text", () => {
    const existing = { ...emptyWorkoutState(), workouts: [{ id: "old-plan", workout: { name: "Old workout", items: [{ ...blankItem("removed:1:1"), sets: 4 }] } }] };
    localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(existing));
    mount(); select(first); openSave(); submitName('<img src=x onerror="alert(1)">');
    const stored = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(stored.workouts[0].workout.name).toBe('<img src=x onerror="alert(1)">');
    expect(stored.workouts[1]).toEqual(existing.workouts[0]);
    expect(stored.workouts).toHaveLength(2);
    expect(root.querySelector('[onerror]')).toBeNull();
    expect(root.textContent).toContain("Exercise unavailable");
    expect(root.textContent).toContain('<img src=x onerror="alert(1)">');
  });

  it("does not claim a successful save when browser storage fails", () => {
    const before = JSON.stringify(emptyWorkoutState()); localStorage.setItem(WORKOUT_STORAGE_KEY, before);
    mount({ storage: { getItem: key => localStorage.getItem(key), setItem() { throw new Error("full"); } } });
    select(first); openSave(); submitName("Chest A");
    expect(root.querySelector('dialog').open).toBe(true);
    expect(root.querySelector('[data-save-error]').textContent).toMatch(/could not be saved/i);
    expect(root.querySelector('[data-selection-count]').textContent).toContain("1 exercise selected");
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(root.querySelector('[data-saved-name]')).toBeNull();
  });

  it("preserves malformed saved bytes and reports the problem", () => {
    localStorage.setItem(WORKOUT_STORAGE_KEY, "damaged");
    mount(); select(first); openSave(); submitName("Chest A");
    expect(root.querySelector('[data-save-error]').textContent).toMatch(/could not be loaded/i);
    expect(root.querySelector('dialog').open).toBe(true);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe("damaged");
  });
});
