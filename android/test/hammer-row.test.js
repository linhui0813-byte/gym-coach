import { afterAll, beforeAll, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { illustrationEntrySetHash } from "../../scripts/lib/illustration-catalog.mjs";
import { illustrationImagePath } from "../../src/illustration-data.mjs";
import { routineFixture, sourceRegistry } from "../../tests/helpers/routine-fixtures.js";
import { projectLegPress } from "../catalog.mjs";

const published = "02edbcccf2351a7f9ccd0f8b21f37b7bafd3b4231fcdee34554f54dd617deb2d";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const pin = entry => sha(JSON.stringify(entry, (_, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
const uuid = n => "spike-00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const press = "the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw:1:6";
const paired = "Chest-supported plate-loaded row";
const name = "Hammer Strength Row";
const id = uuid(101);
const image = (key, bytes) => ({ src: illustrationImagePath(key, sha(bytes)), sha256: sha(bytes) });
const tail = art => art.src.slice("/media/illustrations/".length);
const rows = body => body.slice(0, -1).split("\n").slice(5).map(line => line.split("\t"));
const decode = value => Buffer.from(value, "base64").toString("utf8");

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

const png = pixel(101);
const entry = { id, name, equipment: "Plate-Loaded Chest-Supported Row Machine",
  muscles: ["Middle trapezius", "Rhomboids", "Posterior deltoids", "Latissimus dorsi", "Biceps brachii"],
  classification: { sourceName: name, group: "back", subgroup: "upper-middle-back" }, image: image(id, png) };
const options = { entry, entrySha256: pin(entry), png, version: 3, commit: "a".repeat(40) };
const folder = await mkdtemp(join(tmpdir(), "hammer-"));
const root = join(folder, "repo");
afterAll(() => rm(folder, { recursive: true, force: true }));

async function put(path, value) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), Buffer.isBuffer(value) || typeof value === "string" ? value : JSON.stringify(value));
}
const registryPath = "content/exercise-illustrations.json";
const listPath = "content/exercise-blacklist.json";
const routinePath = `data/routines/${press.split(":")[0]}.json`;
const blacklist = { blacklistVersion: 1, entries: [] };
const registry = entries => ({ registryVersion: 1, entries, approval: {
  mode: "direct_hui", approvedBy: "Hui", approvedAt: "2000-01-01", previewDigest: sha("fixture"),
  entrySetSha256: illustrationEntrySetHash(entries) } });
const routine = routineFixture({ id: press.split(":")[0], status: "published" });
const originalSourceName = "Single-leg 45-degree leg press";
const entries = Array.from({ length: 98 }, (_, i) => {
  const key = i ? uuid(i) : press;
  const title = [originalSourceName, paired, "alpha", "Zulu"][i] ?? "Exercise " + i;
  return { id: key, name: title, equipment: "Machine", muscles: [i ? "Lats" : "Quadriceps"],
    classification: { sourceName: title, group: i ? "back" : "legs", subgroup: i ? "upper-middle-back" : "quadriceps" },
    image: image(key, pixel(i)) };
});
let previousPayload;
beforeAll(async () => {
  const block = routine.blocks[0];
  block.exercises = Array.from({ length: 6 }, (_, i) => ({ ...block.exercises[0], order: i + 1,
    name: i === 5 ? originalSourceName : "Fixture " + i }));
  await put("content/sources.json", sourceRegistry());
  await put("content/vocabularies.json", JSON.parse(await readFile("content/vocabularies.json")));
  await put(routinePath, routine);
  await put(registryPath, registry(entries));
  await put(listPath, blacklist);
  await put("android/resources.json", { version: 1, commit: "b".repeat(40) });
  for (const [i, card] of entries.entries()) await put("content/illustration-assets/" + tail(card.image), pixel(i));
  const corrected = { id: press, originalSourceName, displayName: "45-degree leg press", equipment: "Machine",
    group: "legs", subgroup: "quadriceps", muscles: ["Quadriceps"], image: image(press, pixel(100)) };
  const result = await projectLegPress(root, { entry: corrected, entrySha256: pin(corrected), png: pixel(100),
    version: 2, commit: "c".repeat(40) });
  previousPayload = result.payload;
  options.previousSigned = "ZmFrZQ==\n" + previousPayload;
});

it("rejects a structurally valid 98-card revision 2 with a different body before signing", async () => {
  const previous = join(folder, "previous");
  await writeFile(previous, options.previousSigned);
  await writeFile(join(folder, "input"), JSON.stringify(entry));
  await writeFile(join(folder, "png"), png);
  await writeFile(join(folder, "pin"), pin(entry));
  const attempt = spawnSync("sh", ["android/stage-hammer-row.sh", previous, join(folder, "output"),
    join(folder, "input"), join(folder, "png"), join(folder, "pin"), "3", options.commit], { encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: folder, TMPDIR: tmpdir() } });
  expect(attempt.status).toBe(1);
  expect(attempt.stderr).toMatch(/baseline/i);
  await expect(readFile(join(folder, "output"))).rejects.toMatchObject({ code: "ENOENT" });
});

// Only the disposable copy trusts the synthetic snapshot. Production has no override.
let project;
beforeAll(async () => {
  for (const path of ["src", "scripts", "android/catalog.mjs", "android/leg-press.mjs",
    "android/catalog-stage.sh", "android/stage-hammer-row.sh", "android/src", "android/tools"])
    await symlink(resolve(path), join(root, path));
  const code = await readFile("android/hammer-row.mjs", "utf8");
  expect(code).toContain(published);
  await put("android/hammer-row.mjs", code.replace(published, sha(previousPayload)));
  const file = pathToFileURL(join(root, "android/hammer-row.mjs")).href;
  const { projectHammerRow } = await import(/* @vite-ignore */ file);
  project = changes => projectHammerRow(root, { ...options, ...changes });
});

it("adds just the pinned Back card, preserving all previous fields except rank, twice", async () => {
  const result = await project();
  const { payload } = result;
  expect(result).toEqual({ previousPayload, payload });
  expect(await project({ previousSigned: Buffer.from(options.previousSigned),
    entry: Object.fromEntries(Object.entries(entry).reverse()) })).toEqual(result);
  const before = rows(previousPayload), after = rows(payload);
  const ids = [...before.map(r => r[0]), id].sort();
  expect(payload.split("\n").slice(0, 5)).toEqual(["gym-coach-illustrations-v1",
    "io.github.linhui0813byte.gymcoach", "3", sha(ids.join("\n") + "\n"), "99"]);
  expect(after.map(r => r[0])).toEqual(ids);
  const withoutRank = row => row.filter((_, i) => i !== 5);
  expect(after.filter(r => r[0] !== id).map(withoutRank)).toEqual(before.map(withoutRank));
  const card = after.find(r => r[0] === id);
  expect(card.slice(1, 4)).toEqual([tail(entry.image), sha(png), String(png.length)]);
  expect(card[4]).toBe(before[0][4].split("b".repeat(40))[0] + options.commit + "/content/illustration-assets/" + tail(entry.image));
  expect(card[6]).toBe("back");
  expect(card.slice(7).map(decode)).toEqual([name, entry.equipment, ...entry.muscles]);
  after.sort((a, b) => a[5] - b[5]);
  expect(after.map(r => +r[5])).toEqual(ids.map((_, i) => i + 1));
  for (const group of [null, "back"]) {
    const names = after.filter(r => !group || r[6] === group).map(r => decode(r[7]));
    expect(names).toEqual([...names].sort((a,b) => a.toLowerCase().localeCompare(b.toLowerCase(), "en")));
    expect(names).toContain(paired);
    expect(names).toContain(name);
  }
  expect(decode(after.find(r => r[0] === press)[7])).toBe("45-degree leg press");
});

it("requires the exact envelope body including final LF, a higher revision and a full commit", async () => {
  for (const previousSigned of [undefined, previousPayload, "\n" + previousPayload, "bad!\n" + previousPayload,
    options.previousSigned.trimEnd(), options.previousSigned.replace("\n2\n", "\n3\n"),
    options.previousSigned.replace("b".repeat(40), "f".repeat(40)), options.previousSigned + "\n"])
    await expect(project({ previousSigned })).rejects.toThrow(/baseline/i);
  for (const version of [undefined, 1, 2, 3.1, "3", 2147483648])
    await expect(project({ version })).rejects.toThrow(/revision/i);
  for (const commit of [undefined, "HEAD", "a".repeat(39), "A".repeat(40)])
    await expect(project({ commit })).rejects.toThrow(/commit|revision/i);
});

it("checks the independent whole-entry pin and exact display even for re-pinned changes", async () => {
  for (const entrySha256 of [undefined, sha(JSON.stringify(entry)), sha("old")])
    await expect(project({ entrySha256 })).rejects.toThrow(/pin/i);
  const moved = { ...entry, id: uuid(102), image: image(uuid(102), png) };
  await expect(project({ entry: moved })).rejects.toThrow(/pin/i);
  for (const change of [{ id: "fixture:1:1", image: image("fixture:1:1", png) },
    { id: "spike-invalid", image: image("spike-invalid", png) }, { name: paired },
    { equipment: "Machine" }, { muscles: entry.muscles.toReversed() },
    ...[{ group: "legs" }, { subgroup: null }, { sourceName: paired }, { extra: true }]
      .map(mod => ({ classification: { ...entry.classification, ...mod } })),
    { originalSourceName: paired }, { approved: true }, { image: { ...entry.image, src: "/x" } }]) {
    const changed = { ...entry, ...change };
    await expect(project({ entry: changed, entrySha256: pin(changed) })).rejects.toThrow(/display|standalone/i);
  }
});

it("rejects missing, oversized, corrupt, changed and reused images including the bilateral correction", async () => {
  await expect(project({ png: undefined })).rejects.toThrow(/image/i);
  await expect(project({ png: pixel(102) })).rejects.toThrow(/image/i);
  const damaged = Buffer.from(png);
  damaged[42] ^= 1;
  for (const bytes of [pixel(0), pixel(1), pixel(100), damaged, png.subarray(0, -12), Buffer.alloc(64),
    Buffer.concat([png, Buffer.alloc(16 * 1024 * 1024)])]) {
    const changed = { ...entry, image: image(id, bytes) };
    await expect(project({ entry: changed, entrySha256: pin(changed), png: bytes })).rejects.toThrow(/image/i);
  }
});

it("fails closed on exclusions, duplicate sources and drift in the validated library", async () => {
  const other = { ...entry, id: uuid(1), image: image(uuid(1), png) };
  await expect(project({ entry: other, entrySha256: pin(other) })).rejects.toThrow(/duplicate/i);
  try {
    await rm(join(root, listPath));
    await expect(project()).rejects.toThrow(/exercise-blacklist/);
    for (const mod of [{ id }, { name }, { aliases: ["ＨＡＭＭＥＲ strength-row"] }, { name: paired }]) {
      await put(listPath, { ...blacklist, entries: [{ id: uuid(108), name: "Excluded", aliases: [],
        excludedBy: "Hui", excludedAt: "2000-01-01", reason: "test", ...mod }] });
      await expect(project()).rejects.toThrow(/excluded|missing|baseline/i);
    }
    await put(listPath, blacklist);
    for (const mod of [{ name }, { aliases: ["Hammer Strength-ROW"] }]) {
      const changed = structuredClone(routine);
      Object.assign(changed.blocks[0].exercises[0], mod);
      await put(routinePath, changed);
      await expect(project()).rejects.toThrow(/duplicate/i);
    }
    await put(routinePath, { ...routine, status: "draft" });
    await expect(project()).rejects.toThrow();
    await put(routinePath, routine);
    for (const title of ["Hammer Strength-Row", "Other row"]) {
      const altered = structuredClone(entries);
      altered[1].name = altered[1].classification.sourceName = title;
      await put(registryPath, registry(altered));
      await expect(project()).rejects.toThrow(/duplicate|missing|baseline/i);
    }
    const drift = structuredClone(entries);
    drift[2].equipment = "Cable";
    await put(registryPath, registry(drift));
    await expect(project()).rejects.toThrow(/baseline/i);
    await put(registryPath, { ...registry(entries), approval: null });
    await expect(project()).rejects.toThrow(/approval/i);
  } finally {
    await put(registryPath, registry(entries));
    await put(listPath, blacklist);
    await put(routinePath, routine);
  }
});

it("stages only from an authenticated predecessor and a retained local blob, never bootstrap or overwrite", async () => {
  const env = { PATH: process.env.PATH, JAVA_HOME: process.env.JAVA_HOME, TMPDIR: tmpdir(), HOME: folder,
    GC_STORE_PASS_FILE: join(folder, "test-pass"), GC_KEYSTORE: join(folder, "test.p12") };
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
  git("init", "-q");
  const path = "content/illustration-assets/" + tail(entry.image);
  async function retain(bytes) {
    await put(path, bytes);
    git("add", "--", path);
    git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  }
  const wrong = await retain(pixel(103)), commit = await retain(png);
  const previous = join(folder, "signed"), output = join(folder, "next");
  const files = ["entry.json", "pixel.png", "pin.txt"].map(f => join(folder, f));
  await writeFile(files[0], JSON.stringify(entry));
  await writeFile(files[1], png);
  function stage(prior, revision = commit) {
    return spawnSync("sh", ["android/stage-hammer-row.sh", prior, output, ...files, "3", revision],
      { cwd: root, env, encoding: "utf8" });
  }
  expect(stage("--first").stderr).toMatch(/previous signed/i);
  await writeFile(previous, options.previousSigned);
  await writeFile(files[2], sha("stale"));
  expect(stage(previous).stderr).toMatch(/pin mismatch/i);
  await writeFile(files[2], pin(entry) + "\n");
  expect(stage(previous, wrong).stderr).toMatch(/does not contain approved bytes/);
  const oid = git("rev-parse", commit + ":" + path);
  expect(stage(previous, oid).stderr).toMatch(/pinned Git commit/i);
  const blob = join(root, ".git/objects", oid.slice(0, 2), oid.slice(2));
  const saved = await readFile(blob);
  await rm(blob);
  expect(stage(previous).stderr).toMatch(/cat-file/);
  await writeFile(blob, saved);
  await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });

  // Exercise FeedTool itself with a fresh disposable identity outside the fixture repo.
  await writeFile(env.GC_STORE_PASS_FILE, "test-only\n");
  const key = ["-alias", "gymcoach", "-keystore", env.GC_KEYSTORE, "-storepass:file", env.GC_STORE_PASS_FILE];
  execFileSync("keytool", ["-genkeypair", ...key, "-storetype", "PKCS12", "-keyalg", "RSA",
    "-keysize", "2048", "-validity", "1", "-dname", "CN=Fixture"], { env, stdio: "pipe" });
  env.GC_SIGNER_SHA256 = sha(execFileSync("keytool", ["-exportcert", ...key], { env }));
  const forged = stage(previous);
  expect(forged.status).not.toBe(0);
  expect(forged.stderr).toMatch(/signature/i);
  await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
  await put("body", previousPayload);
  execFileSync("sh", ["-ec", 'android="$PWD/android"; out="$1"; . "$android/tools/signing.sh"; compile_signer; feed_tool --resources body "$2" --first',
    "fixture", folder, join(folder, "valid")], { env, cwd: root });
  const valid = join(folder, "valid");
  const success = stage(valid);
  expect(success.status, success.stderr).toBe(0);
  const signed = await readFile(output, "utf8");
  expect(signed.slice(signed.indexOf("\n") + 1)).toBe((await project({ commit })).payload);
  expect(stage(valid).stderr).toMatch(/FileAlreadyExists/);
  expect(await readFile(output, "utf8")).toBe(signed);
}, 30000);

it("keeps setup opt-in, restores after failure, retries one image and preserves both drafts offline", async () => {
  await put("before", previousPayload);
  await put("after", (await project()).payload);
  await put("content/illustration-assets/" + tail(image(press, pixel(100))), pixel(100));
  await put("new.png", png);
  execFileSync("javac", ["-encoding", "UTF-8", "-d", root, ...[
    "src/Update", "src/ResourceManifest", "src/ResourceStore", "src/Coach", "src/WorkoutStore",
    "src/SavedRows", "src/DraftStore", "src/CatalogPolicy", "src/CatalogSync", "test/ResourceTest", "test/HammerRowTest"
  ].map(file => "android/" + file + ".java")]);
  execFileSync("java", ["-cp", root, "io.github.linhui0813byte.gymcoach.HammerRowTest", root, id, uuid(1), press]);
}, 30000);

const pulldownName = "Scissor-Style Lat Pulldown";
function pulldownInput(key = uuid(102), bytes = pixel(102)) {
  const card = { id: key, name: pulldownName, equipment: "Machine", muscles: ["Latissimus dorsi"],
    classification: { sourceName: pulldownName, group: "back", subgroup: "lats" }, image: image(key, bytes) };
  return { entry: card, entrySha256: pin(card), png: bytes, commit: "d".repeat(40) };
}
const pulldown = pulldownInput();
const hammer = { entry, png, entrySha256: pin(entry), commit: options.commit };

async function combined(changes = {}) {
  const file = pathToFileURL(join(root, "android/combined-back.mjs")).href;
  const { projectCombinedBack } = await import(/* @vite-ignore */ file);
  return projectCombinedBack(root, { previousSigned: Buffer.from(options.previousSigned), version: 3,
    hammer, pulldown, ...changes });
}

beforeAll(async () => {
  for (const file of ["android/combined-back.mjs", "android/scissor-pulldown.mjs"])
    await put(file, (await readFile(file, "utf8")).replace(published, sha(previousPayload)));
});

it("projects both Back cards once, preserving all 98 rows except rank and sorting the final 100", async () => {
  const result = await combined();
  expect(await combined()).toEqual(result);
  expect(result.previousPayload).toBe(previousPayload);
  const before = rows(previousPayload), after = rows(result.payload);
  const ids = [...before.map(r => r[0]), id, pulldown.entry.id].sort();
  expect(result.payload.split("\n").slice(0, 5)).toEqual(["gym-coach-illustrations-v1",
    "io.github.linhui0813byte.gymcoach", "3", sha(ids.join("\n") + "\n"), "100"]);
  expect(after.map(r => r[0])).toEqual(ids);
  const withoutRank = row => row.filter((_, i) => i !== 5);
  expect(after.filter(r => r[0] !== id && r[0] !== pulldown.entry.id).map(withoutRank)).toEqual(before.map(withoutRank));
  expect(decode(after.find(r => r[0] === press)[7])).toBe("45-degree leg press");
  for (const { entry: card, png: bytes, commit } of [hammer, pulldown]) {
    const added = after.find(r => r[0] === card.id);
    const path = tail(card.image);
    expect(added.slice(1, 5)).toEqual([path, sha(bytes), String(bytes.length),
      `https://raw.githubusercontent.com/linhui0813-byte/gym-coach/${commit}/content/illustration-assets/${path}`]);
    expect(added[6]).toBe("back");
    expect(added.slice(7).map(decode)).toEqual([card.name, card.equipment, ...card.muscles]);
  }
  const names = after.sort((a, b) => a[5] - b[5]).map(row => decode(row[7]));
  expect(after.map(row => +row[5])).toEqual(ids.map((_, i) => i + 1));
  expect(names).toEqual([...names].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), "en")));
  expect((await combined({ version: 4 })).payload).toBe(result.payload.replace("\n3\n", "\n4\n"));
});

it("rejects partial, stale, altered and independently pinned but conflicting Back additions", async () => {
  for (const version of [2, 3.5, 2147483648]) await expect(combined({ version })).rejects.toThrow(/revision/i);
  await expect(combined({ previousSigned: Buffer.from(options.previousSigned.trimEnd()) })).rejects.toThrow(/baseline/i);
  for (const [key, input] of Object.entries({ hammer, pulldown })) {
    await expect(combined({ [key]: undefined })).rejects.toThrow();
    for (const change of [{ commit: "HEAD" }, { png: pixel(103) }, { entrySha256: sha("stale") }])
      await expect(combined({ [key]: { ...input, ...change } })).rejects.toThrow(/commit|revision|image|pin/i);
    const changed = { ...input.entry, equipment: "Cable" };
    await expect(combined({ [key]: { ...input, entry: changed, entrySha256: pin(changed) } })).rejects.toThrow(/display/i);
  }
  await expect(combined({ pulldown: pulldownInput(id) })).rejects.toThrow(/duplicate|conflict/i);
  await expect(combined({ pulldown: pulldownInput(uuid(102), png) })).rejects.toThrow(/image/i);
  await expect(combined({ pulldown: pulldownInput(uuid(102), pixel(100)) })).rejects.toThrow(/image/i);
});

it("stages both Back additions together only with both retained blobs and an authenticated predecessor", async () => {
  const env = { PATH: process.env.PATH, JAVA_HOME: process.env.JAVA_HOME, TMPDIR: tmpdir(), HOME: folder,
    GC_STORE_PASS_FILE: join(folder, "pair-pass"), GC_KEYSTORE: join(folder, "pair.p12") };
  const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
  git("init", "-q");
  async function retain(input, bytes) {
    const path = "content/illustration-assets/" + tail(input.entry.image);
    await put(path, bytes);
    git("add", "--", path);
    git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  }
  await retain(hammer, pixel(105));
  const first = await retain(hammer, png);
  await retain(hammer, pixel(104));
  const second = await retain(pulldown, pulldown.png);
  async function files(input, commit) {
    const paths = ["entry", "png", "pin"].map(key => join(folder, input.entry.id + key));
    await writeFile(paths[0], JSON.stringify(input.entry));
    await writeFile(paths[1], input.png);
    await writeFile(paths[2], input.entrySha256 + "\n");
    return [...paths, commit];
  }
  const left = await files(hammer, first), right = await files(pulldown, second);
  const previous = join(folder, "pair-prior"), output = join(folder, "pair-next");
  await put("pair-body", previousPayload);
  await writeFile(env.GC_STORE_PASS_FILE, "test-only\n");
  const key = ["-alias", "gymcoach", "-keystore", env.GC_KEYSTORE, "-storepass:file", env.GC_STORE_PASS_FILE];
  execFileSync("keytool", ["-genkeypair", ...key, "-storetype", "PKCS12", "-keyalg", "RSA",
    "-keysize", "2048", "-validity", "1", "-dname", "CN=Fixture"], { env, stdio: "pipe" });
  env.GC_SIGNER_SHA256 = sha(execFileSync("keytool", ["-exportcert", ...key], { env }));
  execFileSync("sh", ["-ec", 'android="$PWD/android"; out="$1"; . "$android/tools/signing.sh"; compile_signer; feed_tool --resources pair-body "$2" --first',
    "fixture", folder, previous], { env, cwd: root });
  const stage = (prior = previous, a = left, b = right) => spawnSync("sh", ["android/catalog-stage.sh", prior,
    output, "--combined-back", "3", ...a, ...b], { cwd: root, env, encoding: "utf8" });
  const success = stage();
  expect(success.status, success.stderr).toBe(0);
  const signed = await readFile(output, "utf8");
  expect(signed.slice(signed.indexOf("\n") + 1)).toBe((await combined({ hammer: { ...hammer, commit: first },
    pulldown: { ...pulldown, commit: second } })).payload);
  expect(stage().stderr).toMatch(/FileAlreadyExists/);
  expect(await readFile(output, "utf8")).toBe(signed);
  await rm(output);
  expect(stage("--first").stderr).toMatch(/previous signed/i);
  expect(stage(previous, left, []).status).not.toBe(0);
  expect(stage(previous, left.with(3, second)).stderr).toMatch(/does not contain approved bytes/);
  expect(stage(previous, left, right.with(3, first)).stderr).toMatch(/does not contain approved bytes/);
  expect(stage(previous, left, right.with(2, left[2])).stderr).toMatch(/pin mismatch/i);
  await writeFile(previous, options.previousSigned);
  expect(stage().stderr).toMatch(/signature/i);
  await expect(readFile(output)).rejects.toMatchObject({ code: "ENOENT" });
}, 30000);
