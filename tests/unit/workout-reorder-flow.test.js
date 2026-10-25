// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountWorkoutWorkspace } from "../../src/workout-workspace.js";
import { createWorkoutSync } from "../../src/workout-sync.js";
import { emptyWorkoutState, WORKOUT_STORAGE_KEY } from "../../src/workout-plan.js";
import { fakeWorkoutAdapter } from "../helpers/fake-workout-adapter.js";
const ids = [1, 2, 3].map(n => `one:1:${n}`);
const workout = { name: "My order", items: ids.map((exerciseId, n) => ({ exerciseId, sets: n + 1, reps: 8, restSeconds: 60, done: n === 0 })) };
const routines = [{ id: "one", title: "Source", status: "published", contentAuthority: { mode: "source_evidenced" }, source: { videoId: "abcdefghijk" }, blocks: [{ order: 1, exercises: ["Squat", "Row", "Press"].map((name, n) => ({ order: n + 1, name, aliases: [], prescription: { mode: "source_only", sets: null, value: null, unit: null, perSide: false }, restAfterSeconds: null, notes: null })) }] }];
routines[0].blocks[0].exercises[0].demonstrationImage = { src: "/media/exercises/one/1-1.png", alt: "Squat demonstration" };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(() => { document.body.replaceChildren(); localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
async function setup(cloud = false) {
  const state = emptyWorkoutState(); state.active = { ...workout, name: "Unfinished selection" };
  state.workouts = [{ id: "saved", workout }, { id: "keep", workout: { name: "Keep", items: [workout.items[0]] } }];
  localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(state));
  const adapter = cloud ? fakeWorkoutAdapter() : null, sync = createWorkoutSync({ adapter, storage: localStorage });
  if (adapter) { adapter.emitAuth({ uid: "alice" }); await flush(); await adapter.create("alice", "saved", workout); }
  const root = document.createElement("section"); document.body.append(root);
  const workspace = mountWorkoutWorkspace(root, routines, { storage: localStorage, sync }); workspace.show("workouts");
  root.querySelector('[data-saved-workout="saved"]').open = true;
  return { root, workspace, adapter, sync };
}
const list = root => root.querySelector('[data-saved-workout="saved"] ol');
const order = root => [...list(root).children].map(row => row.dataset.savedExercise);
const handle = (root, id = ids[0]) => list(root).querySelector(`[data-saved-exercise="${id}"] [data-reorder-handle]`);
function key(node, value) { node.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true })); }
function pointer(node, type, x = 20, y = 150, pointerId = 1) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: "mouse" }, isPrimary: { value: true } }); node.dispatchEvent(event);
}
function geometry(root) {
  const current = list(root);
  vi.spyOn(current, "getBoundingClientRect").mockImplementation(() => ({ left: 0, right: 300, top: 100, bottom: 400, width: 300, height: 300 }));
  [...current.children].forEach(row => vi.spyOn(row, "getBoundingClientRect").mockImplementation(() => { const top = 100 + [...current.children].indexOf(row) * 100; return { left: 0, right: 300, top, bottom: top + 100, width: 300, height: 100 }; }));
}

function scrollingLayout() {
  vi.stubGlobal('scrollX', 12); vi.stubGlobal('scrollY', 720);
  vi.spyOn(window, 'scrollTo').mockImplementation(({ left, top }) => {
    window.scrollX = left; window.scrollY = top;
  });
  const append = Element.prototype.append;
  // Chromium can move the viewport as connected rows are appended in sequence.
  // Native Ego checks exercise this real layout boundary at desktop and 390px.
  vi.spyOn(Element.prototype, 'append').mockImplementation(function (...nodes) {
    const rearranging = this.matches('.saved-exercise-list') && nodes.some(node => node.parentNode === this);
    const result = append.apply(this, nodes);
    if (rearranging) window.scrollY = Math.max(0, window.scrollY - 180);
    return result;
  });
}

describe("My Workouts exercise ordering", () => {
  it("moves with keyboard arrows, persists after reload, and preserves targets, other workouts and the selection", async () => {
    const { root, workspace, sync } = await setup(), before = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    key(handle(root), "ArrowDown"); await flush();
    expect(order(root)).toEqual([ids[1], ids[0], ids[2]]);
    const saved = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY));
    expect(saved.workouts[0].workout.items).toEqual([workout.items[1], workout.items[0], workout.items[2]]);
    expect(saved.active).toEqual(before.active); expect(saved.workouts[1]).toEqual(before.workouts[1]);
    expect(document.activeElement).toBe(handle(root));
    workspace.show("workouts"); expect(order(root)).toEqual([ids[1], ids[0], ids[2]]); sync.dispose();
  });
  it("offers click-accessible Move up and Move down alternatives with correct end boundaries", async () => {
    const { root, sync } = await setup(); handle(root).click();
    const row = handle(root).closest("li"); expect(row.querySelector('[data-reorder-step="-1"]').disabled).toBe(true);
    row.querySelector('[data-reorder-step="1"]').click(); await flush(); expect(order(root)).toEqual([ids[1], ids[0], ids[2]]);
    const before = localStorage.getItem(WORKOUT_STORAGE_KEY); key(handle(root, ids[1]), "ArrowUp"); await flush();
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it.each([-1, 1])('keeps the viewport when clicking the %s move arrow', async direction => {
    const { root, sync } = await setup(); scrollingLayout();
    handle(root, ids[1]).click();
    handle(root, ids[1]).closest('li').querySelector(`[data-reorder-step="${direction}"]`).click();
    expect(window.scrollY).toBe(720); expect(window.scrollX).toBe(12);
    await flush();
    expect(order(root)).toEqual(direction < 0 ? [ids[1], ids[0], ids[2]] : [ids[0], ids[2], ids[1]]);
    expect(window.scrollY).toBe(720); expect(window.scrollX).toBe(12);
    expect(document.activeElement).toBe(handle(root, ids[1])); sync.dispose();
  });
  it.each([false, true])('keeps a newer reading position after a delayed cloud save, failure=%s', async failure => {
    const { root, sync, adapter } = await setup(true), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const reorder = adapter.reorder; let settle;
    adapter.reorder = async (...args) => {
      await new Promise((resolve, reject) => { settle = () => failure ? reject(new Error('Unavailable')) : resolve(); });
      return reorder(...args);
    };
    scrollingLayout(); handle(root, ids[1]).click();
    handle(root, ids[1]).closest('li').querySelector('[data-reorder-step="1"]').click();
    expect(window.scrollY).toBe(720);
    window.scrollY = 900; settle(); await flush();
    expect(window.scrollY).toBe(900); expect(window.scrollX).toBe(12);
    expect(order(root)).toEqual(failure ? ids : [ids[0], ids[2], ids[1]]);
    expect(document.activeElement).toBe(handle(root, ids[1]));
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it("drags only within the selected workout and persists the complete new order", async () => {
    const { root, sync } = await setup(); geometry(root);
    pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350);
    expect(order(root)).toEqual([ids[1], ids[2], ids[0]]);
    pointer(window, "pointerup", 20, 350); await flush();
    expect(JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)).workouts[0].workout.items.map(i => i.exerciseId)).toEqual([ids[1], ids[2], ids[0]]);
    expect(root.querySelectorAll('[data-saved-workout="keep"] [data-saved-exercise]')).toHaveLength(1); sync.dispose();
  });
  it("floats the complete card under its grab point and keeps a source-sized drop slot", async () => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); geometry(root);
    pointer(handle(root), 'pointerdown', 20, 150); pointer(window, 'pointermove', 35, 180);
    const ghost = document.querySelector('.exercise-drag-preview');
    expect(ghost.querySelector('h3')?.textContent).toBe('Squat');
    expect(ghost.querySelector('img')?.getAttribute('src')).toBe('/media/exercises/one/1-1.png');
    expect(ghost.style.width).toBe('300px'); expect(ghost.style.height).toBe('100px');
    expect(ghost.style.transform).toContain('translate3d(15px, 130px, 0)');
    expect(ghost.getAttribute('aria-hidden')).toBe('true'); expect(ghost.hasAttribute('inert')).toBe(true);
    expect(ghost.hasAttribute('data-saved-exercise')).toBe(false);
    expect(list(root).querySelector('.saved-exercise--dragging').getBoundingClientRect().height).toBe(100);
    pointer(window, 'pointermove', 45, 210);
    expect(document.querySelectorAll('.exercise-drag-preview')).toHaveLength(1);
    expect(ghost.style.transform).toContain('translate3d(25px, 160px, 0)');
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
    pointer(window, 'pointercancel'); expect(document.querySelector('.exercise-drag-preview')).toBeNull(); sync.dispose();
  });
  it.each([false, true])('slides surrounding cards unless reduced motion is %s', async reduce => {
    const { root, sync } = await setup(); geometry(root);
    const animations = [];
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value(frames, options) {
      const animation = { cancel: vi.fn(), finished: Promise.resolve() };
      animations.push({ row: this.dataset.savedExercise, frames, options }); return animation;
    } });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: reduce }) });
    try {
      pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, 350);
      expect(order(root)).toEqual([ids[1], ids[2], ids[0]]);
      if (reduce) expect(animations).toHaveLength(0);
      else {
        expect(animations.map(a => a.row).sort()).toEqual([ids[1], ids[2]]);
        expect(animations.every(a => a.options.duration > 0 && a.options.duration <= 220)).toBe(true);
      }
      pointer(window, 'pointercancel'); expect(order(root)).toEqual(ids);
    } finally { delete Element.prototype.animate; delete window.matchMedia; sync.dispose(); }
  });
  for (const cancel of ["Escape", "pointercancel", "outside", "blur"]) {
    it(`cancels with ${cancel} without writing or retaining a temporary order`, async () => {
      const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); geometry(root);
      pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350);
      if (cancel === "Escape") key(window, "Escape");
      else if (cancel === "blur") window.dispatchEvent(new Event("blur"));
      else pointer(window, cancel === "outside" ? "pointerup" : "pointercancel", cancel === "outside" ? 500 : 20, 350);
      await flush(); expect(order(root)).toEqual(ids); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before);
      expect(document.querySelector(".exercise-drag-preview")).toBeNull(); sync.dispose();
    });
  }
  it("keeps the confirmed order on storage failure and permits retry", async () => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY);
    const failure = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Full"); });
    key(handle(root), "ArrowDown"); await flush(); expect(order(root)).toEqual(ids);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); expect(root.querySelector("[data-workspace-message]").textContent).toMatch(/could not be saved/i);
    failure.mockRestore(); key(handle(root), "ArrowDown"); await flush(); expect(order(root)).toEqual([ids[1], ids[0], ids[2]]); sync.dispose();
  });
  it("does not overwrite a different order saved in another tab", async () => {
    const { root, sync } = await setup(); geometry(root); pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350);
    const latest = JSON.parse(localStorage.getItem(WORKOUT_STORAGE_KEY)); latest.workouts[0].workout.items.reverse(); localStorage.setItem(WORKOUT_STORAGE_KEY, JSON.stringify(latest));
    pointer(window, "pointerup", 20, 350); await flush(); expect(order(root)).toEqual([...ids].reverse());
    expect(root.querySelector("[data-workspace-message]").textContent).toMatch(/changed|latest/i); sync.dispose();
  });
  it("waits for the cloud acknowledgement, blocks duplicate actions and keeps local originals", async () => {
    const { root, sync, adapter } = await setup(true), before = localStorage.getItem(WORKOUT_STORAGE_KEY), reorder = adapter.reorder; let release;
    adapter.reorder = async (...args) => { await new Promise(resolve => { release = resolve; }); return reorder(...args); };
    key(handle(root), "ArrowDown"); expect(handle(root).disabled).toBe(true); expect(root.querySelector('[data-delete-workout="saved"]').disabled).toBe(true);
    expect(adapter.records.get("alice").get("saved").workout.items.map(i => i.exerciseId)).toEqual(ids);
    release(); await flush(); expect(order(root)).toEqual([ids[1], ids[0], ids[2]]); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it("cancels a drag on account changes and ignores its later pointer-up", async () => {
    const { root, sync, adapter } = await setup(true); geometry(root);
    pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350); adapter.emitAuth({ uid: "bob" }); await flush(); pointer(window, "pointerup", 20, 350); await flush();
    expect(root.querySelector('[data-saved-workout="saved"]')).toBeNull(); expect(adapter.records.get("alice").get("saved").workout.items.map(i => i.exerciseId)).toEqual(ids);
    expect(document.querySelector(".exercise-drag-preview")).toBeNull(); sync.dispose();
  });
  it("does not start reordering from image/content areas, disabled grips, or unrelated pointers", async () => {
    const { root, sync } = await setup(), before = localStorage.getItem(WORKOUT_STORAGE_KEY); geometry(root);
    pointer(list(root).querySelector('h3'), "pointerdown"); pointer(window, "pointermove", 20, 350); pointer(window, "pointerup", 20, 350);
    const disabled = root.querySelector('[data-saved-workout="keep"] [data-reorder-handle]'); expect(disabled.disabled).toBe(true);
    pointer(disabled, "pointerdown"); pointer(window, "pointermove", 20, 350); pointer(window, "pointerup", 20, 350);
    pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350, 2); pointer(window, "pointerup", 20, 350, 2);
    expect(order(root)).toEqual(ids); pointer(window, "pointercancel"); await flush(); expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it("continues edge scrolling without rendering frames and stops immediately on cancel", async () => {
    const { root, sync } = await setup(); geometry(root); vi.useFakeTimers();
    vi.spyOn(globalThis, 'requestAnimationFrame').mockReturnValue(1);
    let scroll = 0; vi.spyOn(window, 'scrollBy').mockImplementation((_x, delta) => { scroll += delta; });
    pointer(handle(root), 'pointerdown'); pointer(window, 'pointermove', 20, window.innerHeight - 1);
    await vi.advanceTimersByTimeAsync(100);
    expect(scroll).toBeGreaterThan(50); expect(order(root)).toEqual([ids[1], ids[2], ids[0]]);
    pointer(window, 'pointercancel'); const stopped = scroll;
    await vi.advanceTimersByTimeAsync(100); expect(scroll).toBe(stopped); expect(order(root)).toEqual(ids); sync.dispose();
  });
  it("retains a failed cloud order and permits retry without changing browser originals", async () => {
    const { root, sync, adapter } = await setup(true), before = localStorage.getItem(WORKOUT_STORAGE_KEY), reorder = adapter.reorder;
    adapter.reorder = async () => { throw new Error("Unavailable"); };
    key(handle(root), "ArrowDown"); await flush(); expect(order(root)).toEqual(ids); expect(handle(root).disabled).toBe(false);
    expect(root.querySelector('[data-workspace-message]').textContent).toMatch(/could not be saved/i);
    adapter.reorder = reorder; key(handle(root), "ArrowDown"); await flush(); expect(order(root)).toEqual([ids[1], ids[0], ids[2]]);
    expect(localStorage.getItem(WORKOUT_STORAGE_KEY)).toBe(before); sync.dispose();
  });
  it("shows the latest confirmed cloud order when a drag becomes stale", async () => {
    const { root, sync, adapter } = await setup(true); geometry(root);
    pointer(handle(root), "pointerdown"); pointer(window, "pointermove", 20, 350);
    const latest = [...ids].reverse(); await adapter.reorder("alice", "saved", ids, latest);
    pointer(window, "pointerup", 20, 350); await flush(); expect(order(root)).toEqual(latest);
    expect(root.querySelector('[data-workspace-message]').textContent).toMatch(/changed|latest/i); sync.dispose();
  });
  it("ignores a pending cloud result after account switching", async () => {
    const { root, sync, adapter } = await setup(true); let release;
    adapter.reorder = () => new Promise(resolve => { release = resolve; });
    key(handle(root), "ArrowDown"); adapter.emitAuth({ uid: "bob" }); await flush(); release({ id: "saved", workout }); await flush();
    expect(root.querySelector('[data-saved-workout="saved"]')).toBeNull(); expect(root.querySelector('[data-workspace-message]').textContent).not.toMatch(/saved/i); sync.dispose();
  });
});
