// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  filtersFromControls,
  populateFilterOptions,
  syncFilterControls
} from "../../src/filters.js";
import { routineFixture } from "../helpers/routine-fixtures.js";

function formFixture() {
  const form = document.createElement("form");
  for (const category of ["difficulty", "duration", "equipment", "goal", "muscle", "structure", "type"]) {
    const select = document.createElement("select");
    select.dataset.filter = category;
    select.append(new Option("Any", ""));
    form.append(select);
  }
  return form;
}

describe("filter controls", () => {
  beforeEach(() => document.body.replaceChildren());

  it("populates unique routine values in deterministic order", () => {
    const form = formFixture();
    const routines = [
      routineFixture({ status: "published", id: "one", equipment: ["none"] }),
      routineFixture({ status: "published", id: "two", equipment: ["dumbbell"] })
    ];

    populateFilterOptions(form, routines);

    expect([...form.querySelector('[data-filter="equipment"]').options].map(({ value }) => value)).toEqual([
      "",
      "dumbbell",
      "none"
    ]);
    expect([...form.querySelector('[data-filter="duration"]').options].map(({ value }) => value)).toEqual([
      "",
      "under-20",
      "20-30",
      "31-45",
      "46-plus"
    ]);
  });

  it("reads and restores the selected filter state", () => {
    const form = formFixture();
    populateFilterOptions(form, [routineFixture({ status: "published" })]);

    syncFilterControls(form, { equipment: ["dumbbell"], difficulty: ["beginner"] });

    expect(filtersFromControls(form)).toEqual({
      difficulty: ["beginner"],
      equipment: ["dumbbell"]
    });
    syncFilterControls(form, {});
    expect(filtersFromControls(form)).toEqual({});
  });
});
