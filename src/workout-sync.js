import { createWorkout, parseWorkout, reorderWorkout, serializeWorkout } from "./workout-plan.js";
import { assertCloudId, cloudImportId, encodeCloudWorkout } from "./cloud-workout.js";
import { applySavedWorkoutOrder, reorderSavedWorkouts } from './workout-list-order.js';

export function cloudDraftKey(uid) {
  if (typeof uid !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) throw new Error("Invalid account identity.");
  return "gym-coach.cloud-draft.v1." + uid;
}
const normalized = workout => parseWorkout(serializeWorkout(workout));
const identical = (a, b) => serializeWorkout(a) === serializeWorkout(b);
const ORDER_WARNING = 'Your workout order could not be loaded. Retry the connection before reordering workouts.';

function bounded(promise, milliseconds, message = "Saving is taking too long. Your selection is kept. Retry when connected.") {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error(message), { code: "workout/timeout" })), milliseconds);
    Promise.resolve(promise).then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

function signInError(error) {
  if (error?.code === "auth/account-changed") return new Error("The Google account changed during sign-in. Your selection is kept. Please try again.");
  if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(error?.code)) return new Error("Google sign-in was canceled. Your selection is kept.");
  if (error?.code === "auth/popup-blocked") return new Error("Your browser blocked Google sign-in. Allow the sign-in window and try again.");
  return new Error("Google sign-in could not finish. Your selection is kept. Please try again.");
}

export function createWorkoutSync({ adapter = null, storage, makeId = () => crypto.randomUUID(), saveTimeoutMs = 15000, unavailableReason = "" } = {}) {
  const listeners = new Set();
  let generation = 0, disposed = false, stopCloud = () => {}, stopAuth = () => {}, busy = null, login = null, writable = true;
  const state = { configured: Boolean(adapter), user: null, phase: adapter ? "checking" : "unconfigured", workouts: [], workoutOrder: [], orderRevision: 0, draft: createWorkout(), pending: null, error: "", warning: unavailableReason, lastSavedId: null, importResult: null };
  const snapshot = () => structuredClone(state);
  const publish = () => { if (!disposed) listeners.forEach(callback => callback(snapshot())); };
  const current = (uid, token) => !disposed && generation === token && state.user?.uid === uid;
  function requireCurrent(uid, token) { if (!current(uid, token)) throw new Error("The account changed. This result was not applied to the current account."); }
  function persist() {
    if (!state.user) return;
    if (!writable) throw new Error("Your recovery data could not be read. Existing data has not been changed.");
    try { storage.setItem(cloudDraftKey(state.user.uid), JSON.stringify({ recoveryVersion: 1, active: state.draft, pending: state.pending })); }
    catch { throw new Error("Your recovery draft could not be saved in this browser. Keep this page open and try again."); }
  }
  function loadDraft(uid) {
    writable = true;
    try {
      const text = storage.getItem(cloudDraftKey(uid));
      if (text === null) return;
      const record = JSON.parse(text);
      if (!record || Object.keys(record).sort().join(",") !== "active,pending,recoveryVersion" || record.recoveryVersion !== 1) throw new Error();
      state.draft = normalized(record.active);
      if (record.pending !== null) {
        if (Object.keys(record.pending).sort().join(",") !== "id,workout") throw new Error();
        assertCloudId(record.pending.id); encodeCloudWorkout(record.pending.workout);
        state.pending = { id: record.pending.id, workout: normalized(record.pending.workout) };
      }
    } catch {
      writable = false;
      state.draft = createWorkout(); state.pending = null;
      state.warning = "Your recovery draft could not be loaded. Existing data has been left untouched.";
    }
  }
  function onAuth(user) {
    if (disposed) return;
    if (user?.uid && user.uid === state.user?.uid) return;
    if (!user && !state.user && state.phase === "signing-out") { state.phase = "signed-out"; publish(); return; }
    const token = ++generation;
    stopCloud(); stopCloud = () => {}; busy = null;
    Object.assign(state, { user: user ? { uid: user.uid, displayName: user.displayName || "", email: user.email || "" } : null, workouts: [], workoutOrder: [], orderRevision: 0, draft: createWorkout(), pending: null, error: "", warning: "", lastSavedId: null, importResult: null, phase: user ? "loading" : "signed-out" });
    if (user) loadDraft(user.uid);
    publish();
    if (!user) return;
    try {
      stopCloud = adapter.listen(user.uid, result => {
        if (!current(user.uid, token)) return;
        const revision = result.orderRevision ?? 0;
        if (result.orderInvalid) {
          state.orderRevision = null; state.workoutOrder = [];
          state.workouts = structuredClone(result.workouts);
          state.warning = ORDER_WARNING;
        } else {
          if (state.warning === ORDER_WARNING) state.warning = '';
          if (state.orderRevision === null || revision >= state.orderRevision) {
            state.orderRevision = revision; state.workoutOrder = [...(result.workoutOrder ?? [])];
          }
          state.workouts = structuredClone(applySavedWorkoutOrder(result.workouts, state.workoutOrder));
        }
        if (result.invalidCount) state.warning = "Some saved workouts could not be read. Other workouts are still available.";
        if (!busy) state.phase = result.orderInvalid ? 'error' : 'ready';
        publish();
      }, () => {
        if (!current(user.uid, token)) return;
        state.phase = "error"; state.error = "Your online workouts could not be loaded. Check your connection and try again."; publish();
      });
    } catch {
      state.phase = "error"; state.error = "Your online workouts could not be loaded. Please try again."; publish();
    }
  }
  function requireUser() {
    if (!state.user || disposed) throw new Error("Sign in with Google before managing online workouts.");
    return { uid: state.user.uid, token: generation };
  }

  const api = {
    getSnapshot: snapshot,
    subscribe(callback) { listeners.add(callback); callback(snapshot()); return () => listeners.delete(callback); },
    setDraft(workout) {
      requireUser(); state.draft = normalized(workout);
      try { persist(); } catch (error) { state.warning = error.message; publish(); throw error; }
    },
    signIn() {
      if (!adapter) return Promise.reject(new Error("Cloud sync is not connected yet."));
      if (login) return login;
      const authGeneration = generation;
      state.phase = "signing-in"; state.error = ""; publish();
      // Invoke synchronously in the click's user gesture, before awaiting.
      let request;
      try { request = adapter.signIn(); } catch (error) { request = Promise.reject(error); }
      login = Promise.resolve(request).then(result => {
        if (result?.user && (state.user ? result.user.uid !== state.user.uid : generation !== authGeneration)) {
          throw Object.assign(new Error("The account changed during sign-in."), { code: "auth/account-changed" });
        }
        if (result?.user && !state.user) onAuth(result.user);
        return state.user;
      }).catch(error => {
        const friendly = signInError(error);
        if (!disposed && !state.user) { state.phase = "signed-out"; state.error = friendly.message; publish(); }
        throw friendly;
      }).finally(() => { login = null; });
      return login;
    },
    async signOut() {
      if (!adapter) return;
      onAuth(null);
      const token = generation;
      state.phase = "signing-out"; publish();
      try {
        await adapter.signOut();
        if (generation === token && !state.user && !disposed) { state.phase = "signed-out"; publish(); }
      } catch {
        if (generation === token && !disposed) { state.phase = "error"; state.error = "Sign-out could not finish. Please reload and try again."; publish(); }
        throw new Error("Sign-out could not finish. Please reload and try again.");
      }
    },
    async save(workout) {
      const { uid, token } = requireUser();
      if (busy?.token === token) throw new Error("Wait for the current workout action to finish.");
      const prepared = normalized(workout); encodeCloudWorkout(prepared);
      if (!state.pending || !identical(state.pending.workout, prepared)) state.pending = { id: assertCloudId(makeId()), workout: prepared };
      const ticket = structuredClone(state.pending);
      state.draft = prepared; persist();
      const operation = { token }; busy = operation;
      state.phase = "saving"; state.error = ""; publish();
      try {
        const result = await bounded(adapter.create(uid, ticket.id, prepared), saveTimeoutMs);
        requireCurrent(uid, token);
        if (!state.workouts.some(saved => saved.id === ticket.id)) state.workouts.unshift({ id: ticket.id, workout: prepared, createdAt: Date.now() });
        state.pending = null;
        if (identical(state.draft, prepared)) state.draft = createWorkout();
        state.lastSavedId = ticket.id; state.phase = "ready";
        try { persist(); } catch (error) { state.warning = error.message; }
        publish(); return result;
      } catch (error) {
        requireCurrent(uid, token);
        state.phase = "error"; state.error = error.message || "Your workout could not be saved online. Your selection is kept."; publish(); throw error;
      } finally { if (busy === operation) busy = null; }
    },
    async reorderWorkouts(expectedIds, nextIds) {
      const { uid, token } = requireUser();
      if (busy?.token === token) throw new Error('Wait for the current workout action to finish.');
      reorderSavedWorkouts(state.workouts, nextIds);
      if (state.orderRevision === null) throw new Error('Your workout order could not be loaded. Retry the connection first.');
      const ids = state.workouts.map(record => record.id), same = order => JSON.stringify(order) === JSON.stringify(ids);
      if (!same(expectedIds) && !same(nextIds)) throw new Error('The workout order changed on another device. Review the latest order and try again.');
      const operation = { token }; busy = operation;
      const revision = state.orderRevision;
      state.phase = 'reordering'; state.error = ''; publish();
      try {
        const result = await bounded(adapter.reorderWorkouts(uid, revision, nextIds), saveTimeoutMs, 'The workout order was not confirmed in time. Review the current order and retry if needed.');
        requireCurrent(uid, token);
        if (state.orderRevision !== null && state.orderRevision <= result.revision) {
          state.orderRevision = result.revision; state.workoutOrder = [...result.workoutIds];
          state.workouts = applySavedWorkoutOrder(state.workouts, result.workoutIds);
        }
        state.phase = 'ready'; publish(); return result;
      } catch (error) {
        requireCurrent(uid, token);
        const friendly = new Error(['workout/timeout', 'workout/order-conflict'].includes(error?.code) ? error.message : 'The workout order could not be saved. Check your connection and try again.');
        state.phase = 'error'; state.error = friendly.message; publish(); throw friendly;
      } finally { if (busy === operation) busy = null; }
    },
    async reorder(id, expectedIds, nextIds) {
      const { uid, token } = requireUser();
      assertCloudId(id);
      if (busy?.token === token) throw new Error("Wait for the current workout action to finish.");
      const saved = state.workouts.find(record => record.id === id);
      if (!saved) throw new Error("This workout is no longer available.");
      const prepared = reorderWorkout(saved.workout, nextIds);
      const order = value => JSON.stringify(value);
      const currentIds = saved.workout.items.map(item => item.exerciseId);
      if (order(currentIds) !== order(expectedIds) && order(currentIds) !== order(nextIds)) {
        throw new Error("The order changed on another device. Review the latest order and try again.");
      }
      const operation = { token }; busy = operation;
      state.phase = "reordering"; state.error = ""; publish();
      try {
        const result = await bounded(adapter.reorder(uid, id, expectedIds, nextIds), saveTimeoutMs, "The new order was not confirmed in time. Review the current order and retry if needed.");
        requireCurrent(uid, token);
        const latest = state.workouts.find(record => record.id === id);
        // A newer confirmed listener result takes precedence over this response.
        if (latest && order(latest.workout.items.map(item => item.exerciseId)) === order(expectedIds)) latest.workout = normalized(prepared);
        state.phase = "ready"; publish(); return result;
      } catch (error) {
        requireCurrent(uid, token);
        const friendly = new Error(["workout/timeout", "workout/order-conflict"].includes(error?.code)
          ? error.message : "The new order could not be saved. Check your connection and try again.");
        state.phase = "error"; state.error = friendly.message; publish(); throw friendly;
      } finally { if (busy === operation) busy = null; }
    },
    async remove(id) {
      const { uid, token } = requireUser();
      assertCloudId(id);
      if (busy?.token === token) throw new Error("Wait for the current workout action to finish.");
      const operation = { token }; busy = operation;
      state.phase = "deleting"; state.error = ""; publish();
      try {
        await bounded(adapter.remove(uid, id), saveTimeoutMs, "Deletion is taking too long. It is not confirmed. Check your connection and retry.");
        requireCurrent(uid, token);
        state.workouts = state.workouts.filter(saved => saved.id !== id);
        if (state.lastSavedId === id) state.lastSavedId = null;
        if (state.pending?.id === id) {
          state.pending = null;
          try { persist(); } catch (error) { state.warning = error.message; }
        }
        state.phase = "ready"; publish();
      } catch (error) {
        requireCurrent(uid, token);
        const friendly = new Error(error?.code === "workout/timeout" ? error.message : "Your workout could not be deleted. Check your connection and try again.");
        state.phase = "error"; state.error = friendly.message; publish(); throw friendly;
      } finally { if (busy === operation) busy = null; }
    },
    async importWorkouts(records) {
      const { uid, token } = requireUser();
      if (busy?.token === token) throw new Error("Wait for the current workout action to finish.");
      if (!Array.isArray(records) || records.length > 30) throw new Error("Invalid local workout import.");
      const prepared = records.map(saved => ({ id: cloudImportId(saved.id), workout: normalized(saved.workout) }));
      prepared.forEach(saved => encodeCloudWorkout(saved.workout));
      const operation = { token }; busy = operation;
      state.phase = "importing"; state.error = ""; state.importResult = { created: 0, skipped: 0 }; publish();
      try {
        for (const saved of prepared) {
          requireCurrent(uid, token);
          const result = await bounded(adapter.create(uid, saved.id, saved.workout, { skipExisting: true }), saveTimeoutMs);
          requireCurrent(uid, token);
          state.importResult[result.created ? "created" : "skipped"]++;
          publish();
        }
        state.phase = "ready"; publish(); return { ...state.importResult };
      } catch (error) {
        requireCurrent(uid, token);
        state.phase = "error"; state.error = "Import did not finish. Your local workouts are unchanged. Retrying will skip existing online records."; publish(); throw error;
      } finally { if (busy === operation) busy = null; }
    },
    refresh() { if (state.user) { const user = state.user; state.user = null; onAuth(user); } },
    dispose() { disposed = true; generation++; stopCloud(); stopAuth(); listeners.clear(); return adapter?.dispose?.(); }
  };
  if (adapter) stopAuth = adapter.subscribeAuth(onAuth);
  return api;
}
