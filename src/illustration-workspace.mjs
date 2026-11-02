import { validateIllustrationDisplay } from "./illustration-data.mjs";

// Illustrations decorate a source entry; its reviewed source facts remain intact.
export function illustrationWorkspaceOptions(manifest, sourceEntries) {
  const entries = validateIllustrationDisplay(manifest, sourceEntries);
  const byId = new Map(sourceEntries.map(entry => [entry.id, entry]));
  return {
    browseView: "exercise-library",
    selectionEntries: entries.map(entry => ({
      ...(byId.get(entry.sourceKey) ?? {
        aliases: [], notes: "", restAfterSeconds: null,
        prescription: { mode: "unspecified", sets: null, value: null, unit: null, perSide: false },
        source: { routineId: null, title: "", videoId: null, startSeconds: null, authority: "illustration" }
      }),
      id: entry.sourceKey, name: entry.name, group: entry.classification.group,
      equipment: entry.equipment, illustration: true,
      image: { ...entry.image, alt: `${entry.name}, with ${entry.muscles.join(", ")} highlighted` }
    }))
  };
}
