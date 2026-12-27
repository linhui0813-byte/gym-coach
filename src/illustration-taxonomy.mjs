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
