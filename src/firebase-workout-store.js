import { collection, deleteDoc, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from "firebase/firestore";
import { assertCloudId, decodeCloudWorkout, encodeCloudWorkout, sameCloudWorkout } from "./cloud-workout.js";

function userPath(uid) {
  if (typeof uid !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error("Invalid account identity.");
  return ["users", uid, "workouts"];
}

export function createFirestoreWorkoutStore(db) {
  return {
    async remove(uid, id) {
      await deleteDoc(doc(db, ...userPath(uid), assertCloudId(id)));
    },
    listen(uid, onData, onError) {
      return onSnapshot(query(collection(db, ...userPath(uid)), orderBy("createdAt", "desc")), { includeMetadataChanges: true }, snapshot => {
        // Cache estimates, including pending server timestamps, are not a cloud
        // acknowledgment. Keep the last confirmed records until the server replies.
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        const workouts = [];
        let invalidCount = 0;
        for (const saved of snapshot.docs) {
          try { workouts.push(decodeCloudWorkout(saved.id, saved.data())); }
          catch { invalidCount++; }
        }
        onData({ workouts, invalidCount });
      }, onError);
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
