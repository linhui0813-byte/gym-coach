import { afterEach, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { illustrationEntrySetHash } from "../../scripts/lib/illustration-catalog.mjs";
import { illustrationImagePath } from "../../src/illustration-data.mjs";
import * as catalog from "../catalog.mjs";

const id = "the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw:1:6";
const originalSourceName = "Single-leg 45-degree leg press";
const displayName = "45-degree leg press";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const pin = entry => sha(JSON.stringify(entry, [...Object.keys(entry), "src", "sha256"].sort()));
const image = (key, bytes) => ({ src: illustrationImagePath(key, sha(bytes)), sha256: sha(bytes) });
const roots = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

// Generate tiny grayscale PNGs so the fixtures have distinct, decodable pixels.
function pixel(gray) {
  const int = n => { const bytes = Buffer.alloc(4); bytes.writeUInt32BE(n); return bytes; };
  function chunk(type, data) {
    const bytes = Buffer.concat([Buffer.from(type), data]);
    return Buffer.concat([int(data.length), bytes, int(crc32(bytes))]);
  }
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", Buffer.concat([int(1), int(1), Buffer.from([8, 0, 0, 0, 0])])),
    chunk("IDAT", deflateSync(Buffer.from([0, gray]))), chunk("IEND", Buffer.alloc(0))]);
}

const png = pixel(42);
const display = { id, originalSourceName, displayName, equipment: "Machine",
  group: "legs", subgroup: "quadriceps", muscles: ["Quadriceps"], image: image(id, png) };
const options = { entry: display, entrySha256: pin(display), png, version: 2, commit: "a".repeat(40) };

async function fixture({ exclude, duplicate, renameSource, omitImages, missingList } = {}) {
  const root = await mkdtemp(join(tmpdir(), "catalog-"));
  roots.push(root);
  async function put(path, value) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), Buffer.isBuffer(value) ? value : JSON.stringify(value));
  }
  const path = "data/routines/" + id.split(":")[0] + ".json";
  const routine = JSON.parse(await readFile(path));
  if (renameSource) routine.blocks[0].exercises[5].name = displayName;
  await put(path, routine);
  const entries = [];
  for (const [i, name] of [originalSourceName, duplicate ?? "alpha", "Zulu"].entries()) {
    const key = i ? "spike-00000000-0000-0000-0000-" + String(i).padStart(12, "0") : id;
    const art = image(key, pixel(i));
    await put("content/illustration-assets/" + art.src.slice("/media/illustrations/".length), pixel(i));
    entries.push({ id: key, name, equipment: "Machine", muscles: ["Quadriceps"], image: art,
      classification: { sourceName: name, group: "legs", subgroup: "quadriceps" } });
  }
  await put("content/exercise-illustrations.json", { registryVersion: 1, entries, approval: {
    mode: "direct_hui", approvedBy: "Hui", approvedAt: "2000-01-01", previewDigest: sha("fixture"),
    entrySetSha256: illustrationEntrySetHash(entries) } });
  if (!missingList) await put("content/exercise-blacklist.json", { blacklistVersion: 1, entries: exclude ?
    [{ id: "other:1:1", name: "Excluded", aliases: [], excludedBy: "Hui", excludedAt: "2000-01-01",
      reason: "fixture", ...exclude }] : [] });
  await put("android/resources.json", { version: 1, commit: "b".repeat(40), omitImages });
  return root;
}

const project = async (root, changes) => catalog.projectLegPress(root, { ...options, ...changes });
const rows = body => body.trimEnd().split("\n").slice(5).map(line => line.split("\t"));
const label = field => Buffer.from(field, "base64").toString("utf8");

it("changes one v1 binding and display rank without changing any IDs or other assets", async () => {
  const root = await fixture();
  const { previousPayload, payload } = await project(root);
  const before = rows(previousPayload), after = rows(payload);
  expect(payload.split("\n").slice(0, 5)).toEqual([
    "gym-coach-illustrations-v1", "io.github.linhui0813byte.gymcoach", "2", previousPayload.split("\n")[3], "3"]);
  expect(after.map(r => r[0])).toEqual(before.map(r => r[0]));
  expect(before.filter(r => r[0] === id).map(r => label(r[7]))).toEqual([originalSourceName]);
  const tail = display.image.src.slice("/media/illustrations/".length);
  const [row] = after.filter(r => r[0] === id);
  const base = before[0][4].split("b".repeat(40) + "/content/illustration-assets/")[0];
  expect(row.slice(0, 7)).toEqual([id, tail, sha(png), String(png.length),
    base + options.commit + "/content/illustration-assets/" + tail, "1", "legs"]);
  expect(row.slice(7).map(label)).toEqual([displayName, "Machine", "Quadriceps"]);
  after.forEach((r, i) => {
    if (r[0] !== id) expect(r).toEqual(before[i].map((v, j) => j === 5 ? r[5] : v));
  });
  expect(after.sort((a, b) => a[5] - b[5]).map(r => [r[5], label(r[7])]))
    .toEqual([["1", displayName], ["2", "alpha"], ["3", "Zulu"]]);
  const entry = { image: { sha256: sha(png), src: display.image.src }, ...Object.fromEntries(
    Object.entries(display).filter(([key]) => key !== "image").reverse()) };
  expect(await project(root, { entry })).toEqual({ previousPayload, payload });
});

it("rejects wrong identity, metadata, path or self-approval even with a matching digest", async () => {
  const root = await fixture();
  for (const change of [{ id: "other:1:1" }, { originalSourceName: displayName }, { displayName: "Leg press" },
    { equipment: "Sled" }, { group: "back" }, { subgroup: null }, { muscles: ["Glutes"] },
    { image: { ...display.image, src: "/elsewhere.png" } }, { approved: true }]) {
    const entry = { ...display, ...change };
    await expect(project(root, { entry, entrySha256: pin(entry) })).rejects.toThrow(/display/i);
  }
});

it("requires an independent canonical pin and a different, intact PNG", async () => {
  const root = await fixture();
  for (const entrySha256 of [undefined, sha("other"), sha(JSON.stringify(display))])
    await expect(project(root, { entrySha256 })).rejects.toThrow(/pin/i);
  await expect(project(root, { png: pixel(43) })).rejects.toThrow(/image/i);
  await expect(project(root, { png: pixel(43), entry: { ...display, image: image(id, pixel(43)) } }))
    .rejects.toThrow(/pin/i);
  for (const bytes of [pixel(0), Buffer.alloc(100), png.subarray(0, 24)]) {
    const entry = { ...display, image: image(id, bytes) };
    await expect(project(root, { entry, png: bytes, entrySha256: pin(entry) })).rejects.toThrow(/image/i);
  }
});

it("keeps source validation, exclusions and normalized duplicate checks mandatory", async () => {
  await expect(project(await fixture({ renameSource: true }))).rejects.toThrow(/ILLUSTRATION_SOURCE_MISMATCH/);
  await expect(project(await fixture({ missingList: true }))).rejects.toThrow(/exercise-blacklist.json/);
  for (const exclude of [{ id }, { name: originalSourceName }, { name: displayName },
    { aliases: ["４５ DEGREE LEG-PRESS"] }])
    await expect(project(await fixture({ exclude }))).rejects.toThrow(/excluded|missing/i);
  await expect(project(await fixture({ duplicate: "45 degree LEG PRESS" }))).rejects.toThrow(/duplicate/i);
  await expect(project(await fixture({ omitImages: [id] }))).rejects.toThrow(/omitted/i);
});

it("needs a higher compatible revision and a full asset commit", async () => {
  const root = await fixture();
  for (const version of [undefined, 0, 1, 1.5, 2147483648])
    await expect(project(root, { version })).rejects.toThrow(/revision/i);
  for (const commit of [undefined, "HEAD", "a".repeat(39)])
    await expect(project(root, { commit })).rejects.toThrow(/commit|revision/i);
});

it("refuses bootstrap, stale pins and unhosted PNGs before invoking a signer", async () => {
  const dir = await mkdtemp(join(tmpdir(), "staging-"));
  roots.push(dir);
  const files = ["entry", "png", "pin"].map(name => join(dir, name));
  const { commit, version } = JSON.parse(await readFile("android/resources.json"));
  await writeFile(files[0], JSON.stringify(display));
  await writeFile(files[1], png);
  await writeFile(files[2], sha("stale"));
  function stage(previous) {
    const result = spawnSync("sh", ["android/catalog-stage.sh", previous, join(dir, "new"),
      "--leg-press", ...files, String(version + 1), commit], { encoding: "utf8",
      env: { PATH: process.env.PATH, TMPDIR: tmpdir(), HOME: dir, GIT_NO_LAZY_FETCH: "1",
        GIT_DIR: process.env.GIT_DIR, GIT_WORK_TREE: process.env.GIT_WORK_TREE } });
    expect(result.status).toBe(1);
    return result.stderr;
  }
  expect(stage("--first")).toMatch(/previous signed/i);
  expect(stage(join(dir, "previous"))).toMatch(/display pin/i);
  await writeFile(files[2], pin(display) + "\n");
  expect(stage(join(dir, "previous"))).toMatch(/Pinned Git commit does not contain approved bytes/);
  expect(await readdir(dir)).toEqual(expect.not.arrayContaining(["new"]));
}, 30000);

it("applies the projected update once and reopens it offline with both drafts and saved order", async () => {
  const root = await fixture();
  const { previousPayload, payload } = await project(root);
  await writeFile(join(root, "previous"), previousPayload);
  await writeFile(join(root, "next"), payload);
  await writeFile(join(root, "replacement.png"), png);
  const compile = spawnSync("javac", ["-encoding", "UTF-8", "-d", root, ...[
    "src/Update", "src/ResourceManifest", "src/ResourceStore", "src/Coach", "src/WorkoutStore",
    "src/SavedRows", "src/DraftStore", "test/ResourceTest", "test/LegPressTest"
  ].map(name => "android/" + name + ".java")], { encoding: "utf8" });
  expect(compile.status, compile.stderr).toBe(0);
  const run = spawnSync("java", ["-cp", root, "io.github.linhui0813byte.gymcoach.LegPressTest", root, id],
    { encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
}, 30000);

it("rejects a damaged PNG even when its path and both digests describe the damaged file", async () => {
  const root = await fixture();
  const damaged = Buffer.from(png);
  damaged[42] ^= 1;
  const entry = { ...display, image: image(id, damaged) };
  await expect(project(root, { entry, png: damaged, entrySha256: pin(entry) })).rejects.toThrow(/image/i);
});
