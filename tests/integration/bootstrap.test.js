import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("project bootstrap", () => {
  it("provides the required local development and verification commands", async () => {
    const packageJson = JSON.parse(await readFile("package.json", "utf8"));

    expect(packageJson.type).toBeUndefined();
    expect(packageJson.engines.node).toBe("^20.19.0 || >=22.12.0");
    expect(packageJson.scripts).toMatchObject({
      dev: "vite",
      build: "vite build",
      predev: "npm run catalog:build",
      prebuild: "npm run catalog:build",
      "test:unit": "vitest run tests/unit",
      "test:integration": "vitest run --config vitest.integration.config.mjs",
      "test:e2e": "playwright test --project=chromium",
      "draft:import": "node scripts/import-draft.mjs",
      "routine:promote": "node scripts/promote-routine.mjs",
      "content:validate": "node scripts/validate-routines.mjs",
      "catalog:build": "node scripts/build-catalog.mjs"
    });
  });

  it("excludes private and generated state from version control", async () => {
    const ignoreRules = await readFile(".gitignore", "utf8");

    expect(ignoreRules).toContain("private-inputs/");
    expect(ignoreRules).toContain("data/drafts/");
    expect(ignoreRules).toContain("public/data/catalog.json");
    expect(ignoreRules).toContain(".codex/tdd-guardian/state.json");
  });

  it("keeps the project-local TDD Guardian CommonJS loader executable", () => {
    const check = spawnSync(
      process.execPath,
      [
        "-e",
        'const { load } = require("./.codex/plugins/tdd-guardian-for-codex/scripts/tdd-guardian/lib/config.js"); const result = load(process.cwd()); if (!result.config) process.exit(1);'
      ],
      { encoding: "utf8" }
    );

    expect({ status: check.status, stderr: check.stderr }).toEqual({ status: 0, stderr: "" });
  });

  it("documents local operation and runs browser tests against a production build", async () => {
    const readme = await readFile("README.md", "utf8");
    const playwrightConfig = await readFile("playwright.config.mjs", "utf8");

    for (const requiredTopic of [
      "Generated data",
      "Search semantics",
      "Source and review policy",
      "Feature-ready",
      "Content-launch-ready"
    ]) {
      expect(readme).toContain(requiredTopic);
    }
    expect(playwrightConfig).toContain("npm run build && npm run preview");
  });
});
