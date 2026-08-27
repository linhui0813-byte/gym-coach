import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const workflowPath = ".github/workflows/e2e-on-demand.yml";

describe("on-demand E2E workflow", () => {
  it("runs the existing Chrome E2E suite only when manually requested", async () => {
    const workflow = await readFile(workflowPath, "utf8");

    expect(workflow).toMatch(/^on:\n  workflow_dispatch:\s*$/m);
    expect(workflow).not.toMatch(/^  (push|pull_request|schedule):/m);
    expect(workflow).toContain("permissions:\n  contents: read");
    expect(workflow).toContain("uses: actions/checkout@v6");
    expect(workflow).toContain("persist-credentials: false");
    expect(workflow).toContain("uses: actions/setup-node@v6");
    expect(workflow).toContain('node-version: "22"');
    expect(workflow).toContain("cache: npm");
    expect(workflow).toContain("run: npm ci");
    expect(workflow).toContain("run: npx playwright install --with-deps chrome");
    expect(workflow).toContain("run: npm run test:e2e");

    const installIndex = workflow.indexOf("run: npm ci");
    const browserIndex = workflow.indexOf("run: npx playwright install --with-deps chrome");
    const testIndex = workflow.indexOf("run: npm run test:e2e");
    expect(installIndex).toBeLessThan(browserIndex);
    expect(browserIndex).toBeLessThan(testIndex);
  });

  it("retains Playwright failure evidence without granting write permissions", async () => {
    const workflow = await readFile(workflowPath, "utf8");

    expect(workflow).toContain("uses: actions/upload-artifact@v5");
    expect(workflow).toContain("if: ${{ failure() }}");
    expect(workflow).toContain("path: test-results/");
    expect(workflow).toContain("if-no-files-found: ignore");
    expect(workflow).not.toMatch(/^  (actions|checks|deployments|id-token|packages): write$/m);
  });

  it("uses one browser worker in CI for stable and reproducible runs", async () => {
    const config = await readFile("playwright.config.mjs", "utf8");

    expect(config).toContain("workers: process.env.CI ? 1 : undefined");
  });
});
