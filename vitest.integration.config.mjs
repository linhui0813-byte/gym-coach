import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    maxWorkers: 2,
    include: ["tests/integration/**/*.test.js"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage-integration",
      include: [
        "scripts/lib/illustration-catalog.mjs",
        "scripts/lib/illustration-preview.mjs",
        "scripts/lib/additional-capture.mjs",
        "scripts/lib/captured-frame-semantic-correction.mjs",
        "scripts/lib/content-pipeline.mjs",
        "scripts/lib/grok-review.mjs",
        "scripts/lib/isolated-site-build.mjs",
        "scripts/lib/local-preview-server.mjs",
        "scripts/lib/publication-resume.mjs",
        "scripts/lib/exercise-media-capture.mjs",
        "scripts/lib/exercise-media-player.mjs",
        "scripts/lib/hui-media-replacement.mjs",
        "scripts/lib/prepublish-preview.mjs",
        "scripts/lib/rejected-preview-evidence-amendment.mjs",
        "scripts/lib/youtube-collector.mjs"
      ]
    }
  }
});
