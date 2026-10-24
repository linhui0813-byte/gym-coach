import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { rendererWorkspace } from "../helpers/renderer-workspace.js";
import { buildIsolatedSite } from "../../scripts/lib/isolated-site-build.mjs";

it("builds exact Firebase CSP origins and refuses invalid project configuration", async () => {
  const root = await rendererWorkspace();
  const output = await mkdtemp(join(tmpdir(), "gym-firebase-build-"));
  const config = { apiKey: "test-public-api-key", authDomain: "gym-coach-sync.firebaseapp.com", projectId: "gym-coach-sync", appId: "1:123:web:abc123" };
  try {
    await writeFile(join(root, "public/firebase-config.json"), JSON.stringify(config));
    await buildIsolatedSite({ projectRoot: root, outputDirectory: join(output, "valid"), catalog: true });
    const html = await readFile(join(output, "valid/client/index.html"), "utf8");
    expect(html).toContain("https://gym-coach-sync.firebaseapp.com");
    expect(html).toContain("https://securetoken.googleapis.com");
    expect(html).not.toContain("*.firebaseapp.com");
    expect(JSON.parse(await readFile(join(output, "valid/client/firebase-config.json"), "utf8"))).toEqual(config);
    await writeFile(join(root, "public/firebase-config.json"), JSON.stringify({ ...config, authDomain: "attacker.example" }));
    await expect(buildIsolatedSite({ projectRoot: root, outputDirectory: join(output, "invalid"), catalog: true })).rejects.toThrow(/Invalid Firebase/);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(output, { recursive: true, force: true });
  }
}, 90000);
