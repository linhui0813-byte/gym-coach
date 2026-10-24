import { describe, expect, it } from "vitest";
import { readFirebaseConfig, firebaseCsp, assertEmulatorPage } from "../../src/firebase-config.mjs";

const config = { apiKey: "test-public-api-key", authDomain: "gym-coach-sync.firebaseapp.com", projectId: "gym-coach-sync", appId: "1:123:web:abc123" };
describe("Firebase public configuration and CSP", () => {
  it("keeps an unconfigured build local-only", () => {
    expect(readFirebaseConfig({})).toBe(null);
    expect(firebaseCsp(null)).toContain("connect-src 'self';");
    expect(firebaseCsp(null)).not.toContain("googleapis.com");
  });
  it("accepts public web configuration and exact derived auth domain", () => {
    expect(readFirebaseConfig(config)).toEqual(config);
    const csp = firebaseCsp(config);
    expect(csp).toContain("https://gym-coach-sync.firebaseapp.com");
    expect(csp).toContain("https://firestore.googleapis.com");
    expect(csp).not.toContain("*.firebaseapp.com");
    expect(csp).not.toContain("unsafe-inline");
  });
  it("rejects incomplete, unexpected, unsafe or mismatched configuration", () => {
    for (const input of [null, [], { ...config, projectId: "../escape" }, { ...config, authDomain: "attacker.example" }, { ...config, private_key: "must-not-ship" }, { ...config, apiKey: undefined }, { ...config, appId: "wrong" }]) {
      expect(() => readFirebaseConfig(input)).toThrow();
    }
  });
  it("restricts emulators to demo projects and loopback browser pages", () => {
    const demo = { ...config, projectId: "demo-gym-coach", authDomain: "demo-gym-coach.firebaseapp.com", emulators: { authPort: 9099, firestorePort: 9080 } };
    expect(readFirebaseConfig(demo)).toEqual(demo);
    expect(assertEmulatorPage(demo, "localhost")).toBe(true);
    expect(assertEmulatorPage(demo, "127.0.0.1")).toBe(true);
    expect(() => assertEmulatorPage(demo, "hui-gym-coach-routine.pages.dev")).toThrow();
    expect(() => readFirebaseConfig({ ...config, emulators: demo.emulators })).toThrow();
    expect(() => readFirebaseConfig({ ...demo, emulators: { authPort: 9099, firestorePort: 9099 } })).toThrow();
    expect(firebaseCsp(demo)).toContain("http://127.0.0.1:9080");
  });
  it("rejects a present emulator field unless it is a valid settings object", () => {
    for (const emulators of [null, false, 0, "", []]) {
      expect(() => readFirebaseConfig({ ...config, emulators })).toThrow(/emulator/i);
    }
  });
});
