export const WORKOUT_STORAGE_KEY = "gym-coach.workouts.v1";
export const TARGET_LIMITS = { sets: [1, 100], reps: [1, 1000], restSeconds: [0, 3600] };
const ENTRY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*:[1-9]\d*:[1-9]\d*$/;
const SAVED_ID = /^[a-zA-Z0-9-]{1,100}$/;

function exactKeys(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).sort().join(",") === [...keys].sort().join(",");
}

function targetIsValid(field, value) {
  if (!Object.hasOwn(TARGET_LIMITS, field)) return false;
  const limits = TARGET_LIMITS[field];
  return Boolean(limits && (value === null ||
    (Number.isInteger(value) && value >= limits[0] && value <= limits[1])));
}

function validateWorkout(workout, availableIds = null) {
  if (!exactKeys(workout, ["name", "items"]) || typeof workout.name !== "string" ||
    !workout.name.trim() || workout.name.length > 80 || !Array.isArray(workout.items) || workout.items.length > 60) {
    throw new Error("Use a workout name of 1–80 characters and at most 60 exercises.");
  }
  const seen = new Set();
  const items = workout.items.map(item => {
    if (!exactKeys(item, ["exerciseId", "sets", "reps", "restSeconds", "done"]) ||
      typeof item.exerciseId !== "string" || item.exerciseId.length > 300 || !ENTRY_ID.test(item.exerciseId) ||
      seen.has(item.exerciseId) || typeof item.done !== "boolean" ||
      !Object.keys(TARGET_LIMITS).every(field => targetIsValid(field, item[field]))) {
      throw new Error("The workout contains an invalid or repeated exercise or target.");
    }
    if (availableIds && !availableIds.has(item.exerciseId)) {
      throw new Error("An exercise in this workout is unavailable in this library. Nothing was imported.");
    }
    seen.add(item.exerciseId);
    return { exerciseId: item.exerciseId, sets: item.sets, reps: item.reps, restSeconds: item.restSeconds, done: item.done };
  });
  return { name: workout.name.trim(), items };
}

export function createWorkout() {
  return { name: "Today's workout", items: [] };
}

export function reorderWorkout(workout, exerciseIds) {
  const original = validateWorkout(workout);
  if (!Array.isArray(exerciseIds) || exerciseIds.length !== original.items.length || new Set(exerciseIds).size !== exerciseIds.length) {
    throw new Error("The order must include every exercise exactly once.");
  }
  const byId = new Map(original.items.map(item => [item.exerciseId, item]));
  if (exerciseIds.some(id => !byId.has(id))) throw new Error("The order contains an unknown exercise.");
  return { name: original.name, items: exerciseIds.map(id => byId.get(id)) };
}

export function updateWorkout(workout, action) {
  const next = structuredClone(workout);
  const index = next.items.findIndex(item => item.exerciseId === action.exerciseId);
  switch (action.type) {
    case "rename":
      next.name = action.name;
      break;
    case "add":
      if (index < 0) next.items.push({ exerciseId: action.exerciseId, sets: null, reps: null, restSeconds: null, done: false });
      break;
    case "remove":
      if (index >= 0) next.items.splice(index, 1);
      break;
    case "move": {
      if (![1, -1].includes(action.direction)) throw new Error("Move an exercise one place at a time.");
      const destination = index + action.direction;
      if (index >= 0 && destination >= 0 && destination < next.items.length) {
        [next.items[index], next.items[destination]] = [next.items[destination], next.items[index]];
      }
      break;
    }
    case "target":
      if (index < 0 || !targetIsValid(action.field, action.value)) throw new Error("Enter a whole number within the field's range, or leave it blank.");
      next.items[index][action.field] = action.value;
      break;
    case "toggle":
      if (index >= 0) next.items[index].done = !next.items[index].done;
      break;
    case "reset":
      next.items.forEach(item => { item.done = false; });
      break;
    default:
      throw new Error("Unknown workout action.");
  }
  return validateWorkout(next);
}

export function emptyWorkoutState() {
  return { storageVersion: 1, activeId: null, active: createWorkout(), workouts: [] };
}

export function serializeWorkout(workout) {
  return JSON.stringify({ workoutVersion: 1, workout: validateWorkout(workout) }, null, 2);
}

export function parseWorkout(text, availableIds) {
  if (typeof text !== "string" || text.length > 200000) throw new Error("Choose a workout file smaller than 200 KB.");
  let envelope;
  try { envelope = JSON.parse(text); }
  catch { throw new Error("That file is not valid workout JSON."); }
  if (!exactKeys(envelope, ["workoutVersion", "workout"]) || envelope.workoutVersion !== 1) {
    throw new Error("That workout file version is not supported.");
  }
  return validateWorkout(envelope.workout, availableIds);
}

function validateState(value) {
  if (!exactKeys(value, ["storageVersion", "activeId", "active", "workouts"]) || value.storageVersion !== 1 ||
    !Array.isArray(value.workouts) || value.workouts.length > 30) throw new Error("Invalid workout storage.");
  const seen = new Set();
  const workouts = value.workouts.map(saved => {
    if (!exactKeys(saved, ["id", "workout"]) || typeof saved.id !== "string" || !SAVED_ID.test(saved.id) || seen.has(saved.id)) {
      throw new Error("Invalid saved workout identity.");
    }
    seen.add(saved.id);
    return { id: saved.id, workout: validateWorkout(saved.workout) };
  });
  if (value.activeId !== null && !seen.has(value.activeId)) throw new Error("The current saved workout is missing.");
  return { storageVersion: 1, activeId: value.activeId, active: validateWorkout(value.active), workouts };
}

export function loadWorkoutState(storage) {
  try {
    const text = storage.getItem(WORKOUT_STORAGE_KEY);
    return { state: text === null ? emptyWorkoutState() : validateState(JSON.parse(text)), error: null };
  } catch {
    return { state: emptyWorkoutState(), error: "Saved workouts could not be loaded. Existing stored data has been left untouched." };
  }
}

export function persistWorkoutState(storage, state) {
  try {
    storage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(validateState(state)));
    return null;
  } catch {
    return "Your workouts could not be saved in this browser. Keep this page open and try again.";
  }
}
