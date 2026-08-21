const FILTER_ORDER = ["difficulty", "duration", "equipment", "goal", "muscle", "structure", "type"];
const ROUTINE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function values(routines, selector) {
  return new Set(routines.flatMap(selector).filter(Boolean));
}

export function allowedFiltersFromRoutines(routines) {
  return {
    difficulty: values(routines, (routine) => [routine.difficulty.level]),
    duration: new Set(["under-20", "20-30", "31-45", "46-plus"]),
    equipment: values(routines, (routine) => routine.equipment),
    goal: values(routines, (routine) => routine.goals),
    muscle: values(routines, (routine) => routine.muscleGroups),
    structure: values(routines, (routine) => routine.blocks.map((block) => block.format)),
    type: values(routines, (routine) => [routine.workoutType])
  };
}

export function parseUrlState(search, allowedFilters) {
  const parameters = new URLSearchParams(String(search).replace(/^\?/, ""));
  const query = parameters.getAll("q").map((value) => value.trim()).find(Boolean) ?? "";
  const routineValue = parameters.get("routine");
  const routineId = routineValue && ROUTINE_ID.test(routineValue) ? routineValue : null;
  const filters = {};

  for (const category of FILTER_ORDER) {
    const allowed = allowedFilters[category] ?? new Set();
    const accepted = [...new Set(parameters.getAll(category).filter((value) => allowed.has(value)))].sort();
    if (accepted.length > 0) filters[category] = accepted;
  }

  return { query, routineId, filters };
}

export function serializeUrlState({ query = "", routineId = null, filters = {} }) {
  const parameters = new URLSearchParams();
  const trimmedQuery = query.trim();
  if (trimmedQuery) parameters.set("q", trimmedQuery);

  for (const category of FILTER_ORDER) {
    const accepted = [...new Set(filters[category] ?? [])].sort();
    for (const value of accepted) parameters.append(category, value);
  }
  if (routineId && ROUTINE_ID.test(routineId)) parameters.set("routine", routineId);

  const serialized = parameters.toString();
  return serialized ? `?${serialized}` : "";
}
