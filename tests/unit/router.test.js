import { describe, expect, it } from "vitest";
import {
  allowedFiltersFromRoutines,
  parseUrlState,
  serializeUrlState
} from "../../src/router.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

const routine = routineFixture({ status: "published", id: "safe-routine" });
const allowed = allowedFiltersFromRoutines([routine]);

describe("URL state", () => {
  it("does not expose edited video length as an allowed routine filter", () => {
    expect(allowed).not.toHaveProperty("duration");
  });

  it("uses the first non-empty query and canonicalizes deduplicated filters", () => {
    const state = parseUrlState(
      "?q=&q=dumbbell&q=ignored&equipment=dumbbell&equipment=dumbbell&difficulty=beginner",
      allowed
    );

    expect(state).toEqual({
      query: "dumbbell",
      routineId: null,
      filters: { difficulty: ["beginner"], equipment: ["dumbbell"] }
    });
    expect(serializeUrlState(state)).toBe("?q=dumbbell&difficulty=beginner&equipment=dumbbell");
  });

  it("ignores unsupported filters and invalid routine IDs without rendering them", () => {
    const state = parseUrlState(
      "?equipment=%3Cscript%3E&unknown=value&routine=..%2Fescape&q=%3Cimg%20onerror%3Dx%3E",
      allowed
    );

    expect(state).toEqual({ query: "<img onerror=x>", routineId: null, filters: {} });
    expect(serializeUrlState(state)).toBe("?q=%3Cimg+onerror%3Dx%3E");
  });

  it("preserves catalog state but drops a legacy duration filter when a routine is opened", () => {
    const state = parseUrlState(
      "?q=dumbbell&routine=safe-routine&equipment=dumbbell&duration=under-20",
      allowed
    );

    expect(state.routineId).toBe("safe-routine");
    expect(serializeUrlState(state)).toBe(
      "?q=dumbbell&equipment=dumbbell&routine=safe-routine"
    );
  });
});
