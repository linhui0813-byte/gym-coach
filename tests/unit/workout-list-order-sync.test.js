import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkoutSync } from '../../src/workout-sync.js';
import { fakeWorkoutAdapter, memoryWorkoutStorage } from '../helpers/fake-workout-adapter.js';

const workout = { name: 'Saved day', items: [{ exerciseId: 'source:1:1', sets: 3, reps: 8, restSeconds: 60, done: true }] };
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
async function setup(options = {}) {
  const adapter = fakeWorkoutAdapter(), storage = memoryWorkoutStorage(), sync = createWorkoutSync({ adapter, storage, ...options });
  adapter.emitAuth({ uid: 'alice' }); await tick();
  for (const id of ['a', 'b', 'c']) await adapter.create('alice', id, { ...workout, name: id });
  return { sync, adapter, storage };
}
const ids = sync => sync.getSnapshot().workouts.map(r => r.id);
afterEach(() => vi.useRealTimers());
describe('whole workout order sync', () => {
  it('persists order without changing snapshots, drafts or local originals', async () => {
    const { sync, adapter, storage } = await setup(); storage.setItem('gym-coach.workouts.v1', 'original');
    const before = structuredClone([...adapter.records.get('alice')]), draft = sync.getSnapshot().draft;
    await sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'a', 'b']);
    expect(ids(sync)).toEqual(['c', 'a', 'b']); expect(sync.getSnapshot().orderRevision).toBe(1);
    expect([...adapter.records.get('alice')]).toEqual(before); expect(sync.getSnapshot().draft).toEqual(draft);
    expect(storage.getItem('gym-coach.workouts.v1')).toBe('original'); sync.dispose();
  });
  it('waits for acknowledgement and blocks competing actions', async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorderWorkouts; let release;
    adapter.reorderWorkouts = async (...args) => { await new Promise(resolve => { release = resolve; }); return reorder(...args); };
    const pending = sync.reorderWorkouts(['a', 'b', 'c'], ['b', 'a', 'c']);
    expect(ids(sync)).toEqual(['a', 'b', 'c']); expect(sync.getSnapshot().phase).toBe('reordering');
    await expect(sync.remove('a')).rejects.toThrow(/wait/i); await expect(sync.save(workout)).rejects.toThrow(/wait/i);
    await expect(sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a'])).rejects.toThrow(/wait/i);
    release(); await pending; expect(ids(sync)).toEqual(['b', 'a', 'c']); sync.dispose();
  });
  it('keeps confirmed order on failure and permits retry', async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorderWorkouts;
    adapter.reorderWorkouts = async () => { throw new Error('Unavailable'); };
    await expect(sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a'])).rejects.toThrow(/order/i);
    expect(ids(sync)).toEqual(['a', 'b', 'c']); adapter.reorderWorkouts = reorder;
    await sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a']); expect(ids(sync)).toEqual(['c', 'b', 'a']); sync.dispose();
  });
  it('reports uncertain timeout and ignores a late account result', async () => {
    vi.useFakeTimers(); const { sync, adapter } = await setup({ saveTimeoutMs: 40 });
    adapter.reorderWorkouts = () => new Promise(() => {});
    const pending = sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a']), rejected = expect(pending).rejects.toThrow(/not confirmed/i);
    await vi.advanceTimersByTimeAsync(41); await rejected; expect(ids(sync)).toEqual(['a', 'b', 'c']);
    let release; adapter.reorderWorkouts = () => new Promise(resolve => { release = resolve; });
    const late = sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a']), changed = expect(late).rejects.toThrow(/account changed/i);
    adapter.emitAuth({ uid: 'bob' }); release({ revision: 1, workoutIds: ['c', 'b', 'a'] }); await changed;
    expect(sync.getSnapshot().user.uid).toBe('bob'); expect(ids(sync)).toEqual([]); sync.dispose();
  });
  it('preserves newer server order and newly received records', async () => {
    const { sync, adapter } = await setup(), reorder = adapter.reorderWorkouts; let release;
    adapter.reorderWorkouts = async (...args) => { const result = await reorder(...args); await new Promise(resolve => { release = resolve; }); return result; };
    const pending = sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'a', 'b']); await tick();
    await reorder('alice', 1, ['b', 'c', 'a']); await adapter.remove('alice', 'a'); await adapter.create('alice', 'new', workout);
    release(); await pending; expect(ids(sync)).toEqual(['new', 'b', 'c']); sync.dispose();
  });
  it('rejects stale membership and invalid permutations before writing', async () => {
    const { sync, adapter } = await setup();
    await expect(sync.reorderWorkouts(['a', 'b', 'c'], ['a'])).rejects.toThrow(/every saved workout/i);
    await adapter.reorderWorkouts('alice', 0, ['c', 'b', 'a']);
    await expect(sync.reorderWorkouts(['a', 'b', 'c'], ['b', 'a', 'c'])).rejects.toThrow(/changed/i);
    expect(ids(sync)).toEqual(['c', 'b', 'a']); sync.dispose();
  });
  it('keeps workouts readable when order is invalid and clears the warning after recovery', async () => {
    const { sync, adapter } = await setup();
    adapter.listeners.find(listener => listener.uid === 'alice').onData({ workouts: [...adapter.records.get('alice').values()], invalidCount: 0, orderInvalid: true });
    expect(ids(sync)).toEqual(['a', 'b', 'c']); expect(sync.getSnapshot().orderRevision).toBeNull();
    expect(sync.getSnapshot().phase).toBe('error');
    await expect(sync.reorderWorkouts(['a', 'b', 'c'], ['c', 'b', 'a'])).rejects.toThrow(/connection/i);
    adapter.publish('alice'); expect(sync.getSnapshot().warning).toBe(''); expect(sync.getSnapshot().phase).toBe('ready'); sync.dispose();
  });
});
