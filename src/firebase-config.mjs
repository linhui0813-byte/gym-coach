const REQUIRED = ["apiKey", "authDomain", "projectId", "appId"];
const BASE = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://i.ytimg.com; connect-src 'self'; frame-src https://www.youtube.com; base-uri 'self'; form-action 'self'";

export function readFirebaseConfig(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid Firebase web configuration.");
  if (!Object.keys(input).length) return null;
  if (Object.keys(input).some(key => ![...REQUIRED, "emulators"].includes(key)) ||
      REQUIRED.some(key => typeof input[key] !== "string") ||
      !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(input.projectId) ||
      input.authDomain !== `${input.projectId}.firebaseapp.com` ||
      !/^[a-zA-Z0-9_-]{10,200}$/.test(input.apiKey) || !/^1:\d+:web:[a-f0-9]+$/.test(input.appId)) {
    throw new Error("Invalid Firebase web configuration.");
  }
  if (Object.hasOwn(input, "emulators")) {
    const e = input.emulators;
    if (!e || typeof e !== "object" || Array.isArray(e) || !input.projectId.startsWith("demo-") || Object.keys(e).sort().join(",") !== "authPort,firestorePort" ||
        ![e.authPort, e.firestorePort].every(p => Number.isInteger(p) && p >= 1024 && p <= 65535) || e.authPort === e.firestorePort) {
      throw new Error("Invalid Firebase emulator configuration.");
    }
  }
  return { ...input, ...(input.emulators ? { emulators: { ...input.emulators } } : {}) };
}

export function assertEmulatorPage(config, hostname) {
  if (config?.emulators && !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    throw new Error("Firebase emulators are allowed only on a local preview.");
  }
  return true;
}

export function firebaseCsp(input) {
  const config = input ? readFirebaseConfig(input) : null;
  if (!config) return BASE;
  const connections = config.emulators
    ? `http://127.0.0.1:${config.emulators.authPort} http://127.0.0.1:${config.emulators.firestorePort} http://localhost:${config.emulators.authPort} http://localhost:${config.emulators.firestorePort}`
    : "https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com";
  const frame = config.emulators ? `http://127.0.0.1:${config.emulators.authPort} http://localhost:${config.emulators.authPort}` : `https://${config.authDomain}`;
  return BASE.replace("script-src 'self'", "script-src 'self' https://apis.google.com")
    .replace("connect-src 'self'", `connect-src 'self' ${connections}`)
    .replace("frame-src https://www.youtube.com", `frame-src https://www.youtube.com ${frame}`);
}
