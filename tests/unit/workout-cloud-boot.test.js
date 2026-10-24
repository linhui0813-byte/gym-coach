import { describe, expect, it, vi } from "vitest";
import { loadWorkoutSync } from "../../src/workout-cloud-boot.js";
import { memoryWorkoutStorage } from "../helpers/fake-workout-adapter.js";

describe("optional cloud bootstrap", () => {
  it("keeps the catalog local-only when no public project is configured", async () => {
    const sync = await loadWorkoutSync({ storage: memoryWorkoutStorage(), fetchImpl: async () => new Response("{}") });
    expect(sync.getSnapshot()).toMatchObject({ configured: false, phase: "unconfigured", user: null });
  });
  it("returns a recoverable local mode for network or invalid configuration", async () => {
    for (const fetchImpl of [async () => { throw new Error("network"); }, async () => new Response("{}", { status: 404 }), async () => new Response('{"private_key":"must-not-load"}')]) {
      const sync = await loadWorkoutSync({ storage: memoryWorkoutStorage(), fetchImpl });
      expect(sync.getSnapshot()).toMatchObject({ configured: false, user: null });
      expect(sync.getSnapshot().warning).toMatch(/not available/);
    }
  });
  it("bounds a hung configuration request instead of blocking public browsing", async () => {
    vi.useFakeTimers();
    try {
      const loading = loadWorkoutSync({ storage: memoryWorkoutStorage(), fetchImpl: () => new Promise(() => {}), timeoutMs: 30 });
      await vi.advanceTimersByTimeAsync(31);
      expect((await loading).getSnapshot().configured).toBe(false);
    } finally { vi.useRealTimers(); }
  });
});
