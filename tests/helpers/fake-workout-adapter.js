// Network-boundary substitute for controller/DOM timing tests. The real path
// is exercised by tests/firebase/google-auth-sync.test.js and workout-store.test.js.
import { reorderWorkout } from "../../src/workout-plan.js";
import { applySavedWorkoutOrder, decodeWorkoutListOrder } from '../../src/workout-list-order.js';
export function fakeWorkoutAdapter() {
  let authCallback = () => {};
  const listeners = [];
  const records = new Map();
  const orders = new Map();
  const publish = uid => listeners.filter(x => x.uid === uid && x.active).forEach(x => {
    const order = orders.get(uid) ?? { revision: 0, workoutIds: [] };
    x.onData({ workouts: applySavedWorkoutOrder([...(records.get(uid)?.values() ?? [])], order.workoutIds), invalidCount: 0, orderRevision: order.revision, workoutOrder: order.workoutIds });
  });
  const adapter = {
    records, orders, listeners, publish,
    subscribeAuth(callback) { authCallback = callback; return () => { authCallback = () => {}; }; },
    emitAuth(user) { authCallback(user); },
    listen(uid, onData, onError) { const item = { uid, onData, onError, active: true }; listeners.push(item); queueMicrotask(() => { if (item.active) publish(uid); }); return () => { item.active = false; }; },
    async signIn() { const user = { uid: "alice", displayName: "Alice", email: "alice@example.test" }; authCallback(user); return { user }; },
    async signOut() { authCallback(null); },
    async remove(uid, id) { records.get(uid)?.delete(id); publish(uid); },
    async reorderWorkouts(uid, expectedRevision, workoutIds) {
      const current = orders.get(uid) ?? { revision: 0, workoutIds: [] };
      if (JSON.stringify(current.workoutIds) === JSON.stringify(workoutIds)) return structuredClone(current);
      if (current.revision !== expectedRevision) throw Object.assign(new Error('The workout order changed on another device.'), { code: 'workout/order-conflict' });
      const next = decodeWorkoutListOrder({ schemaVersion: 1, revision: current.revision + 1, workoutIds });
      orders.set(uid, next); publish(uid); return structuredClone(next);
    },
    async reorder(uid, id, expectedIds, nextIds) {
      const saved = records.get(uid)?.get(id);
      if (!saved) throw new Error("This workout is no longer available.");
      const current = saved.workout.items.map(item => item.exerciseId);
      const same = ids => JSON.stringify(current) === JSON.stringify(ids);
      if (!same(expectedIds) && !same(nextIds)) throw Object.assign(new Error("The order changed on another device. Review the latest order and try again."), { code: "workout/order-conflict" });
      saved.workout = reorderWorkout(saved.workout, nextIds); publish(uid);
      return { id, workout: structuredClone(saved.workout) };
    },
    async create(uid, id, workout) {
      if (!records.has(uid)) records.set(uid, new Map());
      const previous = records.get(uid).has(id);
      if (!previous) records.get(uid).set(id, { id, workout: structuredClone(workout), createdAt: 1 });
      publish(uid);
      return { id, created: !previous };
    }
  };
  return adapter;
}

export function memoryWorkoutStorage() {
  const values = new Map();
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
