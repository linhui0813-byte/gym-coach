import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { buildExerciseLibrary, EXERCISE_GROUPS, EXERCISE_EQUIPMENT } from "../../src/exercise-library.js";

describe("editorial exercise classifications", () => {
  it("binds every curated mapping to an existing published source name and valid browsing labels", async () => {
    const names = (await readdir("data/routines")).filter(name => name.endsWith(".json"));
    const routines = await Promise.all(names.map(async name => JSON.parse(await readFile(`data/routines/${name}`, "utf8"))));
    const metadata = JSON.parse(await readFile("src/exercise-classifications.json", "utf8"));
    const entries = buildExerciseLibrary(routines, metadata);
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    expect(entries.length).toBe(routines.flatMap(routine => routine.blocks.flatMap(block => block.exercises)).length);
    expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length);
    expect(Object.keys(metadata.entries).sort(), "Every published exercise needs an explicit browsing classification before release")
      .toEqual(entries.map(entry => entry.id).sort());
    for (const [id, mapping] of Object.entries(metadata.entries)) {
      expect(byId.get(id)?.name, id).toBe(mapping.sourceName);
      expect(EXERCISE_GROUPS.map(([group]) => group)).toContain(mapping.group);
      expect(EXERCISE_EQUIPMENT).toContain(mapping.equipment);
      expect(byId.get(id)).toMatchObject({ group: mapping.group, equipment: mapping.equipment });
    }
  });
});
