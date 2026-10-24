import { readFirebaseConfig } from "./firebase-config.mjs";
import { createWorkoutSync } from "./workout-sync.js";

export async function loadWorkoutSync({ storage, configUrl = "firebase-config.json", fetchImpl = globalThis.fetch, timeoutMs = 10000, adapterOptions = {} } = {}) {
  const abort = new AbortController();
  let timer;
  try {
    const setup = (async () => {
      const response = await fetchImpl(configUrl, { cache: "no-store", signal: abort.signal });
      if (!response.ok) throw new Error("Configuration unavailable");
      const text = await response.text();
      if (text.length > 10000) throw new Error("Configuration too large");
      const config = readFirebaseConfig(JSON.parse(text));
      if (!config) return createWorkoutSync({ storage });
      const { createFirebaseWorkoutAdapter } = await import("./firebase-workout-adapter.js");
      if (abort.signal.aborted) throw new Error("Configuration timed out");
      return createWorkoutSync({ adapter: createFirebaseWorkoutAdapter(config, adapterOptions), storage });
    })();
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => { abort.abort(); reject(new Error("Configuration timed out")); }, timeoutMs); });
    return await Promise.race([setup, timeout]);
  } catch {
    return createWorkoutSync({ storage, unavailableReason: "Online sync is not available right now. Your local workouts are still available in this browser." });
  } finally { clearTimeout(timer); }
}
