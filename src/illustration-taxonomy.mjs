const group = (id, label, branches) => ({ id, label, subgroups: branches.map(([id, label]) => ({ id, label })) });

export const ILLUSTRATION_GROUPS = [
  group("back", "Back", [["lats", "Lats"], ["upper-middle-back", "Upper/middle back"], ["lower-back", "Lower back"]]),
  group("chest", "Chest", [["upper-chest", "Upper chest"], ["mid-lower-chest", "Mid/lower chest"]]),
  group("shoulders", "Shoulders", [["front-delts", "Front delts"], ["side-delts", "Side delts"], ["rear-delts", "Rear delts"]]),
  group("arms", "Arms", [["biceps", "Biceps"], ["triceps", "Triceps"], ["forearms", "Forearms"]]),
  group("legs", "Legs", [["quadriceps", "Quadriceps"], ["hamstrings", "Hamstrings"], ["calves", "Calves"], ["inner-thighs", "Inner thighs"]]),
  group("core", "Core", [["abs", "Abs"], ["obliques", "Obliques"], ["deep-core", "Deep core"]]),
  group("glutes", "Glutes", [["gluteus-maximus", "Gluteus maximus"], ["gluteus-medius-minimus", "Gluteus medius/minimus"]])
];

// Browsing uses one editorial primary path, independently of image highlights.
export function primaryClassification(entry) {
  const classification = entry.classification;
  const parent = ILLUSTRATION_GROUPS.find(group => group.id === classification?.group);
  const subgroup = classification?.subgroup ?? null;
  if (classification?.sourceName !== entry.name || !parent ||
      (subgroup !== null && !parent.subgroups.some(branch => branch.id === subgroup))) {
    return { sourceName: entry.name, group: "unclassified", subgroup: null };
  }
  return { sourceName: entry.name, group: parent.id, subgroup };
}

export function classificationLabel(classification) {
  const parent = ILLUSTRATION_GROUPS.find(group => group.id === classification.group);
  const branch = parent?.subgroups.find(branch => branch.id === classification.subgroup);
  return parent ? `${parent.label}${branch ? ` › ${branch.label}` : ""}` : "Unclassified";
}
