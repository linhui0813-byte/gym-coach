// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { emptyWorkoutState } from "../../src/workout-plan.js";

const first = "one:1:1", second = "one:1:2";
const routines = [{
  id: "one", status: "published", title: "Original session", contentAuthority: { mode: "curator_authored" },
  source: { videoId: "abcdefghijk" }, blocks: [{ order: 1, exercises: [
    { order: 1, name: "Chest press", aliases: [], notes: "Press the handles.",
      prescription: { mode: "reps", value: 10, unit: "reps", sets: 3, perSide: false }, restAfterSeconds: 60,
      evidence: { startSeconds: 42 }, demonstrationImage: { src: "/media/exercises/one/1-1.png", alt: "Press demo" } },
    { order: 2, name: '<img src=x onerror="alert(1)">', aliases: [], notes: null,
      prescription: { mode: "source_only", value: null, unit: null, sets: null, perSide: false }, restAfterSeconds: null,
      evidence: null }
  ] }]
}];
const classifications = { classificationVersion: 1, entries: {
  [first]: { sourceName: "Chest press", group: "chest", equipment: "Machine" }
} };
let root;
function setup() {
  root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, routines, { classifications });
  workspace.show("exercises");
  return workspace;
}
function click(selector) { root.querySelector(selector).click(); }
function search(value) {
  const input = root.querySelector('[data-exercise-search]');
  input.value = value; input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("exercise-only workspace", () => {
  beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });

  it("shows the library without session planning, equipment filtering, or orphaned actions", () => {
    setup();
    expect(root.querySelectorAll('[data-exercise-card]')).toHaveLength(2);
    expect(root.querySelector('.workout-builder')).toBeNull();
    expect(root.querySelector('[data-equipment], .equipment-row, [data-clear-filters]')).toBeNull();
    expect(root.querySelector('[data-add], [data-save-workout], .session-dock, .saved-workouts')).toBeNull();
    expect(root.querySelector('h1').textContent).toBe("Your exercise library");
  });

  it("combines muscle groups with search and allows toggling them off", () => {
    setup(); click('[data-group="chest"]');
    expect([...root.querySelectorAll('[data-exercise-card]')].map(n => n.dataset.exerciseCard)).toEqual([first]);
    click('[data-group="unclassified"]');
    expect(root.querySelectorAll('[data-exercise-card]')).toHaveLength(2);
    search("press");
    expect([...root.querySelectorAll('[data-exercise-card]')].map(n => n.dataset.exerciseCard)).toEqual([first]);
    search("not found");
    expect(root.textContent).toContain("No exercises match");
    search(""); click('[data-group="chest"]'); click('[data-group="unclassified"]');
    expect(root.querySelectorAll('[data-exercise-card]')).toHaveLength(2);
  });

  it("keeps source attribution and demonstrations, with safe missing-data fallbacks", () => {
    setup();
    expect(root.querySelector(`[data-exercise-card="${first}"] a[data-demonstration]`).href)
      .toBe("https://www.youtube.com/watch?v=abcdefghijk&t=42s");
    expect(root.textContent).toContain("Curator-authored source routine");
    expect(root.textContent).toContain("Image not available");
    expect(root.textContent).toContain("Movement cue not recorded");
    expect(root.querySelector('[onerror]')).toBeNull();
    root.querySelector('img').dispatchEvent(new Event("error"));
    expect(root.querySelectorAll('.image-placeholder')).toHaveLength(2);
  });

  it("leaves saved-workout bytes untouched while browsing and filtering", () => {
    const stored = JSON.stringify(emptyWorkoutState());
    localStorage.setItem("gym-coach.workouts.v1", stored);
    const workspace = setup();
    workspace.show("exercises"); search("press"); click('[data-group="chest"]');
    expect(root.querySelectorAll('[data-exercise-card]')).toHaveLength(1);
    expect(root.querySelector('.workout-builder, .storage-notice')).toBeNull();
    expect(localStorage.getItem("gym-coach.workouts.v1")).toBe(stored);
  });
});
