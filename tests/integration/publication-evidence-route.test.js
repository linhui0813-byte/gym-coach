import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { routineFixture } from "../helpers/routine-fixtures.js";

const SCRIPT = fileURLToPath(
  new URL("../../scripts/route-publication-evidence.mjs", import.meta.url)
);
const VIDEO_ID = "LoHmZh_qOE8";
const CANONICAL_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;

async function writeFixture(rootDir, relativePath, content) {
  const path = join(rootDir, relativePath);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
  return path;
}

function transcript({ videoId = VIDEO_ID, canonicalUrl = CANONICAL_URL } = {}) {
  return JSON.stringify({
    evidenceVersion: 1,
    status: "READY_FOR_EXTRACTION",
    capturedAt: "2026-08-31T15:21:02.679Z",
    source: {
      platform: "youtube",
      videoId,
      url: canonicalUrl,
      videoTitle: "The ULTIMATE Guide to Aesthetics",
      channelName: "Fixture",
      durationSeconds: 1093,
      transcriptKind: "youtube-visible"
    },
    segments: [{ startSeconds: 1, text: "Fixture transcript" }],
    warnings: []
  });
}

function candidate({ videoId = VIDEO_ID, canonicalUrl = CANONICAL_URL } = {}) {
  const fixture = routineFixture();
  return routineFixture({
    source: {
      ...fixture.source,
      videoId,
      url: canonicalUrl
    }
  });
}

function observation({ videoId = VIDEO_ID, canonicalUrl = CANONICAL_URL } = {}) {
  return [
    `# Manual observation: ${videoId}`,
    "",
    `- Canonical URL: ${canonicalUrl}`,
    `- Video ID: ${videoId}`,
    "- Video title: The ULTIMATE Guide to Aesthetics",
    "- Channel name: Fixture",
    "- Observer: cto through Ego Browser",
    "- Authorization reference: publish-routine-fixture",
    "- Observation date: 2026-08-31",
    "- Coverage: Start-to-finish playback completed from 00:00 through 18:13.",
    "",
    "## Ordered factual observations",
    "",
    "1. Pull-up at 01:15."
  ].join("\n");
}

async function runRoute(rootDir, args, envelope) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: rootDir });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (exitCode) => resolve({ exitCode, stdout, stderr }));
    child.stdin.end(envelope === undefined ? "" : `${JSON.stringify(envelope)}\n`);
  });
}

async function snapshotFiles(rootDir) {
  const privateDir = join(rootDir, "private-inputs");
  const names = (await readdir(privateDir)).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [
    name,
    await readFile(join(privateDir, name), "utf8")
  ])));
}

describe("publication evidence route CLI", () => {
  it.each([
    ["missing channel", "- Channel name: Fixture", ""],
    ["blank channel", "- Channel name: Fixture", "- Channel name:   "],
    ["wrapped channel", "- Channel name: Fixture", "- Channel name:\nFixture"],
    ["duplicate channel", "- Channel name: Fixture", "- Channel name: Fixture\n- Channel name: Other"],
    ["missing title", "- Video title: The ULTIMATE Guide to Aesthetics", ""],
    ["legacy page title", "- Video title:", "- Page title:"],
    ["overlong title", "- Video title: The ULTIMATE Guide to Aesthetics", `- Video title: ${"a".repeat(201)}`],
    ["overlong channel", "- Channel name: Fixture", `- Channel name: ${"a".repeat(121)}`]
  ])("rejects observation metadata with %s before extraction", async (_, original, replacement) => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-metadata-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, transcriptPath, transcript());
    await writeFixture(rootDir, observationPath, observation().replace(original, replacement));
    const before = await snapshotFiles(rootDir);

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL, "--input", transcriptPath,
      "--input-type", "authorized_transcript", "--observation", observationPath
    ], { status: "NEEDS_OBSERVATION", candidate: null, warnings: [] });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("EVIDENCE_ROUTE_OBSERVATION_METADATA_INVALID");
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it.each(["NEEDS_OBSERVATION", "NEEDS_TRANSCRIPT"])(
    "checks existing transcript metadata even after %s",
    async (status) => {
      const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-mismatch-"));
      const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
      const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
      await writeFixture(rootDir, transcriptPath, transcript());
      for (const [original, replacement] of [
        ["- Channel name: Fixture", "- Channel name: Other"],
        ["- Video title: The ULTIMATE Guide to Aesthetics", "- Video title: Other"]
      ]) {
        await writeFixture(rootDir, observationPath, observation().replace(original, replacement));
        const before = await snapshotFiles(rootDir);
        const result = await runRoute(rootDir, [
          "--url", CANONICAL_URL, "--input", transcriptPath,
          "--input-type", "authorized_transcript", "--observation", observationPath
        ], { status, candidate: null, warnings: [] });
        expect(result.exitCode).toBe(1);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain("EVIDENCE_ROUTE_OBSERVATION_METADATA_MISMATCH");
        expect(await snapshotFiles(rootDir)).toEqual(before);
      }
    }
  );

  it("checks saved observation metadata without an extractor envelope or file writes", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-check-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, transcriptPath, transcript());
    await writeFixture(rootDir, observationPath, observation());
    const before = await snapshotFiles(rootDir);
    const args = [
      "--check-observation", "--url", CANONICAL_URL,
      "--input", observationPath, "--input-type", "manual_observation"
    ];
    for (const extra of [[], ["--transcript", transcriptPath]]) {
      const result = await runRoute(rootDir, [...args, ...extra]);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toBe("");
      expect(JSON.parse(result.stdout)).toEqual({
        status: "OBSERVATION_VALID", videoId: VIDEO_ID, canonicalUrl: CANONICAL_URL,
        authorizedInput: observationPath, inputType: "manual_observation"
      });
    }
    expect(await snapshotFiles(rootDir)).toEqual(before);

    await writeFixture(rootDir, observationPath, observation().replace("- Channel name: Fixture", ""));
    const missing = await runRoute(rootDir, args);
    expect(missing.exitCode).toBe(1);
    expect(missing.stdout).toBe("");
    expect(missing.stderr).toContain("EVIDENCE_ROUTE_OBSERVATION_METADATA_INVALID");
  });

  it.each(["mismatch", "malformed", "missing", "wrong video", "blank metadata", "path escape"])(
    "rejects %s transcript in saved-observation preflight", async (problem) => {
      const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-check-invalid-"));
      const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
      const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
      await writeFixture(rootDir, observationPath, observation());
      if (problem !== "missing") {
        const packet = JSON.parse(transcript());
        if (problem === "mismatch") packet.source.channelName = "Other";
        if (problem === "wrong video") packet.source.videoId = "ruuReFvE72M";
        if (problem === "blank metadata") packet.source.videoTitle = " ";
        await writeFixture(rootDir, transcriptPath, problem === "malformed" ? "not JSON" : JSON.stringify(packet));
      }
      const before = await snapshotFiles(rootDir);
      const result = await runRoute(rootDir, [
        "--check-observation", "--url", CANONICAL_URL,
        "--input", observationPath, "--input-type", "manual_observation",
        "--transcript", problem === "path escape" ? "../outside.json" : transcriptPath
      ]);
      expect(result.exitCode).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(problem === "mismatch"
        ? "EVIDENCE_ROUTE_OBSERVATION_METADATA_MISMATCH"
        : "EVIDENCE_ROUTE_INPUT_INVALID");
      expect(await snapshotFiles(rootDir)).toEqual(before);
    }
  );

  it("allows a complete observation when the transcript is absent", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-observation-only-"));
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, observationPath, observation());
    const before = await snapshotFiles(rootDir);
    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      "--input-type", "authorized_transcript", "--observation", observationPath
    ], { status: "NEEDS_TRANSCRIPT", candidate: null, warnings: [] });
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      action: "EXTRACT_OBSERVATION", authorizedInput: observationPath, terminal: false
    });
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it("keeps final extraction failure terminal after metadata has been completed", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-terminal-"));
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, observationPath, observation());
    const before = await snapshotFiles(rootDir);
    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL, "--input", observationPath,
      "--input-type", "manual_observation"
    ], { status: "SCHEMA_FAILED", candidate: null, warnings: [] });
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      action: "BLOCKED", authorizedInput: null, reason: "SCHEMA_FAILED", terminal: true
    });
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it("rejects malformed existing transcript instead of treating it as missing", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-malformed-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, transcriptPath, "not JSON");
    await writeFixture(rootDir, observationPath, observation());
    const before = await snapshotFiles(rootDir);
    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL, "--input", transcriptPath,
      "--input-type", "authorized_transcript", "--observation", observationPath
    ], { status: "NEEDS_TRANSCRIPT", candidate: null, warnings: [] });
    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("EVIDENCE_ROUTE_INPUT_INVALID");
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it("routes a missing transcript NEEDS_TRANSCRIPT result to observation", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-missing-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    await mkdir(join(rootDir, "private-inputs"), { recursive: true });

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript"
    ], {
      status: "NEEDS_TRANSCRIPT",
      candidate: null,
      warnings: ["The transcript is missing."]
    });

    expect(result).toEqual({
      exitCode: 0,
      stderr: "",
      stdout: `${JSON.stringify({
        routeVersion: 1,
        videoId: VIDEO_ID,
        canonicalUrl: CANONICAL_URL,
        action: "OBSERVE",
        authorizedInput: null,
        inputType: "authorized_transcript",
        reason: "NEEDS_OBSERVATION",
        terminal: false
      })}\n`
    });
    expect(await snapshotFiles(rootDir)).toEqual({});
  });

  it("normalizes a missing final input NEEDS_TRANSCRIPT result to terminal insufficiency", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-final-missing-"));
    const notesPath = `private-inputs/${VIDEO_ID}--authorized-notes.md`;
    await mkdir(join(rootDir, "private-inputs"), { recursive: true });

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", notesPath,
      "--input-type", "authorized_notes"
    ], {
      status: "NEEDS_TRANSCRIPT",
      candidate: null,
      warnings: ["The final evidence remains insufficient."]
    });

    expect(result).toEqual({
      exitCode: 0,
      stderr: "",
      stdout: `${JSON.stringify({
        routeVersion: 1,
        videoId: VIDEO_ID,
        canonicalUrl: CANONICAL_URL,
        action: "BLOCKED",
        authorizedInput: null,
        inputType: "authorized_notes",
        reason: "INSUFFICIENT_EVIDENCE",
        terminal: true
      })}\n`
    });
    expect(await snapshotFiles(rootDir)).toEqual({});
  });

  it("imports only a ready candidate bound to the delegated video", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-ready-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    await writeFixture(rootDir, transcriptPath, transcript());

    const matching = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript"
    ], {
      status: "READY_FOR_REVIEW",
      candidate: candidate(),
      warnings: []
    });
    expect(JSON.parse(matching.stdout)).toMatchObject({
      action: "IMPORT_DRAFT",
      authorizedInput: transcriptPath,
      videoId: VIDEO_ID,
      terminal: false
    });

    const mismatched = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript"
    ], {
      status: "READY_FOR_REVIEW",
      candidate: candidate({
        videoId: "a1B2c3D4e5F",
        canonicalUrl: "https://www.youtube.com/watch?v=a1B2c3D4e5F"
      }),
      warnings: []
    });
    expect(mismatched.exitCode).toBe(1);
    expect(mismatched.stdout).toBe("");
    expect(mismatched.stderr).toContain("EVIDENCE_ROUTE_INPUT_INVALID");
  });

  it("rejects a transcript packet for another video", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-transcript-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    await writeFixture(rootDir, transcriptPath, transcript({
      videoId: "ruuReFvE72M",
      canonicalUrl: "https://www.youtube.com/watch?v=ruuReFvE72M"
    }));

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript"
    ], {
      status: "NEEDS_OBSERVATION",
      candidate: null,
      warnings: ["Visual evidence is required."]
    });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("EVIDENCE_ROUTE_INPUT_INVALID: transcript source identity mismatch");
  });

  it("reuses an exact observation and writes no workflow state", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, transcriptPath, transcript());
    await writeFixture(rootDir, observationPath, observation());
    const before = await snapshotFiles(rootDir);

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript",
      "--observation", observationPath
    ], {
      status: "NEEDS_TRANSCRIPT",
      candidate: null,
      warnings: ["The transcript omits ordered workout structure."]
    });

    expect(result).toEqual({
      exitCode: 0,
      stderr: "",
      stdout: `${JSON.stringify({
        routeVersion: 1,
        videoId: VIDEO_ID,
        canonicalUrl: CANONICAL_URL,
        action: "EXTRACT_OBSERVATION",
        authorizedInput: observationPath,
        inputType: "manual_observation",
        reason: "NEEDS_OBSERVATION",
        terminal: false
      })}\n`
    });
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it.each([
    {
      label: "path escape",
      inputPath: "../outside.json",
      observationPath: null,
      expected: "EVIDENCE_ROUTE_PATH_INVALID"
    },
    {
      label: "mismatched observation",
      inputPath: `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      observationPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
      expected: "EVIDENCE_ROUTE_OBSERVATION_INVALID",
      mismatchedObservation: true
    },
    {
      label: "blank observation provenance",
      inputPath: `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      observationPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
      expected: "EVIDENCE_ROUTE_OBSERVATION_INVALID",
      blankObservationProvenance: true
    },
    {
      label: "prefixed observation identity",
      inputPath: `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      observationPath: `private-inputs/${VIDEO_ID}--manual-observation.md`,
      expected: "EVIDENCE_ROUTE_OBSERVATION_INVALID",
      prefixedObservationIdentity: true
    }
  ])("rejects $label before writes", async ({
    inputPath,
    observationPath,
    expected,
    mismatchedObservation,
    blankObservationProvenance,
    prefixedObservationIdentity
  }) => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-invalid-"));
    await writeFixture(
      rootDir,
      `private-inputs/${VIDEO_ID}--youtube-transcript.json`,
      transcript()
    );
    if (observationPath) {
      await writeFixture(
        rootDir,
        observationPath,
        mismatchedObservation
          ? observation({ videoId: "ruuReFvE72M", canonicalUrl: "https://www.youtube.com/watch?v=ruuReFvE72M" })
          : blankObservationProvenance
            ? observation()
              .replace("- Authorization reference: publish-routine-fixture", "- Authorization reference:")
              .replace("- Observation date: 2026-08-31", "- Observation date:")
          : prefixedObservationIdentity
            ? observation({
              videoId: `${VIDEO_ID}9`,
              canonicalUrl: `${CANONICAL_URL}9`
            })
          : observation()
      );
    }
    const before = await snapshotFiles(rootDir);
    const args = [
      "--url", CANONICAL_URL,
      "--input", inputPath,
      "--input-type", "authorized_transcript"
    ];
    if (observationPath) args.push("--observation", observationPath);

    const result = await runRoute(rootDir, args, {
      status: "NEEDS_OBSERVATION",
      candidate: null,
      warnings: ["Visual evidence is required."]
    });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(expected);
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });

  it.each([
    {
      label: "authorization reference",
      original: "- Authorization reference: publish-routine-fixture",
      wrapped: "- Authorization reference:\npublish-routine-fixture"
    },
    {
      label: "observation date",
      original: "- Observation date: 2026-08-31",
      wrapped: "- Observation date:\n2026-08-31"
    },
    {
      label: "coverage",
      original: "- Coverage: Start-to-finish playback completed from 00:00 through 18:13.",
      wrapped: "- Coverage:\nStart-to-finish playback completed from 00:00 through 18:13."
    }
  ])("rejects $label continued onto another line", async ({ original, wrapped }) => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-evidence-route-wrapped-"));
    const transcriptPath = `private-inputs/${VIDEO_ID}--youtube-transcript.json`;
    const observationPath = `private-inputs/${VIDEO_ID}--manual-observation.md`;
    await writeFixture(rootDir, transcriptPath, transcript());
    await writeFixture(rootDir, observationPath, observation().replace(original, wrapped));
    const before = await snapshotFiles(rootDir);

    const result = await runRoute(rootDir, [
      "--url", CANONICAL_URL,
      "--input", transcriptPath,
      "--input-type", "authorized_transcript",
      "--observation", observationPath
    ], {
      status: "NEEDS_OBSERVATION",
      candidate: null,
      warnings: ["Visual evidence is required."]
    });

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("EVIDENCE_ROUTE_OBSERVATION_INVALID");
    expect(await snapshotFiles(rootDir)).toEqual(before);
  });
});
