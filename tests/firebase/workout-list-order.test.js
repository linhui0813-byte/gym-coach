import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { createFirestoreWorkoutStore } from '../../src/firebase-workout-store.js';
const google = { firebase: { sign_in_provider: 'google.com' } };
const workout = { name: 'Saved day', items: [{ exerciseId: 'source:1:1', sets: 3, reps: 8, restSeconds: 60, done: true }] };
const pref = 'users/alice/preferences/workout-order';
let env;
const db = uid => env.authenticatedContext(uid, google).firestore();
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-gym-coach', firestore: { host: '127.0.0.1', port: 9080, rules: await readFile('firestore.rules', 'utf8') } }); });
beforeEach(() => env.clearFirestore());
afterAll(() => env?.cleanup());
async function setup() { const database = db('alice'), store = createFirestoreWorkoutStore(database); for (const id of ['a', 'b']) await store.create('alice', id, { ...workout, name: id }); return { database, store, ref: doc(database, pref) }; }
function watch(store, predicate) {
  let stop;
  const promise = new Promise((resolve, reject) => { const timer = setTimeout(() => { stop?.(); reject(new Error('Workout list timeout')); }, 10000); stop = store.listen('alice', value => { if (predicate(value)) { clearTimeout(timer); resolve(value); } }, error => { clearTimeout(timer); reject(error); }); });
  return { promise, close: () => stop?.() };
}
describe('real private workout-list ordering', () => {
  it('writes only a private preference and preserves snapshot bytes and timestamps', async () => {
    const { database, store, ref } = await setup(), a = doc(database, 'users/alice/workouts/a'), b = doc(database, 'users/alice/workouts/b');
    const before = [(await getDoc(a)).data(), (await getDoc(b)).data()];
    await store.reorderWorkouts('alice', 0, ['b', 'a']);
    expect((await getDoc(ref)).data()).toEqual({ schemaVersion: 1, revision: 1, workoutIds: ['b', 'a'] });
    expect([(await getDoc(a)).data(), (await getDoc(b)).data()]).toEqual(before);
    await store.reorderWorkouts('alice', 0, ['b', 'a']); expect((await getDoc(ref)).data().revision).toBe(1);
  });
  it('delivers order to an independent listener and prepends new workouts', async () => {
    const { store } = await setup(); await store.reorderWorkouts('alice', 0, ['b', 'a']);
    const second = createFirestoreWorkoutStore(db('alice')), listener = watch(second, value => value.orderRevision === 1);
    try { expect((await listener.promise).workouts.map(r => r.id)).toEqual(['b', 'a']); } finally { listener.close(); }
    await store.create('alice', 'new', workout); const added = watch(second, value => value.workouts.length === 3);
    try { expect((await added.promise).workouts.map(r => r.id)).toEqual(['new', 'b', 'a']); } finally { added.close(); }
  });
  it('allows one concurrent winner and rejects stale conflicting revisions', async () => {
    const { store, ref } = await setup(), second = createFirestoreWorkoutStore(db('alice'));
    const result = await Promise.allSettled([store.reorderWorkouts('alice', 0, ['b', 'a']), second.reorderWorkouts('alice', 0, ['a', 'b'])]);
    expect(result.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(result.find(r => r.status === 'rejected').reason.message).toMatch(/changed/i);
    expect((await getDoc(ref)).data().revision).toBe(1);
  });
  it('ignores stale references and never recreates deleted workouts', async () => {
    const { database, store } = await setup(); await store.remove('alice', 'a');
    await store.reorderWorkouts('alice', 0, ['missing', 'b', 'a']);
    const listener = watch(store, value => value.orderRevision === 1);
    try { expect((await listener.promise).workouts.map(r => r.id)).toEqual(['b']); } finally { listener.close(); }
    expect((await getDoc(doc(database, 'users/alice/workouts/a'))).exists()).toBe(false);
  });
  it('enforces Google ownership, exact fields, bounded lists and monotonic revisions', async () => {
    const { ref } = await setup(); const valid = { schemaVersion: 1, revision: 1, workoutIds: ['a', 'b'] };
    for (const database of [db('bob'), env.unauthenticatedContext().firestore(), env.authenticatedContext('alice', { firebase: { sign_in_provider: 'password' } }).firestore()]) {
      await assertFails(getDoc(doc(database, pref))); await assertFails(setDoc(doc(database, pref), valid));
    }
    for (const bad of [{ ...valid, revision: 0 }, { ...valid, schemaVersion: 2 }, { ...valid, extra: true }, { ...valid, workoutIds: ['a', 'a'] }, { ...valid, workoutIds: 'a' }, { ...valid, workoutIds: Array.from({ length: 1001 }, (_, i) => 'w-' + i) }]) await assertFails(setDoc(ref, bad));
    await assertSucceeds(setDoc(ref, valid)); await assertFails(updateDoc(ref, { revision: 1, workoutIds: ['b', 'a'] }));
    await assertSucceeds(updateDoc(ref, { revision: 2, workoutIds: ['b', 'a'] })); await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(db('alice'), 'users/alice/preferences/unrelated'), valid));
  });
  it('isolates malformed owner preference data while keeping valid workouts readable', async () => {
    const { store, ref } = await setup();
    // Rules bound a private list; the strict client validates every ID type.
    await setDoc(ref, { schemaVersion: 1, revision: 1, workoutIds: [42] });
    const listener = watch(store, value => value.orderInvalid);
    try { const result = await listener.promise; expect(result.workouts.map(r => r.id).sort()).toEqual(['a', 'b']); } finally { listener.close(); }
    await expect(store.reorderWorkouts('alice', 1, ['b', 'a'])).rejects.toThrow(/order/i);
    expect((await getDoc(ref)).data().workoutIds).toEqual([42]);
  });
});
