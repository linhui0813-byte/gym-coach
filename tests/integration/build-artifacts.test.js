import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../../scripts/lib/content-pipeline.mjs";
import { routineFixture, sourceRegistry, VIDEO_ID } from "../helpers/routine-fixtures.js";

const FORBIDDEN_ARTIFACT_PATTERN =
  /(^|[\\/])(private-inputs|drafts|reviews|\.codex|\.env|\.DS_Store|test-results|playwright-report|screenshots?|transcripts?|captions?)([\\/]|$)|\.(?:bak|backup|gif|avif|mp4|webm|mov|mp3|wav|m4a|srt|vtt|zip)$/i;
const IMAGE_ARTIFACT_PATTERN = /\.(?:png|jpe?g|webp)$/i;
const GENERATED_EXERCISE_IMAGE_PATTERN =
  /^(?:client\/)?media\/exercises\/[a-z0-9]+(?:-[a-z0-9]+)*\/[1-9]\d*-[1-9]\d*\.(?:png|jpe?g|webp)$/;
const GENERATED_ILLUSTRATION_PATTERN = /^(?:client\/)?media\/illustrations\/(?:[a-z0-9_-]+)\/v1-[a-f0-9]{12}\.png$/;
const APPROVED_SITE_IMAGE_PATTERN = /^(?:client\/)?social-preview\.png$/;

function isForbiddenArtifact(path) {
  const portablePath = path.replaceAll("\\", "/");
  if (FORBIDDEN_ARTIFACT_PATTERN.test(portablePath)) return true;
  return IMAGE_ARTIFACT_PATTERN.test(portablePath) &&
    !GENERATED_EXERCISE_IMAGE_PATTERN.test(portablePath) &&
    !GENERATED_ILLUSTRATION_PATTERN.test(portablePath) &&
    !APPROVED_SITE_IMAGE_PATTERN.test(portablePath);
}

const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+AvzZAAAAAElFTkSuQmCC",
  "base64"
);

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
      "media/exercises/safe-routine/1-1.png",
      "assets/frame.png",
      "index.html"
    ];

    expect(paths.filter(isForbiddenArtifact)).toEqual(
      ["reviews/secret.json", "assets/frame.png"]
    );
    expect(isForbiddenArtifact("social-preview.png")).toBe(false);
    expect(isForbiddenArtifact("media/illustrations/spike-00000000-0000-4000-8000-000000000001/v1-123456abcdef.png")).toBe(false);
    expect(isForbiddenArtifact("media/illustrations/unregistered.png")).toBe(true);
  });

  it("puts only the registered hash-matching exercise image in a real Vite build", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-build-media-"));
    try {
      const routine = routineFixture({ status: "published", id: "safe-routine" });
      const sourceAsset = join(
        rootDir,
        "content",
        "exercise-media-assets",
        "safe-routine",
        "goblet-squat.png"
      );
      await mkdir(join(rootDir, "content", "exercise-media-assets", "safe-routine"), {
        recursive: true
      });
      await mkdir(join(rootDir, "data", "routines"), { recursive: true });
      await mkdir(join(rootDir, "public", "media", "exercises", "orphan-routine"), {
        recursive: true
      });
      await writeFile(join(rootDir, "index.html"), "<!doctype html><title>Exercise media fixture</title>");
      await writeFile(sourceAsset, PNG_BYTES);
      await writeFile(
        join(rootDir, "public", "media", "exercises", "orphan-routine", "9-9.png"),
        Buffer.from("unregistered")
      );
      await writeFile(
        join(rootDir, "data", "routines", "safe-routine.json"),
        JSON.stringify(routine)
      );
      await writeFile(
        join(rootDir, "content", "sources.json"),
        JSON.stringify(sourceRegistry())
      );
      await writeFile(
        join(rootDir, "content", "catalog-policy.json"),
        JSON.stringify({ policyVersion: 1, status: "unconfirmed", targetPublishedRoutines: null })
      );
      await writeFile(
        join(rootDir, "content", "vocabularies.json"),
        JSON.stringify({
          vocabularyVersion: 1,
          workoutTypes: ["full-body"],
          goals: ["strength"],
          muscleGroups: ["quadriceps"],
          equipment: ["dumbbell"]
        })
      );
      await writeFile(
        join(rootDir, "content", "exercise-media.json"),
        JSON.stringify({
          registryVersion: 2,
          media: [{
            status: "approved",
            routineId: "safe-routine",
            videoId: VIDEO_ID,
            blockOrder: 1,
            exerciseOrder: 1,
            assetPath: "content/exercise-media-assets/safe-routine/goblet-squat.png",
            sha256: createHash("sha256").update(PNG_BYTES).digest("hex"),
            approvedBy: "Hui",
            approvedAt: "2026-08-23",
            evidenceRef: "chat-media-approval:fixture"
          }]
        })
      );

      await buildCatalog({ rootDir });
      const viteBuild = spawnSync(
        process.execPath,
        [resolve("node_modules/vite/bin/vite.js"), "build"],
        { cwd: rootDir, encoding: "utf8" }
      );
      expect({ status: viteBuild.status, stderr: viteBuild.stderr }).toEqual({
        status: 0,
        stderr: ""
      });

      const buildFiles = await filesUnder(join(rootDir, "dist"));
      const buildPaths = buildFiles.map((file) => relative(join(rootDir, "dist"), file));
      expect(buildPaths).toContain("media/exercises/safe-routine/1-1.png");
      expect(buildPaths).not.toContain("media/exercises/orphan-routine/9-9.png");
      expect(
        createHash("sha256")
          .update(await readFile(join(rootDir, "dist", "media", "exercises", "safe-routine", "1-1.png")))
          .digest("hex")
      ).toBe(createHash("sha256").update(PNG_BYTES).digest("hex"));
      for (const path of buildPaths) expect(isForbiddenArtifact(path)).toBe(false);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("builds the static app without private, draft, secret, backup, or local-state artifacts", async () => {
    const environment = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.toUpperCase().endsWith("_PROXY"))
    );
    const build = spawnSync("npm", ["run", "build"], {
      encoding: "utf8",
      env: environment
    });
    expect({ status: build.status, stderr: build.stderr }).toEqual({ status: 0, stderr: "" });

    const files = await filesUnder("dist");
    const relativePaths = files.map((file) => relative(resolve("dist"), file));
    expect(relativePaths).toContain("client/index.html");
    expect(relativePaths).toContain("client/data/catalog.json");
    expect(relativePaths).toContain("client/social-preview.png");
    expect(relativePaths).toContain(".openai/hosting.json");
    expect(relativePaths).toContain("server/index.js");
    expect(Object.keys(JSON.parse(await readFile("dist/.openai/hosting.json", "utf8"))))
      .toEqual(["project_id"]);
    expect((await readFile("dist/server/index.js", "utf8")).length).toBeGreaterThan(0);
    const builtHtml = await readFile("dist/client/index.html", "utf8");
    expect(builtHtml).toContain('property="og:image" content="/social-preview.png"');
    for (const path of relativePaths) {
      expect(isForbiddenArtifact(path)).toBe(false);
    }

    const text = (await Promise.all(files.map((file) => readFile(file, "utf8")))).join("\n");
    expect(text).not.toContain("private-inputs/");
    expect(text).not.toContain("data/drafts/");
    expect(text).not.toContain("data/reviews/");
    expect(text).not.toContain(".codex/tdd-guardian/state.json");
    const retiredRedirect = "/media/exercises/scientifically-effective-full-body-workout-ynrqlqvqfv8/* /#exercises 302\n";
    const blacklistedIds = ["spike-290ac902-a167-4425-bf68-da599a249a98", "spike-363da65b-5909-4306-9699-90e76be18b76", "spike-110a6614-2fb1-452d-8f35-0fa9213f4ef9"];
    const blacklistedRedirect = blacklistedIds.map(id => `/media/illustrations/${id}/* /#exercise-library 302\n`).join("");
    expect(await readFile("dist/client/_redirects", "utf8")).toBe(retiredRedirect + blacklistedRedirect);
    for (const id of blacklistedIds) {
      expect(await readFile("dist/client/data/exercise-illustrations.json", "utf8")).not.toContain(id);
      expect(relativePaths.some(path => path.includes(id))).toBe(false);
    }
    expect(text.replace(retiredRedirect, "").includes("scientifically-effective-full-body-workout-ynrqlqvqfv8"), "Retired source must be absent from production content").toBe(false);
    expect(text.includes("YNRqlqvQFv8"), "Retired source must be absent from production").toBe(false);
    expect(relativePaths.some(path => path.includes("scientifically-effective-full-body-workout-ynrqlqvqfv8"))).toBe(false);
    expect(text).not.toMatch(/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/);
  });
});
