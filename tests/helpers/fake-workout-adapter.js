// Network-boundary substitute for controller/DOM timing tests. The real path
// is exercised by tests/firebase/google-auth-sync.test.js and workout-store.test.js.
export function fakeWorkoutAdapter() {
  let authCallback = () => {};
  const listeners = [];
  const records = new Map();
  const publish = uid => listeners.filter(x => x.uid === uid && x.active).forEach(x => x.onData({ workouts: [...(records.get(uid)?.values() ?? [])], invalidCount: 0 }));
  const adapter = {
    records, listeners, publish,
    subscribeAuth(callback) { authCallback = callback; return () => { authCallback = () => {}; }; },
    emitAuth(user) { authCallback(user); },
    listen(uid, onData, onError) { const item = { uid, onData, onError, active: true }; listeners.push(item); queueMicrotask(() => { if (item.active) publish(uid); }); return () => { item.active = false; }; },
    async signIn() { const user = { uid: "alice", displayName: "Alice", email: "alice@example.test" }; authCallback(user); return { user }; },
    async signOut() { authCallback(null); },
    async remove(uid, id) { records.get(uid)?.delete(id); publish(uid); },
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
