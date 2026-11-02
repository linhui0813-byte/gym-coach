export const SOURCE_EXERCISE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*:[1-9]\d*:[1-9]\d*$/;
export const STANDALONE_EXERCISE_ID = /^spike-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const isExerciseId = id => typeof id === "string" && (SOURCE_EXERCISE_ID.test(id) || STANDALONE_EXERCISE_ID.test(id));
