import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    maxWorkers: 2,
    include: ['tests/integration/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage-integration',
      include: ['scripts/lib/content-pipeline.mjs', 'scripts/lib/illustration-catalog.mjs']
    }
  }
});
