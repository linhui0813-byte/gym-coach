import { access, chmod, mkdtemp, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildEgoCaptureProgram,
  collectYouTubeEvidence,
  runEgoBrowser
} from "../../scripts/lib/youtube-collector.mjs";

const VIDEO_ID = "mzLUHqZ6YFE";
const URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;

const writeRace = vi.hoisted(() => ({
  path: null,
  code: "EEXIST",
  message: "simulated concurrent evidence creation"
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    writeFile: async (...args) => {
      if (writeRace.path === String(args[0]) && args[2]?.flag === "wx") {
        writeRace.path = null;
        throw Object.assign(new Error(writeRace.message), { code: writeRace.code });
      }
      return actual.writeFile(...args);
    }
  };
});

function browserResult() {
  return {
    pageUrl: URL,
    title: "Big Back Day",
    channelName: "Keone prodigy",
    durationSeconds: 1737,
    transcriptKind: "youtube-visible",
    segments: [
      { timestamp: "00:10", text: "First exercise evidence." },
      { timestamp: "00:25", text: "Second exercise evidence." }
    ]
  };
}

async function fakeEgoCommand(rootDir, name, body) {
  const command = join(rootDir, name);
  await writeFile(command, `#!/usr/bin/env node\n${body}\n`);
  await chmod(command, 0o755);
  return command;
}

describe("YouTube evidence collection", () => {
  it("preserves browser-code escapes and parses the real Ego CLI boundary", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-ego-fake-"));
    const payload = {
      taskId: 91,
      result: browserResult()
    };
    const egoCommand = await fakeEgoCommand(rootDir, "fake ego browser.mjs", `
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
if (input.includes("openOrReuseTab")) {
  process.stdout.write(${JSON.stringify(`GYM_COACH_EVIDENCE=${JSON.stringify(payload)}\n`)});
}
`);

    const program = buildEgoCaptureProgram(URL, "test-task");
    expect(program).toContain("replace(/\\\\s+/g");
    expect(program).not.toContain("replace(/s+/g");
    await expect(runEgoBrowser({
      canonicalUrl: URL,
      taskSpaceName: "test-task",
      egoCommand
    })).resolves.toEqual(browserResult());
  }, 15000);

  it("preserves captured evidence and reports a failed task-space cleanup", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-ego-cleanup-"));
    const payload = { taskId: 92, result: browserResult() };
    const egoCommand = await fakeEgoCommand(rootDir, "cleanup failure.mjs", `
let input = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) input += chunk;
if (input.includes("completeTaskSpace")) {
  process.stderr.write("cleanup unavailable\\n");
  process.exitCode = 2;
} else {
  process.stdout.write(${JSON.stringify(`GYM_COACH_EVIDENCE=${JSON.stringify(payload)}\n`)});
}
`);

    await expect(runEgoBrowser({
      canonicalUrl: URL,
      taskSpaceName: "cleanup-test",
      egoCommand
    })).resolves.toMatchObject({
      ...browserResult(),
      diagnostics: {
        cleanupWarning: expect.stringContaining("EGO_BROWSER_FAILED: cleanup unavailable")
      }
    });
  }, 15000);

  it("rejects missing, malformed, and failed Ego Browser results", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-ego-errors-"));
    const missing = await fakeEgoCommand(
      rootDir,
      "missing-marker.mjs",
      'process.stdout.write("ordinary output\\n");'
    );
    const malformed = await fakeEgoCommand(
      rootDir,
      "malformed-result.mjs",
      'process.stdout.write("GYM_COACH_EVIDENCE={bad-json}\\n");'
    );
    const failed = await fakeEgoCommand(
      rootDir,
      "failed-command.mjs",
      'process.stderr.write("browser unavailable\\n"); process.exitCode = 2;'
    );
    const options = { canonicalUrl: URL, taskSpaceName: "error-test" };

    await expect(runEgoBrowser({ ...options, egoCommand: missing })).rejects.toThrow(
      "EGO_BROWSER_OUTPUT_INVALID: result marker missing"
    );
    await expect(runEgoBrowser({ ...options, egoCommand: malformed })).rejects.toThrow(
      "EGO_BROWSER_OUTPUT_INVALID: result JSON is invalid"
    );
    await expect(runEgoBrowser({ ...options, egoCommand: failed })).rejects.toThrow(
      "EGO_BROWSER_FAILED: browser unavailable"
    );
  }, 20000);

  it("writes one verified packet only under ignored private-inputs", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-"));
    const calls = [];

    const result = await collectYouTubeEvidence({
      rootDir,
      url: URL,
      capturedAt: "2026-08-21T12:00:00.000Z",
      runBrowser: async (options) => {
        calls.push(options);
        return browserResult();
      }
    });

    expect(calls).toEqual([{ canonicalUrl: URL, taskSpaceName: `gym-coach-${VIDEO_ID}` }]);
    expect(result).toMatchObject({
      status: "READY_FOR_EXTRACTION",
      relativePath: `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      segmentCount: 2,
      bytes: expect.any(Number),
      sha256: expect.stringMatching(/^[a-f0-9]{64}$/)
    });

    const saved = JSON.parse(await readFile(join(rootDir, result.relativePath), "utf8"));
    expect(saved.source.url).toBe(URL);
    expect(saved.segments).toHaveLength(2);
  });

  it("refuses to overwrite existing evidence unless replacement is explicit", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-"));
    const runBrowser = async () => browserResult();
    await collectYouTubeEvidence({ rootDir, url: URL, runBrowser });

    await expect(collectYouTubeEvidence({ rootDir, url: URL, runBrowser })).rejects.toThrow(
      `EVIDENCE_EXISTS: private-inputs/${VIDEO_ID}--youtube-transcript.json`
    );

    await expect(
      collectYouTubeEvidence({ rootDir, url: URL, runBrowser, replace: true })
    ).resolves.toMatchObject({ replaced: true });
  });

  it("maps a concurrent exclusive evidence write to EVIDENCE_EXISTS", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-race-"));
    const resolvedRoot = await realpath(rootDir);
    const relativePath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    writeRace.path = join(resolvedRoot, relativePath);

    try {
      await expect(collectYouTubeEvidence({
        rootDir,
        url: URL,
        runBrowser: async () => browserResult()
      })).rejects.toThrow(`EVIDENCE_EXISTS: ${relativePath}`);
    } finally {
      writeRace.path = null;
    }
  });

  it("preserves a non-race evidence write failure", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-write-error-"));
    const resolvedRoot = await realpath(rootDir);
    const relativePath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    writeRace.path = join(resolvedRoot, relativePath);
    writeRace.code = "EIO";
    writeRace.message = "simulated evidence storage failure";

    try {
      await expect(collectYouTubeEvidence({
        rootDir,
        url: URL,
        runBrowser: async () => browserResult()
      })).rejects.toThrow("simulated evidence storage failure");
    } finally {
      writeRace.path = null;
      writeRace.code = "EEXIST";
      writeRace.message = "simulated concurrent evidence creation";
    }

    await expect(access(join(rootDir, relativePath))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("does not create a file when no official transcript is available", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-"));
    const result = await collectYouTubeEvidence({
      rootDir,
      url: URL,
      runBrowser: async () => ({ ...browserResult(), transcriptKind: null, segments: [] })
    });

    expect(result).toMatchObject({
      status: "NEEDS_TRANSCRIPT",
      relativePath: null,
      segmentCount: 0
    });
    await expect(access(join(rootDir, "private-inputs"))).rejects.toMatchObject({
      code: "ENOENT"
    });
  });

  it("rejects a private-inputs symlink that escapes the workspace", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-youtube-root-"));
    const outside = await mkdtemp(join(tmpdir(), "gym-coach-youtube-outside-"));
    await symlink(outside, join(rootDir, "private-inputs"), "dir");

    await expect(collectYouTubeEvidence({
      rootDir,
      url: URL,
      runBrowser: async () => browserResult()
    })).rejects.toThrow("OUTPUT_PATH_INVALID: private-inputs/ escaped the workspace");
  });
});
