import classifications from "./exercise-classifications.json";

export const EXERCISE_GROUPS = [
  ["chest", "Chest"], ["back", "Back"], ["shoulders", "Shoulders"],
  ["arms", "Arms"], ["core", "Core"], ["glutes", "Glutes"],
  ["legs", "Legs"], ["unclassified", "Unclassified"]
];
export const EXERCISE_EQUIPMENT = [
  "Barbell", "EZ-bar", "Dumbbells", "Cable machine", "Machine", "Smith machine",
  "Pull-up bar", "Back-extension bench", "Not specified"
];

export function buildExerciseLibrary(routines, metadata = classifications) {
  const entries = metadata?.classificationVersion === 1 ? metadata.entries : {};
  return routines.filter(r => r.status === "published").flatMap(routine =>
    routine.blocks.flatMap(block => block.exercises.map(exercise => {
      const id = `${routine.id}:${block.order}:${exercise.order}`;
      const candidate = entries?.[id];
      const valid = candidate?.sourceName === exercise.name &&
        EXERCISE_GROUPS.some(([group]) => group === candidate.group) &&
        EXERCISE_EQUIPMENT.includes(candidate.equipment);
      return {
        id, name: exercise.name, aliases: [...exercise.aliases],
        group: valid ? candidate.group : "unclassified",
        equipment: valid ? candidate.equipment : "Not specified",
        notes: exercise.notes,
        prescription: structuredClone(exercise.prescription),
        restAfterSeconds: exercise.restAfterSeconds,
        image: exercise.demonstrationImage ? { ...exercise.demonstrationImage } : null,
        source: {
          routineId: routine.id, title: routine.title,
          videoId: routine.source.videoId,
          startSeconds: exercise.evidence?.startSeconds ?? null,
          authority: routine.contentAuthority.mode
        }
      };
    }))
  ).sort((a, b) => a.name.toLocaleLowerCase("en").localeCompare(b.name.toLocaleLowerCase("en"), "en") || a.id.localeCompare(b.id));
}

export function filterExercises(entries, { query = "", groups = [], equipment = "" } = {}) {
  const terms = query.trim().toLocaleLowerCase("en").split(/\s+/).filter(Boolean);
  return entries.filter(entry => {
    const text = [entry.name, ...entry.aliases, entry.source.title, entry.equipment].join(" ").toLocaleLowerCase("en");
    return (!groups.length || groups.includes(entry.group)) &&
      (!equipment || equipment === entry.equipment) && terms.every(term => text.includes(term));
  });
}
