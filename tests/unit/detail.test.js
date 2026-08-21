// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  renderRoutineDetail,
  renderRoutineNotFound,
  youtubeEmbedUrl
} from "../../src/detail.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

function published(overrides = {}) {
  return routineFixture({ status: "published", ...overrides });
}

describe("routine detail", () => {
  beforeEach(() => document.body.replaceChildren());

  it("renders reps, time, hold, distance, rest, rounds, and per-side work in order", () => {
    const routine = published({ format: "circuit" });
    const base = routine.blocks[0].exercises[0];
    routine.blocks[0].exercises = [
      { ...structuredClone(base), order: 1, name: "Squat", prescription: { mode: "reps", value: 10, unit: "reps", sets: 3, perSide: false } },
      { ...structuredClone(base), order: 2, name: "Step", prescription: { mode: "time", value: 40, unit: "seconds", sets: null, perSide: true } },
      { ...structuredClone(base), order: 3, name: "Plank", prescription: { mode: "hold", value: 30, unit: "seconds", sets: null, perSide: false } },
      { ...structuredClone(base), order: 4, name: "Carry", prescription: { mode: "distance", value: 100, unit: "meters", sets: null, perSide: false } }
    ];
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect([...container.querySelectorAll("[data-exercise]")].map((node) => node.textContent)).toEqual([
      "Squat3 sets × 10 repsRest 30 sec",
      "Step40 seconds per sideRest 30 sec",
      "PlankHold 30 secondsRest 30 sec",
      "Carry100 metersRest 30 sec"
    ]);
    expect(container.textContent).toContain("3 rounds");
    expect(container.textContent).toContain("60 sec between rounds");
  });

  it.each([
    ["straight_sets", "Straight sets"],
    ["circuit", "Circuit"],
    ["superset", "Superset"],
    ["interval", "Interval"],
    ["emom", "EMOM"],
    ["amrap", "AMRAP"],
    ["follow_along", "Follow along"]
  ])("labels the %s block format", (format, label) => {
    const container = document.createElement("section");

    renderRoutineDetail(container, published({ format }), { onBack() {} });

    expect(container.querySelector("[data-block-format]").textContent).toBe(label);
  });

  it("omits null values and renders untrusted strings literally", () => {
    const routine = published({ title: "<script>window.attacked=true</script>" });
    routine.blocks[0].durationSeconds = null;
    routine.blocks[0].restBetweenRoundsSeconds = null;
    routine.blocks[0].exercises[0].restAfterSeconds = null;
    routine.blocks[0].exercises[0].notes = null;
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector("h1").textContent).toBe("<script>window.attacked=true</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).not.toContain("null");
    expect(container.textContent).not.toContain("0 sec");
  });

  it("constructs embeds only for valid available video IDs", () => {
    expect(youtubeEmbedUrl("a1B2c3D4e5F")).toBe("https://www.youtube.com/embed/a1B2c3D4e5F");
    expect(youtubeEmbedUrl("bad/id")).toBeNull();

    const unavailable = published({ availability: "unavailable" });
    const embedDisabled = published({ availability: "embedding_disabled" });
    const container = document.createElement("section");
    renderRoutineDetail(container, unavailable, { onBack() {} });
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.textContent).toContain("Source video is unavailable");
    renderRoutineDetail(container, embedDisabled, { onBack() {} });
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.textContent).toContain("Embedding is disabled");
  });

  it("renders an actionable not-found state", () => {
    const container = document.createElement("section");

    renderRoutineNotFound(container, "missing-routine", { onBack() {} });

    expect(container.textContent).toContain("Routine not found");
    expect(container.querySelector("button").textContent).toBe("Back to catalog");
  });
});
