const DURATION_UNITS = "(?:min|mins|minute|minutes)";

export function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function validMinutes(rawMinutes) {
  const minutes = Number(rawMinutes);
  return Number.isInteger(minutes) && minutes > 0 && minutes <= 600 ? minutes : null;
}

export function parseDurationQuery(query) {
  const normalized = normalizeSearchText(query);
  const patterns = [
    {
      regex: new RegExp(`\\b(\\d{1,3})\\s+${DURATION_UNITS}\\s+or\\s+(less|more)\\b`, "i"),
      result: (match) => ({
        operator: match[2] === "less" ? "lte" : "gte",
        minutes: validMinutes(match[1])
      })
    },
    {
      regex: new RegExp(`\\b(under|over)\\s+(\\d{1,3})\\s+${DURATION_UNITS}\\b`, "i"),
      result: (match) => ({
        operator: match[1] === "under" ? "lt" : "gt",
        minutes: validMinutes(match[2])
      })
    },
    {
      regex: new RegExp(`\\b(\\d{1,3})\\s+${DURATION_UNITS}\\b`, "i"),
      result: (match) => ({ operator: "eq", minutes: validMinutes(match[1]) })
    }
  ];

  for (const { regex, result } of patterns) {
    const match = normalized.match(regex);
    if (!match) continue;
    const parsed = result(match);
    if (parsed.minutes === null) break;
    return {
      ...parsed,
      remainingText: normalizeSearchText(normalized.replace(match[0], " "))
    };
  }

  return { operator: null, minutes: null, remainingText: normalized };
}

function durationMatches(actual, { operator, minutes }) {
  if (!operator) return true;
  if (operator === "eq") return actual === minutes;
  if (operator === "lt") return actual < minutes;
  if (operator === "gt") return actual > minutes;
  if (operator === "lte") return actual <= minutes;
  return actual >= minutes;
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
    routine.source.videoTitle,
    `${routine.durationMinutes} min`,
    `${routine.durationMinutes} minutes`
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

function durationBucketMatches(durationMinutes, values) {
  return values.some((value) => {
    if (value === "under-20") return durationMinutes < 20;
    if (value === "20-30") return durationMinutes >= 20 && durationMinutes <= 30;
    if (value === "31-45") return durationMinutes >= 31 && durationMinutes <= 45;
    if (value === "46-plus") return durationMinutes >= 46;
    return false;
  });
}

function filtersMatch(routine, filters) {
  for (const [category, rawValues] of Object.entries(filters ?? {})) {
    const values = Array.isArray(rawValues) ? rawValues : [];
    if (values.length === 0) continue;
    if (category === "duration") {
      if (!durationBucketMatches(routine.durationMinutes, values)) return false;
      continue;
    }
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

export function searchRoutines(routines, { query = "", filters = {} } = {}) {
  const duration = parseDurationQuery(query);
  const normalizedQuery = duration.remainingText;
  const tokens = normalizedQuery.split(" ").filter(Boolean);

  const matches = routines
    .filter((routine) => durationMatches(routine.durationMinutes, duration))
    .filter((routine) => filtersMatch(routine, filters))
    .map((routine) => {
      const fields = searchFields(routine);
      if (!tokens.every((token) => fields.all.includes(token))) return null;

      let score = 4;
      if (normalizedQuery && fields.title === normalizedQuery) score = 1;
      else if (normalizedQuery && fields.title.startsWith(normalizedQuery)) score = 2;
      else if (tokens.length > 0 && tokens.every((token) => fields.title.includes(token))) score = 3;
      return { routine, score };
    })
    .filter(Boolean);

  matches.sort((left, right) => left.score - right.score || alphabetical(left.routine, right.routine));
  return matches.map(({ routine }) => routine);
}
