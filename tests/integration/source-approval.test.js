import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { approveSource } from "../../scripts/lib/content-pipeline.mjs";

const VIDEO_ID = "mzLUHqZ6YFE";
const URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`;
const EVIDENCE_REF = "chat-publication-instruction:test-001";

function approval(videoId, overrides = {}) {
  return {
    allowMultipleRoutines: false,
    approvedAt: "2026-08-20",
    approvedBy: "Hui",
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    evidenceRef: `chat-publication-instruction:${videoId}`,
    platform: "youtube",
    status: "approved",
    videoId,
    ...overrides
  };
}

async function workspace(sources = []) {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-coach-source-approval-"));
  await mkdir(join(rootDir, "content"), { recursive: true });
  await writeFile(
    join(rootDir, "content", "sources.json"),
    `${JSON.stringify({ registryVersion: 1, sources }, null, 2)}\n`
  );
  return rootDir;
}

async function registryBytes(rootDir) {
  return readFile(join(rootDir, "content", "sources.json"), "utf8");
}

describe("source approval", () => {
  it("creates and rereads one exact canonical source approval", async () => {
    const rootDir = await workspace();
    try {
      const result = await approveSource({
        rootDir,
        url: `https://youtu.be/${VIDEO_ID}?si=test`,
        evidenceRef: EVIDENCE_REF,
        clock: () => new Date("2026-08-24T10:30:00.000Z")
      });

      expect(result).toMatchObject({
        status: "approved",
        result: "created",
        videoId: VIDEO_ID,
        relativePath: "content/sources.json"
      });
      expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.parse(await registryBytes(rootDir))).toEqual({
        registryVersion: 1,
        sources: [{
          allowMultipleRoutines: false,
          approvedAt: "2026-08-24",
          approvedBy: "Hui",
          canonicalUrl: URL,
          evidenceRef: EVIDENCE_REF,
          platform: "youtube",
          status: "approved",
          videoId: VIDEO_ID
        }]
      });
      expect((await readdir(join(rootDir, "content"))).sort()).toEqual(["sources.json"]);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("treats canonical variants as a byte-preserving no-op on later dates", async () => {
    const existing = approval(VIDEO_ID, {
      approvedAt: "2026-08-24",
      evidenceRef: EVIDENCE_REF
    });
    const rootDir = await workspace([existing]);
    try {
      const before = await registryBytes(rootDir);
      for (const url of [
        `https://m.youtube.com/watch?v=${VIDEO_ID}&feature=share`,
        `https://www.youtube.com/shorts/${VIDEO_ID}`
      ]) {
        const result = await approveSource({
          rootDir,
          url,
          evidenceRef: EVIDENCE_REF,
          clock: () => new Date("2026-09-30T23:59:59.000Z")
        });
        expect(result).toMatchObject({ result: "unchanged", videoId: VIDEO_ID });
        expect(await registryBytes(rootDir)).toBe(before);
      }
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it.each([
    [{ url: "http://www.youtube.com/watch?v=mzLUHqZ6YFE", evidenceRef: EVIDENCE_REF }, "INVALID_YOUTUBE_URL"],
    [{ url: "https://example.com/watch?v=mzLUHqZ6YFE", evidenceRef: EVIDENCE_REF }, "INVALID_YOUTUBE_URL"],
    [{ url: URL, evidenceRef: "" }, "SOURCE_APPROVAL_EVIDENCE_REF_INVALID"],
    [{ url: URL, evidenceRef: "private-inputs/source.txt" }, "SOURCE_APPROVAL_EVIDENCE_REF_INVALID"],
    [{ url: URL, evidenceRef: "line-one\nline-two" }, "SOURCE_APPROVAL_EVIDENCE_REF_INVALID"],
    [{ url: URL, evidenceRef: `x${"a".repeat(200)}` }, "SOURCE_APPROVAL_EVIDENCE_REF_INVALID"],
    [{ url: URL, evidenceRef: EVIDENCE_REF, approvedBy: "Mallory" }, "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"],
    [{ url: URL, evidenceRef: EVIDENCE_REF, approvedAt: "2030-01-01" }, "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"],
    [{ url: URL, evidenceRef: EVIDENCE_REF, allowMultipleRoutines: true }, "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"],
    [{ url: URL, evidenceRef: EVIDENCE_REF, replace: true }, "SOURCE_APPROVAL_REPLACEMENT_FORBIDDEN"]
  ])("rejects invalid or caller-controlled input without writing: %j", async (options, code) => {
    const rootDir = await workspace();
    try {
      const before = await registryBytes(rootDir);
      await expect(approveSource({ rootDir, ...options })).rejects.toThrow(code);
      expect(await registryBytes(rootDir)).toBe(before);
      expect((await readdir(join(rootDir, "content"))).sort()).toEqual(["sources.json"]);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it.each([
    { evidenceRef: "chat-publication-instruction:different" },
    { approvedBy: "Another person" },
    { status: "pending" },
    { allowMultipleRoutines: true },
    { canonicalUrl: `https://youtu.be/${VIDEO_ID}` },
    { approvalBasis: "legacy-basis" }
  ])("fails closed for same-video approval conflicts: %j", async (override) => {
    const rootDir = await workspace([approval(VIDEO_ID, {
      evidenceRef: EVIDENCE_REF,
      ...override
    })]);
    try {
      const before = await registryBytes(rootDir);
      await expect(approveSource({ rootDir, url: URL, evidenceRef: EVIDENCE_REF }))
        .rejects.toThrow(`SOURCE_APPROVAL_CONFLICT: ${VIDEO_ID}`);
      expect(await registryBytes(rootDir)).toBe(before);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it.each([
    "{",
    "{}",
    JSON.stringify({ registryVersion: 2, sources: [] }),
    JSON.stringify({ registryVersion: 1, sources: "not-an-array" }),
    JSON.stringify({ registryVersion: 1, sources: [approval("AAAAAAAAAAA"), approval("AAAAAAAAAAA")] })
  ])("preserves malformed or duplicate registry bytes: %s", async (bytes) => {
    const rootDir = await workspace();
    try {
      await writeFile(join(rootDir, "content", "sources.json"), bytes);
      await expect(approveSource({ rootDir, url: URL, evidenceRef: EVIDENCE_REF }))
        .rejects.toThrow(/SOURCE_(?:REGISTRY_INVALID|APPROVAL_CONFLICT)/);
      expect(await registryBytes(rootDir)).toBe(bytes);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("preserves unrelated approvals and produces stable ordering and bytes", async () => {
    const rootDir = await workspace([
      approval("zzzzzzzzzzz"),
      approval("AAAAAAAAAAA")
    ]);
    try {
      await approveSource({
        rootDir,
        url: URL,
        evidenceRef: EVIDENCE_REF,
        clock: () => new Date("2026-08-24T10:30:00.000Z")
      });
      const first = await registryBytes(rootDir);
      const parsed = JSON.parse(first);
      expect(parsed.sources.map(({ videoId }) => videoId)).toEqual([
        "AAAAAAAAAAA",
        VIDEO_ID,
        "zzzzzzzzzzz"
      ]);
      expect(parsed.sources).toHaveLength(3);

      await approveSource({ rootDir, url: URL, evidenceRef: EVIDENCE_REF });
      expect(await registryBytes(rootDir)).toBe(first);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("never reports two concurrent creations while storing only one", async () => {
    const rootDir = await workspace();
    try {
      const requests = [
        { url: URL, evidenceRef: EVIDENCE_REF },
        {
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          evidenceRef: "chat-publication-instruction:test-002"
        }
      ];
      const settled = await Promise.allSettled(requests.map((request) =>
        approveSource({ rootDir, ...request, clock: () => new Date("2026-08-24T10:30:00.000Z") })
      ));
      const created = settled
        .filter(({ status }) => status === "fulfilled")
        .map(({ value }) => value.videoId)
        .sort();
      const rejected = settled.filter(({ status }) => status === "rejected");
      const stored = JSON.parse(await registryBytes(rootDir)).sources
        .map(({ videoId }) => videoId)
        .sort();

      expect(stored).toEqual(created);
      expect(created.length + rejected.length).toBe(2);
      for (const result of rejected) {
        expect(result.reason.message).toMatch(/^SOURCE_APPROVAL_(?:BUSY|CONCURRENT_MODIFICATION)/);
      }
      expect((await readdir(join(rootDir, "content"))).sort()).toEqual(["sources.json"]);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});

describe("source approval CLI", () => {
  it("writes machine-readable output through the real process", async () => {
    const rootDir = await workspace();
    try {
      const result = spawnSync(process.execPath, [
        resolve("scripts/approve-source.mjs"),
        "--url",
        URL,
        "--evidence-ref",
        EVIDENCE_REF
      ], { cwd: rootDir, encoding: "utf8" });

      expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
      expect(JSON.parse(result.stdout)).toMatchObject({
        status: "approved",
        result: "created",
        videoId: VIDEO_ID,
        relativePath: "content/sources.json"
      });
      expect(JSON.parse(await registryBytes(rootDir)).sources[0]).toMatchObject({
        approvedBy: "Hui",
        videoId: VIDEO_ID,
        evidenceRef: EVIDENCE_REF
      });
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });

  it("exits non-zero without changing bytes for unsafe input", async () => {
    const rootDir = await workspace();
    try {
      const before = await registryBytes(rootDir);
      const result = spawnSync(process.execPath, [
        resolve("scripts/approve-source.mjs"),
        "--url",
        URL,
        "--evidence-ref",
        "private-inputs/secret.txt"
      ], { cwd: rootDir, encoding: "utf8" });

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toMatch(/^SOURCE_APPROVAL_EVIDENCE_REF_INVALID/);
      expect(await registryBytes(rootDir)).toBe(before);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  });
});
