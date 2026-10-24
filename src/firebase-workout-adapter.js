import { deleteApp, initializeApp } from "firebase/app";
import { browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, GoogleAuthProvider, initializeAuth, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, terminate } from "firebase/firestore";
import { assertEmulatorPage, readFirebaseConfig } from "./firebase-config.mjs";
import { createFirestoreWorkoutStore } from "./firebase-workout-store.js";

export function createFirebaseWorkoutAdapter(input, options = {}) {
  const config = readFirebaseConfig(input);
  if (!config) throw new Error("Cloud sync is not configured.");
  assertEmulatorPage(config, options.hostname ?? globalThis.location?.hostname);
  const { emulators, ...webConfig } = config;
  const app = initializeApp(webConfig, options.appName ?? "gym-coach-workouts");
  const auth = initializeAuth(app, {
    persistence: options.persistence ?? browserLocalPersistence,
    ...(typeof browserPopupRedirectResolver === "function" ? { popupRedirectResolver: browserPopupRedirectResolver } : {})
  });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  if (emulators) {
    connectAuthEmulator(auth, `http://127.0.0.1:${emulators.authPort}`, { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", emulators.firestorePort);
  }
  const store = createFirestoreWorkoutStore(db);
  let disposal;
  return {
    ...store,
    auth,
    subscribeAuth(callback) {
      return onAuthStateChanged(auth, user => callback(user ? { uid: user.uid, displayName: user.displayName || "", email: user.email || "" } : null));
    },
    signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      // Called directly from the user's click; do not await unrelated work
      // before the SDK opens its popup and consumes that user gesture.
      return signInWithPopup(auth, provider);
    },
    signOut() { return signOut(auth); },
    dispose() { return disposal ??= terminate(db).then(() => deleteApp(app)); }
  };
}
