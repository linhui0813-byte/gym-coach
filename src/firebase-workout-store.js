import { collection, deleteDoc, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from "firebase/firestore";
import { assertCloudId, decodeCloudWorkout, encodeCloudWorkout, sameCloudWorkout } from "./cloud-workout.js";
import { parseWorkout, reorderWorkout } from "./workout-plan.js";
import { applySavedWorkoutOrder, decodeWorkoutListOrder } from './workout-list-order.js';

function userPath(uid) {
  if (typeof uid !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error("Invalid account identity.");
  return ["users", uid, "workouts"];
}

export function createFirestoreWorkoutStore(db) {
  const orderRef = uid => { userPath(uid); return doc(db, 'users', uid, 'preferences', 'workout-order'); };
  return {
    async reorderWorkouts(uid, expectedRevision, workoutIds) {
      const prepared = decodeWorkoutListOrder({ schemaVersion: 1, revision: 1, workoutIds }).workoutIds;
      if (!Number.isInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2147483647) throw new Error('The workout order revision is invalid.');
      const ref = orderRef(uid);
      return runTransaction(db, async transaction => {
        const previous = await transaction.get(ref);
        const current = decodeWorkoutListOrder(previous.exists() ? previous.data() : null);
        if (JSON.stringify(current.workoutIds) === JSON.stringify(prepared)) return current;
        if (current.revision !== expectedRevision) throw Object.assign(new Error('The workout order changed on another device. Review the latest order and try again.'), { code: 'workout/order-conflict' });
        const next = { schemaVersion: 1, revision: current.revision + 1, workoutIds: prepared };
        decodeWorkoutListOrder(next); transaction.set(ref, next);
        return { revision: next.revision, workoutIds: prepared };
      }, { maxAttempts: 3 });
    },
    async reorder(uid, id, expectedIds, nextIds) {
      const ref = doc(db, ...userPath(uid), assertCloudId(id));
      return runTransaction(db, async transaction => {
        const previous = await transaction.get(ref);
        if (!previous.exists()) throw new Error("This workout is no longer available.");
        const data = previous.data(), saved = decodeCloudWorkout(id, data);
        const next = reorderWorkout(saved.workout, nextIds);
        const currentIds = saved.workout.items.map(item => item.exerciseId);
        const same = order => JSON.stringify(order) === JSON.stringify(currentIds);
        if (same(nextIds)) return { id, workout: saved.workout };
        if (!same(expectedIds)) throw Object.assign(new Error("The order changed on another device. Review the latest order and try again."), { code: "workout/order-conflict" });
        const original = parseWorkout(data.workoutJson).items.map(item => item.exerciseId);
        transaction.update(ref, { exerciseOrder: nextIds.map(exerciseId => original.indexOf(exerciseId)) });
        return { id, workout: next };
      }, { maxAttempts: 3 });
    },
    async remove(uid, id) {
      await deleteDoc(doc(db, ...userPath(uid), assertCloudId(id)));
    },
    listen(uid, onData, onError) {
      let records = null, order = null, orderReady = false, orderInvalid = false, stopped = false;
      const publish = () => {
        if (stopped || !records || !orderReady) return;
        const workoutOrder = order?.workoutIds ?? [];
        onData({ ...records, workouts: applySavedWorkoutOrder(records.workouts, workoutOrder), workoutOrder, orderRevision: order?.revision ?? 0, orderInvalid });
      };
      const stopRecords = onSnapshot(query(collection(db, ...userPath(uid)), orderBy("createdAt", "desc")), { includeMetadataChanges: true }, snapshot => {
        // Cache estimates, including pending server timestamps, are not a cloud
        // acknowledgment. Keep the last confirmed records until the server replies.
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const workouts = [];
        let invalidCount = 0;
        for (const saved of snapshot.docs) {
          try { workouts.push(decodeCloudWorkout(saved.id, saved.data())); }
          catch { invalidCount++; }
        }
        records = { workouts, invalidCount }; publish();
      }, error => { if (!stopped) onError(error); });
      const stopOrder = onSnapshot(orderRef(uid), { includeMetadataChanges: true }, snapshot => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        try { order = decodeWorkoutListOrder(snapshot.exists() ? snapshot.data() : null); orderInvalid = false; }
        catch { order = null; orderInvalid = true; }
        orderReady = true; publish();
      }, () => { order = null; orderInvalid = true; orderReady = true; publish(); });
      return () => { stopped = true; stopRecords(); stopOrder(); };
    },
    async create(uid, id, workout, { skipExisting = false } = {}) {
      const ref = doc(db, ...userPath(uid), assertCloudId(id));
      const encoded = encodeCloudWorkout(workout);
      return runTransaction(db, async transaction => {
        const previous = await transaction.get(ref);
        if (previous.exists()) {
          if (!skipExisting && !sameCloudWorkout(previous.data(), workout)) {
            throw new Error("A different workout already uses this identity. Nothing was replaced.");
          }
          return { id, created: false };
        }
        transaction.set(ref, { ...encoded, createdAt: serverTimestamp() });
        return { id, created: true };
      }, { maxAttempts: 3 });
    }
  };
}
