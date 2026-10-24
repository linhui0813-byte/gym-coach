import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node", include: ["tests/firebase/**/*.test.js"], fileParallelism: false,
    testTimeout: 15000, hookTimeout: 30000,
    coverage: {
      provider: "v8", reporter: ["text", "json-summary", "lcov"], reportsDirectory: "coverage-firebase",
      include: ["src/firebase-workout-adapter.js", "src/firebase-workout-store.js"]
    }
  }
});
