import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";

const runId = process.env.GYM_COACH_E2E_RUN_ID ??= randomUUID();
if (!/^[a-f0-9-]{36}$/.test(runId)) throw new Error("E2E_RUN_ID_INVALID");

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: process.env.CI ? 1 : undefined,
  retries: 0,
  reporter: "list",
  outputDir: `test-results/${runId}`,
  use: {
    trace: "retain-on-failure"
  },
  projects: [
    {
      name: "chromium",
      use: { channel: "chrome" }
    }
  ]
});
