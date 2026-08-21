import { describe, expect, it } from "vitest";
import {
  normalizeSearchText,
  parseDurationQuery,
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

  it.each([
    ["20 min dumbbell", { operator: "eq", minutes: 20, remainingText: "dumbbell" }],
    ["20-minute dumbbell", { operator: "eq", minutes: 20, remainingText: "dumbbell" }],
    ["under 30 minutes legs", { operator: "lt", minutes: 30, remainingText: "legs" }],
    ["over 30 min cardio", { operator: "gt", minutes: 30, remainingText: "cardio" }],
    ["30 min or less legs", { operator: "lte", minutes: 30, remainingText: "legs" }],
    ["30 minutes or more cardio", { operator: "gte", minutes: 30, remainingText: "cardio" }]
  ])("parses duration phrase %s", (query, expected) => {
    expect(parseDurationQuery(query)).toEqual(expected);
  });

  it("treats impossible duration phrases as ordinary text", () => {
    expect(parseDurationQuery("under 0 min legs")).toEqual({
      operator: null,
      minutes: null,
      remainingText: "under 0 min legs"
    });
  });

  it("requires every mixed-query token while applying duration as a filter", () => {
    expect(searchRoutines(routines, { query: "20-minute dumbbell workout" }).map(({ id }) => id)).toEqual([
      "alpha-dumbbell"
    ]);
    expect(searchRoutines(routines, { query: "20-minute dumbbell cardio" })).toEqual([]);
  });

  it.each([
    ["under 30 minutes", ["beginner-legs", "alpha-dumbbell"]],
    ["over 30 min", ["cafe-cardio"]],
    ["25 min or less", ["beginner-legs", "alpha-dumbbell"]],
    ["25 minutes or more", ["beginner-legs", "cafe-cardio"]]
  ])("applies %s as an exact duration constraint", (query, expectedIds) => {
    expect(searchRoutines(routines, { query }).map(({ id }) => id)).toEqual(expectedIds);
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
    ["type", ["cardio"], ["cafe-cardio"]],
    ["duration", ["20-30"], ["beginner-legs", "alpha-dumbbell"]],
    ["duration", ["31-45"], ["cafe-cardio"]],
    ["duration", ["under-20"], []],
    ["duration", ["46-plus"], []]
  ])("applies the %s filter values", (category, values, expectedIds) => {
    expect(searchRoutines(routines, { filters: { [category]: values } }).map(({ id }) => id)).toEqual(
      expectedIds
    );
  });
});
