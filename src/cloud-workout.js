import { parseWorkout, serializeWorkout } from "./workout-plan.js";

const CLOUD_ID = /^[a-zA-Z0-9-]{1,128}$/;
const LEGACY_ID = /^[a-zA-Z0-9-]{1,100}$/;
const PAYLOAD_LIMIT = 64000;

export function assertCloudId(id) {
  if (typeof id !== "string" || !CLOUD_ID.test(id)) throw new Error("Invalid saved workout identity.");
  return id;
}

export function cloudImportId(id) {
  if (typeof id !== "string" || !LEGACY_ID.test(id)) throw new Error("Invalid local workout identity.");
  return "import-" + id;
}

function readPayload(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > PAYLOAD_LIMIT) {
    throw new Error("The saved workout is too large or invalid.");
  }
  const workout = parseWorkout(text);
  if (!workout.items.length) throw new Error("Select at least one exercise before saving online.");
  return workout;
}

export function encodeCloudWorkout(workout) {
  const normalized = readPayload(serializeWorkout(workout));
  return { schemaVersion: 1, name: normalized.name, workoutJson: serializeWorkout(normalized) };
}

export function decodeCloudWorkout(id, data) {
  assertCloudId(id);
  if (!data || Object.keys(data).sort().join(",") !== "createdAt,name,schemaVersion,workoutJson" || data.schemaVersion !== 1) {
    throw new Error("The saved workout format is invalid.");
  }
  const workout = readPayload(data.workoutJson);
  const createdAt = data.createdAt?.toMillis?.();
  if (data.name !== workout.name || !Number.isFinite(createdAt) || createdAt < 0) {
    throw new Error("The saved workout metadata is invalid.");
  }
  return { id, workout, createdAt };
}

export function sameCloudWorkout(data, workout) {
  try {
    const encoded = encodeCloudWorkout(workout);
    return data?.schemaVersion === 1 && data.name === encoded.name && data.workoutJson === encoded.workoutJson;
  } catch { return false; }
}
