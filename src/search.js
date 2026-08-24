export function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const GENERIC_QUERY_TOKENS = new Set([
  "exercise",
  "exercises",
  "routine",
  "routines",
  "training",
  "workout",
  "workouts"
]);

function meaningfulTokens(normalizedQuery) {
  return [...new Set(
    normalizedQuery
      .split(" ")
      .filter((token) => token && !GENERIC_QUERY_TOKENS.has(token))
  )];
}

function searchFields(routine) {
  const exerciseFields = routine.blocks.flatMap((block) => [
    block.format,
    ...block.exercises.flatMap((exercise) => [exercise.name, ...(exercise.aliases ?? [])])
  ]);
  const otherFields = [
    routine.summary,
    routine.workoutType,
    ...routine.goals,
    ...routine.muscleGroups,
    ...routine.equipment,
    ...exerciseFields,
    routine.source.channelName,
    routine.source.videoTitle
  ];

  return {
    title: normalizeSearchText(routine.title),
    all: normalizeSearchText([routine.title, ...otherFields].join(" "))
  };
}

const filterReaders = {
  difficulty: (routine) => [routine.difficulty.level],
  equipment: (routine) => routine.equipment,
  goal: (routine) => routine.goals,
  goals: (routine) => routine.goals,
  muscle: (routine) => routine.muscleGroups,
  muscleGroups: (routine) => routine.muscleGroups,
  structure: (routine) => routine.blocks.map((block) => block.format),
  type: (routine) => [routine.workoutType],
  workoutType: (routine) => [routine.workoutType]
};

function filtersMatch(routine, filters) {
  for (const [category, rawValues] of Object.entries(filters ?? {})) {
    const values = Array.isArray(rawValues) ? rawValues : [];
    if (values.length === 0) continue;
    const reader = filterReaders[category];
    if (!reader || !values.some((value) => reader(routine).includes(value))) return false;
  }
  return true;
}

function alphabetical(left, right) {
  const leftTitle = normalizeSearchText(left.title);
  const rightTitle = normalizeSearchText(right.title);
  if (leftTitle < rightTitle) return -1;
  if (leftTitle > rightTitle) return 1;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function activeFilters(filters) {
  return Object.values(filters ?? {}).some((values) => Array.isArray(values) && values.length > 0);
}

export function searchRoutineMatches(routines, { query = "", filters = {} } = {}) {
  const normalizedQuery = normalizeSearchText(query);
  const tokens = meaningfulTokens(normalizedQuery);
  const filteredRoutines = routines.filter((routine) => filtersMatch(routine, filters));

  if (filteredRoutines.length === 0) {
    return {
      routines: [],
      matchKind: "none",
      emptyReason: activeFilters(filters) ? "filters" : "query"
    };
  }

  if (tokens.length === 0) {
    return {
      routines: [...filteredRoutines].sort(alphabetical),
      matchKind: "all",
      emptyReason: null
    };
  }

  const matches = filteredRoutines
    .map((routine) => {
      const fields = searchFields(routine);
      const matchedTokens = tokens.filter((token) => fields.all.includes(token));
      if (matchedTokens.length === 0) return null;
      const titleTokenCount = tokens.filter((token) => fields.title.includes(token)).length;
      const allTermsMatch = matchedTokens.length === tokens.length;

      let score = 5;
      if (normalizedQuery && fields.title === normalizedQuery) score = 1;
      else if (normalizedQuery && fields.title.startsWith(normalizedQuery)) score = 2;
      else if (titleTokenCount === tokens.length) score = 3;
      else if (allTermsMatch) score = 4;
      return { routine, score, matchedTokenCount: matchedTokens.length, titleTokenCount, allTermsMatch };
    })
    .filter(Boolean);

  const allTermMatches = matches.filter(({ allTermsMatch }) => allTermsMatch);
  const ranked = allTermMatches.length > 0 ? allTermMatches : matches;
  ranked.sort((left, right) =>
    left.score - right.score
    || right.matchedTokenCount - left.matchedTokenCount
    || right.titleTokenCount - left.titleTokenCount
    || alphabetical(left.routine, right.routine)
  );

  return {
    routines: ranked.map(({ routine }) => routine),
    matchKind: ranked.length === 0 ? "none" : allTermMatches.length > 0 ? "all-terms" : "closest",
    emptyReason: ranked.length === 0 ? "query" : null
  };
}

export function searchRoutines(routines, options = {}) {
  return searchRoutineMatches(routines, options).routines;
}
