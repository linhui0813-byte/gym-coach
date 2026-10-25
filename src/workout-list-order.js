export const MAX_SAVED_WORKOUT_ORDER = 1000;
const ID = /^[a-zA-Z0-9-]{1,128}$/;
function validIds(ids) {
  if (!Array.isArray(ids) || ids.length > MAX_SAVED_WORKOUT_ORDER || new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !ID.test(id))) {
    throw new Error('The workout order is invalid or contains more than 1000 workouts.');
  }
}
export function reorderSavedWorkouts(records, ids) {
  validIds(ids);
  if (!Array.isArray(records)) throw new Error('The saved workout list is invalid.');
  const byId = new Map(records.map(record => [record.id, record]));
  if (byId.size !== records.length || ids.length !== records.length || ids.some(id => !byId.has(id))) {
    throw new Error('The order must include every saved workout exactly once.');
  }
  return ids.map(id => byId.get(id));
}
export function applySavedWorkoutOrder(records, ids) {
  validIds(ids);
  const byId = new Map(records.map(record => [record.id, record]));
  const known = new Set(ids);
  return [...records.filter(record => !known.has(record.id)), ...ids.filter(id => byId.has(id)).map(id => byId.get(id))];
}
export function decodeWorkoutListOrder(data) {
  if (data == null) return { revision: 0, workoutIds: [] };
  if (typeof data !== 'object' || Array.isArray(data) || Object.keys(data).sort().join(',') !== 'revision,schemaVersion,workoutIds' ||
      data.schemaVersion !== 1 || !Number.isInteger(data.revision) || data.revision < 1 || data.revision > 2147483647) {
    throw new Error('The saved workout order is invalid.');
  }
  validIds(data.workoutIds);
  return { revision: data.revision, workoutIds: [...data.workoutIds] };
}
