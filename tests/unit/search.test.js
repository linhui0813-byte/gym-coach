import { describe, expect, it } from "vitest";
import {
  normalizeSearchText,
  searchRoutineMatches,
  searchRoutines
} from "../../src/search.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

function routine(overrides) {
  return routineFixture({ status: "published", ...overrides });
}

const routines = [
  routine({
    id: "alpha-dumbbell",
    title: "Dumbbell Strength Workout",
    summary: "A focused full body session.",
    durationMinutes: 20,
    equipment: ["dumbbell"],
    goals: ["strength"]
  }),
  routine({
    id: "beginner-legs",
    title: "Beginner Legs",
    summary: "Lower body training without equipment.",
    durationMinutes: 25,
    workoutType: "lower-body",
    equipment: ["none"],
    goals: ["conditioning"],
    muscleGroups: ["quadriceps", "glutes"]
  }),
  routine({
    id: "cafe-cardio",
    title: "Café Cardio",
    summary: "Fast intervals for conditioning.",
    durationMinutes: 35,
    format: "interval",
    workoutType: "cardio",
    equipment: ["none"],
    goals: ["conditioning"]
  })
];
routines[1].blocks[0].exercises[0] = {
  ...routines[1].blocks[0].exercises[0],
  name: "Reverse lunge",
  aliases: ["alternating lunge"]
};
routines[2].blocks[0].exercises[0] = {
  ...routines[2].blocks[0].exercises[0],
  name: "High knees",
  aliases: ["running in place"]
};

describe("search", () => {
  it("normalizes punctuation, case, whitespace, and diacritics", () => {
    expect(normalizeSearchText("  CAFÉ—Cardio!!  ")).toBe("cafe cardio");
  });

  it("does not use edited video length as searchable routine duration", () => {
    expect(searchRoutines(routines, { query: "20 minutes" })).toEqual([]);
  });

  it("returns deterministic closest matches when no routine matches every meaningful term", () => {
    const result = searchRoutineMatches(routines, { query: "legs dumbbell workout" });

    expect(result.matchKind).toBe("closest");
    expect(result.routines.map(({ id }) => id)).toEqual([
      "beginner-legs",
      "alpha-dumbbell"
    ]);
  });

  it("ignores generic request words instead of using them as false matches", () => {
    expect(searchRoutines(routines, { query: "pilates workout routine" })).toEqual([]);
    const genericResult = searchRoutineMatches(routines, { query: "workout routine" });
    expect(genericResult.matchKind).toBe("all");
    expect(genericResult.routines.map(({ id }) => id)).toEqual([
      "beginner-legs",
      "cafe-cardio",
      "alpha-dumbbell"
    ]);
  });

  it("labels results that match every meaningful term", () => {
    expect(searchRoutineMatches(routines, { query: "cafe cardio workout" })).toMatchObject({
      matchKind: "all-terms",
      emptyReason: null
    });
  });

  it("reports whether terms or selected filters caused an empty result", () => {
    expect(searchRoutineMatches(routines, { query: "pilates workout" })).toMatchObject({
      matchKind: "none",
      emptyReason: "query",
      routines: []
    });
    expect(searchRoutineMatches(routines, {
      filters: { equipment: ["dumbbell"], goal: ["conditioning"] }
    })).toMatchObject({
      matchKind: "none",
      emptyReason: "filters",
      routines: []
    });
  });

  it("searches titles, aliases, tags, source fields, case, punctuation, and diacritics", () => {
    expect(searchRoutines(routines, { query: "cafe cardio" }).map(({ id }) => id)).toEqual(["cafe-cardio"]);
    expect(searchRoutines(routines, { query: "DUMBBELL, SQUAT" }).map(({ id }) => id)).toEqual([
      "alpha-dumbbell"
    ]);
    expect(searchRoutines(routines, { query: "fixture channel conditioning" }).map(({ id }) => id)).toEqual([
      "beginner-legs",
      "cafe-cardio"
    ]);
  });

  it("ranks exact title, title prefix, title tokens, then other-field matches deterministically", () => {
    const ranked = [
      routine({ id: "other-field", title: "Alpha", summary: "Beginner legs" }),
      routine({ id: "title-tokens", title: "Strong Beginner Legs Plan" }),
      routine({ id: "title-prefix", title: "Beginner Legs Express" }),
      routine({ id: "title-exact", title: "Beginner Legs" })
    ];

    expect(searchRoutines(ranked, { query: "beginner legs" }).map(({ id }) => id)).toEqual([
      "title-exact",
      "title-prefix",
      "title-tokens",
      "other-field"
    ]);
  });

  it("uses OR within a filter and AND across filter categories", () => {
    const result = searchRoutines(routines, {
      filters: {
        equipment: ["dumbbell", "none"],
        goals: ["conditioning"],
        difficulty: ["beginner"]
      }
    });

    expect(result.map(({ id }) => id)).toEqual(["beginner-legs", "cafe-cardio"]);
  });

  it.each([
    ["goal", ["conditioning"], ["beginner-legs", "cafe-cardio"]],
    ["muscle", ["glutes"], ["beginner-legs"]],
    ["structure", ["interval"], ["cafe-cardio"]],
    ["type", ["cardio"], ["cafe-cardio"]]
  ])("applies the %s filter values", (category, values, expectedIds) => {
    expect(searchRoutines(routines, { filters: { [category]: values } }).map(({ id }) => id)).toEqual(
      expectedIds
    );
  });
});
