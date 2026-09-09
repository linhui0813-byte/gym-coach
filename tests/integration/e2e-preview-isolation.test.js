import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { rendererWorkspace } from "../helpers/renderer-workspace.js";

function browserRun(projectRoot) {
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, [resolve("node_modules/@playwright/test/cli.js"), "test", "tests/e2e/bootstrap.spec.js", "--workers=1", "--reporter=json"], {
      env: { ...process.env, GYM_COACH_E2E_RUN_ID: randomUUID(), GYM_COACH_E2E_PROJECT_ROOT: projectRoot }, stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", status => done({ status, stdout, stderr }));
  });
}

it("runs two browser suites with the legacy port occupied and preserves production output", async () => {
  const occupant = createServer((request, response) => response.end("occupied test port"));
  const owned = await new Promise((done, reject) => {
    occupant.once("error", error => error.code === "EADDRINUSE" ? done(false) : reject(error));
    occupant.listen(4173, "127.0.0.1", () => done(true));
  });
  const projectRoot = await rendererWorkspace();
  const statePath = join(projectRoot, ".wrangler/deploy/config.json");
  const before = await readFile(statePath);
  const html = await readFile(join(projectRoot, "dist/client/index.html"));
  try {
    const results = await Promise.all([browserRun(projectRoot), browserRun(projectRoot)]);
    for (const result of results) {
      expect(result.status, result.stdout + result.stderr).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.stats).toMatchObject({ expected: 1, unexpected: 0, skipped: 0 });
    }
    const directories = results.map(result => JSON.parse(result.stdout).config.projects[0].outputDir);
    expect(directories[0]).not.toBe(directories[1]);
    expect(await readFile(statePath)).toEqual(before);
    expect(await readFile(join(projectRoot, "dist/client/index.html"))).toEqual(html);
    if (owned) expect(await (await fetch("http://127.0.0.1:4173")).text()).toBe("occupied test port");
  } finally {
    if (owned) await new Promise(done => occupant.close(done));
    await rm(projectRoot, { recursive: true, force: true });
  }
}, 120000);
