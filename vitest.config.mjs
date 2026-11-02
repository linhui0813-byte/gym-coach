import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.js"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      include: [
        "scripts/lib/ego-transient-capture.mjs",
        "scripts/lib/exercise-media-capture-cli.mjs",
        "scripts/lib/capture-evidence.mjs",
        "scripts/lib/publication-evidence-state.mjs",
        "scripts/lib/illustration-review-proof.mjs",
        "scripts/lib/routine-data.mjs",
        "scripts/lib/youtube-evidence.mjs",
        "src/illustration-data.mjs",
        "src/illustration-library.js",
        "src/illustration-taxonomy.mjs",
        "src/illustration-workspace.mjs",
        "src/exercise-id.mjs",
        "src/catalog.js",
        "src/detail.js",
        "src/exercise-library.js",
        "src/workout-plan.js",
        "src/workout-list-order.js",
        "src/workout-workspace.js",
        "src/exercise-reorder.js",
        "src/cloud-workout.js",
        "src/firebase-config.mjs",
        "src/workout-account-view.js",
        "src/workout-cloud-boot.js",
        "src/workout-sync.js",
        "src/filters.js",
        "src/router.js",
        "src/search.js"
      ]
    }
  }
});
