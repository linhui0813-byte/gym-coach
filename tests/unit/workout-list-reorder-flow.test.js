// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountWorkoutWorkspace } from '../../src/workout-workspace.js';
import { createWorkoutSync } from '../../src/workout-sync.js';
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from '../../src/workout-plan.js';
import { fakeWorkoutAdapter } from '../helpers/fake-workout-adapter.js';
import { routineFixture } from '../helpers/routine-fixtures.js';
const routine = routineFixture({ id: 'source', status: 'published' });
const first = routine.blocks[0].exercises[0];
routine.blocks[0].exercises = [first, { ...structuredClone(first), order: 2, name: 'Second movement' }];
const workout = { name: 'A', items: [1, 2].map(n => ({ exerciseId: `source:1:${n}`, sets: n, reps: 8, restSeconds: 60, done: n === 1 })) };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });
afterEach(() => vi.restoreAllMocks());
async function setup(cloud = false) {
  const state = emptyWorkoutState(); state.active = { ...workout, name: 'Unfinished selection' };
  state.workouts = ['a', 'b', 'c'].map(id => ({ id, workout: { ...structuredClone(workout), name: id.toUpperCase() } }));
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(state));
  const adapter = cloud ? fakeWorkoutAdapter() : null, sync = createWorkoutSync({ adapter, storage: localStorage });
  if (adapter) { adapter.emitAuth({ uid: 'alice' }); await flush(); for (const saved of state.workouts) await adapter.create('alice', saved.id, saved.workout); }
  const root = document.createElement('section'); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, [routine], { storage: localStorage, sync }); workspace.show('workouts');
  root.querySelector('[data-saved-workout="a"]').open = true;
  return { root, workspace, sync, adapter };
}
const list = root => root.querySelector('.saved-workouts-list');
const order = root => [...list(root).children].map(row => row.dataset.savedWorkoutShell);
const handle = (root, id = 'a') => root.querySelector(`[data-saved-workout-shell="${id}"] [data-workout-reorder-handle]`);
const key = (node, key) => node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
function pointer(node, type, x = 20, y = 120) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } }); node.dispatchEvent(event);
}
function geometry(root) {
  const current = list(root);
  vi.spyOn(current, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, right: 400, top: 100, bottom: 400, width: 400, height: 300 }));
  [...current.children].forEach(row => vi.spyOn(row, 'getBoundingClientRect').mockImplementation(() => { const top = 100 + [...current.children].indexOf(row) * 100; return { left: 0, right: 400, top, bottom: top + 100, width: 400, height: 100 }; }));
}
describe('whole workout card reordering', () => {
  it('moves whole workouts with keys, persists after reload and retains contents and expanded state', async () => {
    const { root, workspace, sync } = await setup(), before = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    key(handle(root), 'ArrowDown'); await flush(); expect(order(root)).toEqual(['b', 'a', 'c']);
    const saved = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(saved.active).toEqual(before.active); expect(saved.workouts).toEqual([before.workouts[1], before.workouts[0], before.workouts[2]]);
    expect(root.querySelector('[data-saved-workout="a"]').open).toBe(true); expect(root.querySelector('[data-saved-workout="b"]').open).toBe(false);
    expect(document.activeElement).toBe(handle(root)); workspace.show('workouts'); expect(order(root)).toEqual(['b', 'a', 'c']); sync.dispose();
  });
  it('floats a complete expanded workout and saves only after a valid drop', async () => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); geometry(root);
    pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, 350);
    const ghost = document.querySelector('.workout-drag-preview'); expect(ghost.querySelector('[data-saved-name]').textContent).toBe('A');
    expect(ghost.querySelector('details').open).toBe(true); expect(ghost.inert || ghost.hasAttribute('inert')).toBe(true);
    expect(ghost.querySelectorAll('[data-saved-workout],[data-saved-exercise]')).toHaveLength(0);
    expect(root.querySelectorAll('.saved-workout--dragging')).toHaveLength(1); expect(order(root)).toEqual(['b', 'c', 'a']);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); pointer(window, 'pointerup', 20, 350); await flush();
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)).workouts.map(r => r.id)).toEqual(['b', 'c', 'a']);
    expect(document.querySelector('.workout-drag-preview')).toBeNull(); sync.dispose();
  });
  it.each(['Escape', 'pointercancel', 'blur'])('cancels whole-card movement with %s', async reason => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); geometry(root);
    pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, 350);
    if (reason === 'Escape') key(window, 'Escape'); else if (reason === 'blur') window.dispatchEvent(new Event('blur')); else pointer(window, 'pointercancel');
    expect(order(root)).toEqual(['a', 'b', 'c']); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    expect(document.querySelector('.workout-drag-preview')).toBeNull(); sync.dispose();
  });
  it('keeps nested exercise controls independent and offers click move buttons', async () => {
    const { root, sync } = await setup();
    key(root.querySelector('[data-saved-workout="a"] [data-reorder-handle]'), 'ArrowDown'); await flush();
    expect(order(root)).toEqual(['a', 'b', 'c']); handle(root).click();
    expect(root.querySelector('[data-saved-workout="a"]').open).toBe(true);
    const controls = handle(root).parentElement;
    expect(controls.querySelector('[data-workout-reorder-step="-1"]').disabled).toBe(true);
    controls.querySelector('[data-workout-reorder-step="1"]').click(); await flush(); expect(order(root)).toEqual(['b', 'a', 'c']);
    expect([...root.querySelectorAll('[data-saved-workout="a"] [data-saved-exercise]')].map(r => r.dataset.savedExercise)).toEqual(['source:1:2', 'source:1:1']); sync.dispose();
  });
  it('retains confirmed order after storage failure and permits retry', async () => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const failure = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Full'); });
    key(handle(root), 'ArrowDown'); await flush(); expect(order(root)).toEqual(['a', 'b', 'c']);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(root.querySelector('[data-workspace-message]').textContent).toMatch(/could not be saved/i);
    failure.mockRestore(); key(handle(root), 'ArrowDown'); await flush(); expect(order(root)).toEqual(['b', 'a', 'c']); sync.dispose();
  });
  it('waits for cloud acknowledgement, blocks nested actions and preserves local originals', async () => {
    const { root, sync, adapter } = await setup(true), before = localStorage.getItem(WORKOUT_STORAGE_KEY), reorder = adapter.reorderWorkouts; let release;
    adapter.reorderWorkouts = async (...args) => { await new Promise(resolve => { release = resolve; }); return reorder(...args); };
    key(handle(root), 'ArrowDown'); expect(handle(root).disabled).toBe(true);
    expect(root.querySelector('[data-saved-workout="a"] [data-reorder-handle]').disabled).toBe(true); expect(root.querySelector('[data-delete-workout="a"]').disabled).toBe(true);
    release(); await flush(); expect(order(root)).toEqual(['b', 'a', 'c']); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it('cancels an active workout drag when the account changes', async () => {
    const { root, sync, adapter } = await setup(true); geometry(root);
    pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, 350); adapter.emitAuth({ uid: 'bob' }); await flush(); pointer(window, 'pointerup', 20, 350);
    expect(root.querySelectorAll('[data-saved-workout-shell]')).toHaveLength(0); expect(document.querySelector('.workout-drag-preview')).toBeNull();
    expect(adapter.orders.has('alice')).toBe(false); sync.dispose();
  });
  it('does not overwrite a different list saved in another tab', async () => {
    const { root, sync } = await setup(); geometry(root); pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, 350);
    const latest = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)); latest.workouts.reverse(); localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(latest));
    pointer(window, 'pointerup', 20, 350); await flush(); expect(order(root)).toEqual(['c', 'b', 'a']); expect(root.querySelector('[data-workspace-message]').textContent).toMatch(/changed|latest/i); sync.dispose();
  });
});
