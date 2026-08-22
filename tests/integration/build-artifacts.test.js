import { readFile, readdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const FORBIDDEN_ARTIFACT_PATTERN =
  /(^|[\\/])(private-inputs|drafts|reviews|\.codex|\.env|test-results|playwright-report|screenshots?|transcripts?|captions?)([\\/]|$)|\.(?:bak|backup|png|jpe?g|gif|webp|avif|mp4|webm|mov|mp3|wav|m4a|srt|vtt|zip)$/i;

async function filesUnder(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  }));
  return nested.flat();
}

describe("production build boundary", () => {
  it("recognizes forbidden artifacts regardless of their list position", () => {
    const paths = [
      "assets/app.js",
      "reviews/secret.json",
      "assets/frame.png",
      "index.html"
    ];

    expect(paths.filter((path) => FORBIDDEN_ARTIFACT_PATTERN.test(path))).toEqual(
      ["reviews/secret.json", "assets/frame.png"]
    );
  });

  it("builds the static app without private, draft, secret, backup, or local-state artifacts", async () => {
    const build = spawnSync("npm", ["run", "build"], { encoding: "utf8" });
    expect({ status: build.status, stderr: build.stderr }).toEqual({ status: 0, stderr: "" });

    const files = await filesUnder("dist");
    const relativePaths = files.map((file) => relative(resolve("dist"), file));
    expect(relativePaths).toContain("index.html");
    expect(relativePaths).toContain("data/catalog.json");
    for (const path of relativePaths) {
      expect(path).not.toMatch(FORBIDDEN_ARTIFACT_PATTERN);
    }

    const text = (await Promise.all(files.map((file) => readFile(file, "utf8")))).join("\n");
    expect(text).not.toContain("private-inputs/");
    expect(text).not.toContain("data/drafts/");
    expect(text).not.toContain("data/reviews/");
    expect(text).not.toContain(".codex/tdd-guardian/state.json");
    expect(text).not.toMatch(/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/);
  });
});
