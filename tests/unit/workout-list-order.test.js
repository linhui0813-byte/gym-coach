import { describe, expect, it } from 'vitest';
import { applySavedWorkoutOrder, decodeWorkoutListOrder, reorderSavedWorkouts } from '../../src/workout-list-order.js';

const records = ['a', 'b', 'c'].map((id, i) => ({ id, createdAt: i, workout: { name: id, items: [{ done: true, sets: i + 1 }] } }));
describe('whole workout list order', () => {
  it('moves complete records without changing contents or the source', () => {
    const before = structuredClone(records);
    expect(reorderSavedWorkouts(records, ['c', 'a', 'b'])).toEqual([records[2], records[0], records[1]]);
    expect(records).toEqual(before);
  });
  it('rejects incomplete, duplicate, unknown and malformed permutations', () => {
    for (const ids of [null, [], ['a'], ['a', 'a', 'b'], ['a', 'b', 'other'], ['a', 'b', 'c', 'd']]) {
      expect(() => reorderSavedWorkouts(records, ids)).toThrow(/order|workout/i);
    }
  });
  it('prepends new workouts and ignores deleted references without losing records', () => {
    expect(applySavedWorkoutOrder(records, ['c', 'deleted', 'a']).map(r => r.id)).toEqual(['b', 'c', 'a']);
    expect(applySavedWorkoutOrder(records, [])).toEqual(records);
    expect(applySavedWorkoutOrder([], ['deleted'])).toEqual([]);
  });
  it('reads absent and valid private preferences', () => {
    expect(decodeWorkoutListOrder(null)).toEqual({ revision: 0, workoutIds: [] });
    expect(decodeWorkoutListOrder({ schemaVersion: 1, revision: 2, workoutIds: ['b', 'a'] })).toEqual({ revision: 2, workoutIds: ['b', 'a'] });
  });
  it('rejects malformed envelopes, unsafe IDs and oversized preferences', () => {
    const valid = { schemaVersion: 1, revision: 1, workoutIds: ['a'] };
    for (const patch of [{ extra: true }, { schemaVersion: 2 }, { revision: 0 }, { revision: 1.5 }, { revision: 2147483648 }, { workoutIds: 'a' }, { workoutIds: ['a', 'a'] }, { workoutIds: [3] }, { workoutIds: ['../a'] }, { workoutIds: ['a'.repeat(129)] }, { workoutIds: Array.from({ length: 1001 }, (_, i) => 'saved-' + i) }]) {
      expect(() => decodeWorkoutListOrder({ ...valid, ...patch })).toThrow(/order/i);
    }
  });
});
