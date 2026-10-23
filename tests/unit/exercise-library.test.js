import { describe, expect, it } from "vitest";
import { buildExerciseLibrary, filterExercises } from "../../src/exercise-library.js";

const routine = (id, name = "Cable fly") => ({
  id, status: "published", title: `Session ${id}`,
  muscleGroups: ["chest", "biceps"], equipment: ["cable-machine"],
  contentAuthority: { mode: "source_evidenced" },
  source: { videoId: "abcdefghijk", videoTitle: "Original video" },
  blocks: [{ order: 1, exercises: [{
    order: 1, name, aliases: ["Fly"], notes: "Bring the handles together.",
    prescription: { mode: "source_only", value: null, unit: null, sets: null, perSide: false },
    restAfterSeconds: null, evidence: { startSeconds: 42 },
    demonstrationImage: { src: `/media/exercises/${id}/1-1.png`, alt: `Exercise demonstration: ${name}` }
  }] }]
});
const mapping = (entries) => ({ classificationVersion: 1, entries });

describe("individual exercise library", () => {
  it("keeps identical source names distinct and preserves the original records", () => {
    const routines = [routine("one"), routine("two")];
    const before = structuredClone(routines);
    const entries = buildExerciseLibrary(routines, mapping({
      "one:1:1": { sourceName: "Cable fly", group: "chest", equipment: "Cable machine" }
    }));
    expect(entries.map(e => e.id)).toEqual(["one:1:1", "two:1:1"]);
    expect(entries[0]).toMatchObject({
      name: "Cable fly", group: "chest", equipment: "Cable machine",
      notes: "Bring the handles together.",
      source: { routineId: "one", videoId: "abcdefghijk", startSeconds: 42, authority: "source_evidenced" },
      prescription: { value: null, sets: null },
      image: routines[0].blocks[0].exercises[0].demonstrationImage
    });
    expect(entries[1]).toMatchObject({ group: "unclassified", equipment: "Not specified" });
    expect(routines).toEqual(before);
    entries[0].prescription.sets = 99;
    expect(routines).toEqual(before);
  });

  it.each([
    { sourceName: "Different fly", group: "chest", equipment: "Cable machine" },
    { sourceName: "Cable fly", group: "invented", equipment: "Cable machine" },
    { sourceName: "Cable fly", group: "chest", equipment: "Guessed equipment" }
  ])("leaves stale or invalid mappings unclassified: %j", entry => {
    expect(buildExerciseLibrary([routine("one")], mapping({ "one:1:1": entry }))[0])
      .toMatchObject({ group: "unclassified", equipment: "Not specified" });
  });

  it("does not derive exercise tags from the containing routine and handles absent source fields", () => {
    const r = routine("one", "Curl");
    r.contentAuthority.mode = "curator_authored";
    Object.assign(r.blocks[0].exercises[0], { notes: null, evidence: null, demonstrationImage: undefined });
    const entry = buildExerciseLibrary([r], mapping({}))[0];
    expect(entry).toMatchObject({ group: "unclassified", equipment: "Not specified", notes: null, image: null,
      source: { startSeconds: null, authority: "curator_authored" } });
    expect(buildExerciseLibrary([], mapping({}))).toEqual([]);
    expect(buildExerciseLibrary([{ ...r, status: "draft" }], mapping({}))).toEqual([]);
  });

  it("uses OR within muscle groups and AND across search and equipment", () => {
    const entries = [
      { id: "1", name: "Cable fly", aliases: [], group: "chest", equipment: "Cable machine", source: { title: "Push" } },
      { id: "2", name: "Cable row", aliases: ["Low row"], group: "back", equipment: "Cable machine", source: { title: "Pull" } },
      { id: "3", name: "Dumbbell press", aliases: [], group: "chest", equipment: "Dumbbells", source: { title: "Push" } }
    ];
    expect(filterExercises(entries, { groups: ["chest", "back"] }).map(e => e.id)).toEqual(["1", "2", "3"]);
    expect(filterExercises(entries, { groups: ["chest", "back"], equipment: "Cable machine", query: " LOW row " }).map(e => e.id)).toEqual(["2"]);
    expect(filterExercises(entries, { groups: ["legs"] })).toEqual([]);
    expect(filterExercises(entries, { query: "pull" }).map(e => e.id)).toEqual(["2"]);
  });
});
