import { existsSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, writeFile, symlink } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseGrokReviewStream, runGrokReview, prepareGrokRuntime } from "../../scripts/lib/grok-review.mjs";
import { acceptQwenReview, importDraft, promoteRoutine } from "../../scripts/lib/content-pipeline.mjs";
import { INPUT_TEXT, routineFixture, sourceRegistry, VIDEO_ID } from "../helpers/routine-fixtures.js";

const sha256 = value => createHash("sha256").update(value).digest("hex");
const checks = ["sourceIdentity", "routineMetadata", "exerciseOrder", "exerciseIdentity", "prescriptions", "timestamps", "movementCues", "safety"];
const resultFor = candidate => ({ reviewSchemaVersion: 2, verdict: "approve", summary: "The exact evidence supports the draft.",
  checks: Object.fromEntries(checks.map(key => [key, "supported"])),
  exerciseChecks: candidate.blocks.flatMap(b => b.exercises).map(e => ({ name: e.name, status: "supported", evidenceRef: "00:10", note: "Named in the supplied evidence." })), blockedReasons: [] });
function streamFor(result, mutate = events => events) {
  const text = JSON.stringify(result);
  return mutate([
    { type: "system", subtype: "init", session_id: "session-fixture", model: "grok-fixture", permissionMode: "plan", tools: [], mcp_servers: [], skills: [] },
    { type: "assistant", session_id: "session-fixture", message: { model: "grok-fixture", content: [{ type: "text", text }], stop_reason: "end_turn" } },
    { type: "result", subtype: "success", is_error: false, session_id: "session-fixture", num_turns: 1, stop_reason: "end_turn", result: text }
  ]).map(e => JSON.stringify(e)).join("\n");
}
async function workspace() {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-grok-review-"));
  await mkdir(join(rootDir, "private-inputs"));
  await mkdir(join(rootDir, "content"));
  await mkdir(join(rootDir, "docs"));
  await writeFile(join(rootDir, "private-inputs", "input.txt"), INPUT_TEXT);
  await writeFile(join(rootDir, "content", "sources.json"), JSON.stringify(sourceRegistry()));
  await writeFile(join(rootDir, "docs", "grok-routine-review-prompt.md"), "Review the two supplied evidence documents. Return the version-2 review JSON object.");
  const candidate = routineFixture({ inputSha256: sha256(INPUT_TEXT) });
  const imported = await importDraft({ rootDir, inputText: JSON.stringify({ status: "READY_FOR_REVIEW", candidate, warnings: [] }) });
  return { rootDir, candidate, inputPath: "private-inputs/input.txt", draftPath: imported.relativePath };
}

describe("bounded Grok evidence review", () => {
  it("accepts an audited tool-free stream and rejects tools, extra rounds, and incomplete output", () => {
    const result = resultFor(routineFixture());
    expect(parseGrokReviewStream(streamFor(result)).rawOutput).toBe(JSON.stringify(result));
    for (const mutate of [
      events => { events[0].tools = ["read_file"]; return events; },
      events => { events[0].mcp_servers = [{ name: "unexpected" }]; return events; },
      events => { events[1].message.content.push({ type: "server_tool_use", name: "web_search" }); return events; },
      events => { events[2].num_turns = 2; return events; },
      events => { events[2].stop_reason = "max_tokens"; return events; },
      events => { events[2].session_id = "another-session"; return events; },
      events => events.slice(0, 2)
    ]) expect(() => parseGrokReviewStream(streamFor(result, mutate))).toThrow("GROK_REVIEW");
  });

  it("imports a real-file Grok review with its actual provider and preserves Qwen compatibility", async () => {
    const fixture = await workspace();
    const originalDraft = await readFile(join(fixture.rootDir, fixture.draftPath));
    const wrapper = await runGrokReview({ ...fixture, execute: async ({ cwd, promptPath, args }) => {
      expect(cwd.startsWith(fixture.rootDir)).toBe(false);
      const prompt = await readFile(promptPath, "utf8");
      expect(prompt).toContain(JSON.stringify(INPUT_TEXT));
      expect(prompt).toContain(JSON.stringify(originalDraft.toString()));
      expect(args).toContain("--no-memory");
      // The real live qualification verifies zero tools. This additionally
      // guards the CLI parser edge case: an empty allowlist means no filter.
      expect(args[args.indexOf("--tools") + 1]).toBe("read_file");
      expect(args[args.indexOf("--disallowed-tools") + 1].split(",")).toContain("read_file");
      return { code: 0, stdout: streamFor(resultFor(fixture.candidate)) };
    } });
    expect(await readFile(join(fixture.rootDir, fixture.draftPath))).toEqual(originalDraft);
    const accepted = await acceptQwenReview({ rootDir: fixture.rootDir,
      inputPath: join(fixture.rootDir, fixture.inputPath), draftPath: join(fixture.rootDir, fixture.draftPath), wrapperText: JSON.stringify(wrapper) });
    const review = JSON.parse(await readFile(join(fixture.rootDir, accepted.reviewRelativePath), "utf8"));
    const reviewed = JSON.parse(await readFile(join(fixture.rootDir, fixture.draftPath), "utf8"));
    expect(review.reviewer).toBe("grok-through-local-runner");
    expect(reviewed.review.reviewedBy).toBe("Grok through local runner");
    await expect(promoteRoutine({ rootDir: fixture.rootDir, inputPath: join(fixture.rootDir, fixture.inputPath),
      draftPath: join(fixture.rootDir, fixture.draftPath), reviewPath: join(fixture.rootDir, accepted.reviewRelativePath) }))
      .resolves.toMatchObject({ relativePath: "data/routines/circuit-routine.json" });
  });

  it("rejects changed source bytes, forged job records, and symlinked targets", async () => {
    const fixture = await workspace();
    await expect(runGrokReview({ ...fixture, execute: async () => {
      await writeFile(join(fixture.rootDir, fixture.inputPath), "changed");
      return { code: 0, stdout: streamFor(resultFor(fixture.candidate)) };
    } })).rejects.toThrow("GROK_REVIEW_TARGET_CHANGED");
    await writeFile(join(fixture.rootDir, fixture.inputPath), INPUT_TEXT);
    const wrapper = await runGrokReview({ ...fixture, execute: async () => ({ code: 0, stdout: streamFor(resultFor(fixture.candidate)) }) });
    const forged = { ...wrapper, rawOutput: JSON.stringify({ ...resultFor(fixture.candidate), summary: "forged" }) };
    await expect(acceptQwenReview({ rootDir: fixture.rootDir, inputPath: join(fixture.rootDir, fixture.inputPath),
      draftPath: join(fixture.rootDir, fixture.draftPath), wrapperText: JSON.stringify(forged) }))
      .rejects.toThrow("GROK_REVIEW_JOB_MISMATCH");
    await symlink(join(fixture.rootDir, fixture.inputPath), join(fixture.rootDir, "private-inputs", "link.txt"));
    await expect(runGrokReview({ ...fixture, inputPath: "private-inputs/link.txt", execute: async () => { throw new Error("must not run"); } }))
      .rejects.toThrow("GROK_REVIEW_TARGET_INVALID");
  });
  it("retains a failed protocol job without retrying or changing the draft", async () => {
    const fixture = await workspace();
    const before = await readFile(join(fixture.rootDir, fixture.draftPath));
    let calls = 0;
    await expect(runGrokReview({ ...fixture, execute: async () => {
      calls++;
      return { code: 0, stdout: streamFor(resultFor(fixture.candidate), events => { events[0].tools = ["read_file"]; return events; }) };
    } })).rejects.toThrow("GROK_REVIEW_TOOL_BOUNDARY_INVALID");
    expect(calls).toBe(1);
    expect(await readFile(join(fixture.rootDir, fixture.draftPath))).toEqual(before);
    const jobs = await readdir(join(fixture.rootDir, "private-inputs/grok-review-jobs"));
    expect(jobs).toHaveLength(1);
    const job = JSON.parse(await readFile(join(fixture.rootDir, "private-inputs/grok-review-jobs", jobs[0]), "utf8"));
    expect(job.status).toBe("failed");
    expect(job.protocolSummary[0].tools).toEqual(["read_file"]);
    expect(JSON.stringify(job)).not.toContain(INPUT_TEXT);
  });

  it("rejects stale reviewed bytes and unknown providers", async () => {
    const fixture = await workspace();
    const wrapper = await runGrokReview({ ...fixture, execute: async () => ({ code: 0, stdout: streamFor(resultFor(fixture.candidate)) }) });
    const accept = value => acceptQwenReview({ rootDir: fixture.rootDir, inputPath: join(fixture.rootDir, fixture.inputPath),
      draftPath: join(fixture.rootDir, fixture.draftPath), wrapperText: JSON.stringify(value) });
    await expect(accept({ ...wrapper, provider: "unknown" })).rejects.toThrow("REVIEW_PROVIDER_INVALID");
    await writeFile(join(fixture.rootDir, fixture.draftPath), JSON.stringify({ ...fixture.candidate, title: "Changed title" }));
    await expect(accept(wrapper)).rejects.toThrow("GROK_REVIEW_TARGET_CHANGED");
  });

  it("preserves Grok evidence identity and meaning through a zero-tool mechanical repair", async () => {
    const fixture = await workspace();
    const valid = resultFor(fixture.candidate);
    const malformed = structuredClone(valid);
    malformed.exerciseChecks[0].order = 1;
    const evidenceReview = await runGrokReview({ ...fixture, execute: async () => ({ code: 0, stdout: streamFor(malformed) }) });
    const makeRepair = result => runGrokReview({ rootDir: fixture.rootDir,
      repair: { result: malformed, schema: valid, failureSignatures: ["exerciseChecks[0].order:unexpected"] },
      execute: async ({ promptPath }) => {
        const prompt = await readFile(promptPath, "utf8");
        expect(prompt).not.toContain(INPUT_TEXT);
        return { code: 0, stdout: streamFor(result) };
      } });
    const repair = await makeRepair(valid);
    expect(repair.authorizedTargets).toEqual([]);
    const accept = repairAttempts => acceptQwenReview({ rootDir: fixture.rootDir, inputPath: join(fixture.rootDir, fixture.inputPath),
      draftPath: join(fixture.rootDir, fixture.draftPath), wrapperText: JSON.stringify({ contractRepairSchemaVersion: 1, evidenceReview, repairAttempts }) });
    await expect(accept([repair, repair, repair])).rejects.toThrow("QWEN_REPAIR_LIMIT");
    const changed = await makeRepair({ ...valid, summary: "Changed semantic summary" });
    await expect(accept([changed])).rejects.toThrow("QWEN_REPAIR_SEMANTIC_DELTA");
    const accepted = await accept([repair]);
    const record = JSON.parse(await readFile(join(fixture.rootDir, accepted.reviewRelativePath), "utf8"));
    expect(record).toMatchObject({ reviewer: "grok-through-local-runner", jobId: evidenceReview.jobId,
      contractRepair: { repairJobIds: [repair.jobId] } });
  });

  it("validates real evidence paths before starting the qualified CLI", async () => {
    await expect(promisify(execFile)(process.execPath, ["scripts/review-with-grok.mjs", "--input", "private-inputs/absent.txt",
      "--draft", "data/drafts/absent.json"], { cwd: process.cwd() })).rejects.toMatchObject({ stderr: "GROK_REVIEW_TARGET_INVALID\n" });
  });

  it.skipIf(process.platform !== "darwin" || !existsSync(join(homedir(), ".grok/config.toml")) || !existsSync(join(homedir(), ".claude.json")))("denies legacy global Grok configuration to the actual sandboxed process", async () => {
    const stage = await mkdtemp(join(tmpdir(), "gym-grok-isolation-test-"));
    try {
      const runtime = await prepareGrokRuntime(stage, process.cwd());
      const script = "const f=require('node:fs');try{const fd=f.openSync(process.argv[1],'r');f.closeSync(fd);process.exitCode=7}catch(e){if(!['EACCES','EPERM'].includes(e.code))process.exitCode=8}";
      for (const name of [".grok/config.toml", ".claude.json"]) {
        await expect(promisify(execFile)(runtime.command, [...runtime.prefix.slice(0, -1), process.execPath, "-e", script,
          join(homedir(), name)], { env: runtime.env, cwd: stage })).resolves.toMatchObject({ stdout: "" });
      }
    } finally { await (await import("node:fs/promises")).rm(stage, { recursive: true, force: true }); }
  });

});
