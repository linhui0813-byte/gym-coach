import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage',
      include: ['src/*.mjs', 'scripts/lib/illustration-review-proof.mjs', 'scripts/lib/routine-data.mjs']
    }
  }
});
