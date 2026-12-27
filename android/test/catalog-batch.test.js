import { afterAll, beforeAll, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes, verify, X509Certificate } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { illustrationEntrySetHash } from "../../scripts/lib/illustration-catalog.mjs";
import { routineFixture, sourceRegistry } from "../../tests/helpers/routine-fixtures.js";
import { image, pixel, sha } from "./catalog-fixtures.mjs";

const dir = mkdtempSync(join(tmpdir(), "batch test-"));
const repo = join(dir, "repo");
const env = { PATH: process.env.PATH, JAVA_HOME: process.env.JAVA_HOME, HOME: dir, TMPDIR: dir,
  GC_STORE_PASS_FILE: join(dir, "password"), GC_KEYSTORE: join(dir, "test.p12") };
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const git = (...args) => execFileSync("git", args, { env, cwd: repo, encoding: "utf8" }).trim();
function put(file, bytes) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.isBuffer(bytes) || typeof bytes === "string" ? bytes : JSON.stringify(bytes));
}
const uuid = n => "spike-00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const groups = ["arms", "chest", "back", "glutes", "legs", "shoulders", "core"];
function item(n, name = `Trial ${n}`, id = uuid(n), png = pixel(n)) {
  return { png, entry: { id, name, classification: { sourceName: name, group: groups[n % 7], subgroup: null },
    equipment: `Tool ${n}`, muscles: ["Label A", "Label B " + n], image: image(id, png) } };
}
const old = Array.from({ length: 100 }, (_, i) => item(i, i ? `Middle ${i}` : "Corrected 45°", i ? uuid(i) : "circuit-routine:1:1"));
const batch = Array.from({ length: 20 }, (_, i) => item(i + 100, (i % 2 ? "Zulu " : "alpha ") + i));
const last = item(120, "Between");
const archived = item(200, "Registry only");
const list = join(repo, "content/exercise-blacklist.json");
const blacklist = { blacklistVersion: 1, entries: [{ id: uuid(500), name: "Excluded", aliases: ["Avoid this"],
  excludedBy: "Hui", excludedAt: "2000-01-01", reason: "Fixture" }] };
const asset = ({ entry }) => `content/illustration-assets/${entry.id.replaceAll(":", "_")}/v1-${entry.image.sha256.slice(0, 12)}.png`;
const encode = s => Buffer.from(s).toString("base64");
const pin = entry => sha(JSON.stringify(entry, (_, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));

// Reference wire model, independent of both Android formatters and their sorting code.
function body(items, revision) {
  const ids = items.map(i => i.entry.id).sort();
  const collator = new Intl.Collator("en", { sensitivity: "accent" });
  const ordered = items.toSorted((a, b) => collator.compare(a.entry.name, b.entry.name));
  const rows = ordered.map((record, i) => {
    const { entry: e, commit, png } = record;
    const binding = commit ? [asset(record).split("/").slice(2).join("/"), sha(png), png.length,
      `https://raw.githubusercontent.com/linhui0813-byte/gym-coach/${commit}/${asset(record)}`] : ["-", "-", 0, "-"];
    return [e.id, ...binding, i + 1, e.classification.group, ...[e.name, e.equipment, ...e.muscles].map(encode)].join("\t");
  });
  return ["gym-coach-illustrations-v1", "io.github.linhui0813byte.gymcoach", revision,
    sha(ids.map(id => id + "\n").join("")), items.length, ...rows.sort(), ""].join("\n");
}
let previous, publicKey;
function signed(payload) {
  const dest = mkdtempSync(join(dir, "signed-"));
  put(join(dest, "input"), payload);
  execFileSync("sh", ["-ec", 'android="$PWD/android"; out="$1"; . "$android/tools/signing.sh"; feed_tool --resources "$2/input" "$2/result" --first',
    "fixture", dir, dest], { cwd: repo, env });
  return readFileSync(join(dest, "result"));
}
beforeAll(() => {
  mkdirSync(join(repo, "android"), { recursive: true });
  for (const path of ["scripts", "src", "android/src", "android/tools"]) symlinkSync(resolve(path), join(repo, path));
  for (const file of readdirSync("android").filter(s => /\.(mjs|sh)$/.test(s)))
    copyFileSync(join("android", file), join(repo, "android", file));
  const entries = [archived.entry];
  put(join(repo, "content/exercise-illustrations.json"), { registryVersion: 1, entries, approval: {
    mode: "direct_hui", approvedBy: "Hui", approvedAt: "2000-01-01", previewDigest: sha("fixture"),
    entrySetSha256: illustrationEntrySetHash(entries) } });
  put(join(repo, "android/resources.json"), { version: 1, commit: "a".repeat(40) });
  put(join(repo, "content/sources.json"), sourceRegistry());
  put(join(repo, "content/vocabularies.json"), JSON.parse(readFileSync("content/vocabularies.json")));
  put(join(repo, "data/routines/circuit-routine.json"), routineFixture({ status: "published" }));
  put(list, blacklist);
  git("init", "-q");
  for (const records of [[...old.slice(0, -1), archived], batch.slice(0, 10), [...batch.slice(10), last]]) {
    for (const record of records) put(join(repo, asset(record)), record.png);
    git("add", "--", "content/illustration-assets");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
    const commit = git("rev-parse", "HEAD");
    for (const record of records) record.commit = commit;
  }
  put(env.GC_STORE_PASS_FILE, randomBytes(16).toString("hex") + "\n");
  const key = ["-alias", "gymcoach", "-keystore", env.GC_KEYSTORE, "-storepass:file", env.GC_STORE_PASS_FILE];
  execFileSync("keytool", ["-genkeypair", ...key, "-storetype", "PKCS12", "-keyalg", "RSA",
    "-keysize", "2048", "-validity", "1", "-dname", "CN=Fixture"], { env, stdio: "pipe" });
  const cert = execFileSync("keytool", ["-exportcert", ...key], { env });
  publicKey = new X509Certificate(cert).publicKey;
  env.GC_SIGNER_SHA256 = sha(cert);
  execFileSync("sh", ["-ec", 'android="$PWD/android"; out="$1"; . "$android/tools/signing.sh"; compile_signer', "fixture", dir], { cwd: repo, env });
  previous = signed(body(old, 17));
}, 30000);

function selection(prior, items) {
  return { predecessorSha256: sha(prior), additions: items.map(({ entry, png, commit }) => ({
    id: entry.id, entrySha256: pin(entry), pngSha256: sha(png), commit
  })) };
}
function run({ prior = previous, items = [last], approved = selection(prior, items), digest = sha(JSON.stringify(approved)),
  output, dry = false, signer = env.GC_SIGNER_SHA256, bootstrap = false, prepare } = {}) {
  const work = mkdtempSync(join(dir, "attempt-"));
  const file = name => join(work, name);
  put(file("previous"), prior);
  put(file("selection"), approved);
  put(file("entries"), items.map(i => i.entry));
  mkdirSync(file("images"));
  for (const { entry, png } of items) put(file(`images/${entry.id}.png`), png);
  prepare?.(file);
  output ??= file("out");
  const result = spawnSync("sh", ["android/stage-catalog-batch.sh", bootstrap ? "--first" : file("previous"),
    dry ? "--dry-run" : output, file("selection"), digest, file("entries"), file("images")],
  { cwd: repo, encoding: "utf8", env: { ...env, GC_SIGNER_SHA256: signer } });
  expect(result.error).toBeUndefined();
  return { ...result, output };
}
function reject(options, reason) {
  const result = run(options);
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toMatch(reason);
  expect(existsSync(result.output)).toBe(false);
}
function accept(options, expected) {
  const { status, stderr, output } = run(options);
  expect(status, stderr).toBe(0);
  const bytes = readFileSync(output);
  const lf = bytes.indexOf(10);
  const payload = bytes.subarray(lf + 1);
  expect(verify("sha256", payload, publicKey, Buffer.from(bytes.toString("ascii", 0, lf), "base64"))).toBe(true);
  expect(payload.toString()).toBe(expected);
  return { bytes, output };
}

it("stages signed 100 → 120 → 121, conserving every field except A–Z ranks, repeatably", () => {
  const approved = selection(previous, batch);
  const expected = body([...old, ...batch], 18);
  const first = accept({ items: batch, approved }, expected);
  const again = accept({ items: batch.toReversed(), approved }, expected);
  expect(again.bytes.equals(first.bytes)).toBe(true);
  const preview = run({ items: batch, dry: true, signer: "" });
  expect(preview.status, preview.stderr).toBe(0);
  expect(JSON.parse(preview.stdout)).toEqual({ version: 18, count: 120, payloadSha256: sha(expected) });
  expect(existsSync(preview.output)).toBe(false);
  accept({ prior: first.bytes }, body([...old, ...batch, last], 19));
  reject({ prior: first.bytes, items: batch, approved }, /predecessor/i);
  reject({ prior: first.bytes, items: [batch[0]] }, /conflict|duplicate/i);
  expect(run({ output: first.output }).status).toBe(1);
  expect(readFileSync(first.output).equals(first.bytes)).toBe(true);
}, 60000);

it("binds the exact envelope, not just version, body or ID set, and verifies signer and signature", () => {
  const approved = selection(previous, [last]);
  const fork = signed(body([{ ...old[0], entry: { ...old[0].entry, equipment: "Other" } }, ...old.slice(1)], 17));
  reject({ prior: fork, approved }, /predecessor/i);
  const forged = Buffer.from(previous);
  forged[0] = forged[0] === 65 ? 66 : 65;
  reject({ prior: forged, approved, dry: true }, /predecessor/i);
  reject({ prior: forged }, /signature/i);
  reject({ signer: sha("other signer") }, /signer/i);
  reject({ bootstrap: true }, /previous|predecessor/i);
  reject({ prior: previous.subarray(0, -1) }, /predecessor|baseline/i);
  reject({ prior: Buffer.alloc(1024 * 1024 + 1) }, /limit|large|size/i);
}, 30000);

it("rejects coherent truncation and substitution even when the incoming set agrees with the edited selection", () => {
  const digest = sha(JSON.stringify(selection(previous, batch)));
  reject({ items: batch.slice(1), digest }, /selection.*pin/i);
  reject({ items: [last, ...batch.slice(1)], digest }, /selection.*pin/i);
  reject({ digest: "" }, /pin/i);
  const approved = selection(previous, batch);
  reject({ items: batch.slice(1), approved }, /selection/i);
  reject({ items: [...batch, last], approved }, /selection/i);
  reject({ items: [last, ...batch.slice(1)], approved }, /selection/i);
  reject({ items: [batch[1], ...batch.slice(1)], approved }, /duplicate|selection/i);
  reject({ items: [last, last] }, /duplicate|selection/i);
  reject({ items: [] }, /empty|selection/i);
  reject({ prepare: file => put(file("images/extra.png"), last.png) }, /images|png/i);
}, 30000);

it("pins even non-wire classification and rejects malformed or self-approved displays", () => {
  const approved = selection(previous, [batch[0]]);
  const change = mod => [{ ...batch[0], entry: { ...batch[0].entry, ...mod } }];
  const group = batch[0].entry.classification;
  reject({ approved, items: change({ classification: { ...group, subgroup: "lats" } }) }, /display pin/i);
  reject({ approved, items: change({ muscles: ["Different"] }) }, /display pin/i);
  for (const mod of [{ approved: true }, { classification: { ...group, subgroup: "abs" } },
    { image: { ...batch[0].entry.image, src: "/x" } }, { equipment: "A\u0000B" }, { muscles: [] }])
    reject({ items: change(mod) }, /illustration|display/i);
  reject({ items: [{ ...item(130, "Test", "tuple:1:1"), commit: last.commit }] }, /standalone|selection/i);
}, 30000);

it("rejects live, peer, source, registry and blacklist conflicts even with matching approvals", () => {
  const candidate = (...args) => ({ ...item(121, ...args), commit: last.commit });
  for (const other of [old[1], old.at(-1), archived, batch[0]]) {
    const peers = other === batch[0] ? [other] : [];
    for (const conflict of [candidate("Unique", other.entry.id), candidate(other.entry.name.toUpperCase().replace(" ", "-")),
      ...(other.commit ? [candidate("Unique", uuid(121), other.png)] : [])])
      reject({ items: [...peers, conflict] }, /duplicate|conflict/i);
  }
  for (const name of ["Ｃorrected 45-degree", "Goblet-Squat", "DUMBBELL Squat", "ＡＶＯＩＤ_this", "Excluded"])
    reject({ items: [candidate(name)] }, /excluded|duplicate|conflict/i);
  reject({ items: [candidate("Other", uuid(500))] }, /excluded/i);
  try {
    rmSync(list);
    reject({}, /blacklist/i);
    put(list, { ...blacklist, entries: [{ ...blacklist.entries[0], id: uuid(10) }] });
    reject({}, /excluded/i);
  } finally { put(list, blacklist); }
}, 60000);

it("checks actual PNGs and retained objects, not just input digests or a Git tree entry", () => {
  const file = `images/${last.entry.id}.png`;
  reject({ prepare: path => rmSync(path(file)) }, /images|png/i);
  reject({ prepare: path => put(path(file), pixel(180)) }, /image|png/i);
  const damaged = Buffer.from(last.png);
  damaged[42] ^= 1;
  for (const png of [damaged, last.png.subarray(0, -12), Buffer.alloc(16 * 1024 * 1024 + 1)])
    reject({ items: [{ ...item(120, "Between", uuid(120), png), commit: last.commit }] }, /image|png|large/i);
  const oid = git("rev-parse", last.commit + ":" + asset(last));
  for (const commit of ["HEAD", batch[0].commit, oid])
    reject({ items: [batch[0], { ...last, commit }] }, /commit|retained/i);
  const blob = join(repo, ".git/objects", oid.slice(0, 2), oid.slice(2));
  const saved = readFileSync(blob);
  try {
    rmSync(blob);
    reject({}, /cat-file|blob|retained/i);
  } finally { put(blob, saved); }
}, 30000);

it("stops at signed v1 count and revision limits without bootstrapping", () => {
  reject({ prior: signed(body([], 1)) }, /empty|predecessor/i);
  reject({ prior: signed(body(old, 2147483647)) }, /revision/i);
  const many = Array.from({ length: 999 }, (_, i) => item(2000 + i));
  const full = accept({ prior: signed(body(many, 66)) }, body([...many, last], 67));
  reject({ prior: full.bytes, items: [batch[0]] }, /limit|count|1000/i);
}, 30000);

it("does not accept ambiguous selection or display fields, disclose invalid input, or write a dry-run file", () => {
  const approved = selection(previous, [last]);
  const ambiguous = JSON.stringify(approved).replace('{"id"', '{"id":"other","id"');
  reject({ digest: sha(ambiguous), prepare: file => put(file("selection"), ambiguous) }, /selection/i);
  reject({ prepare: file => put(file("entries"), JSON.stringify([last.entry]).replace('{"id"', '{"id":"other","id"')) }, /candidate/i);
  approved.additions[0].pngSha256 = sha("wrong");
  reject({ approved }, /image pin/i);
  const malformed = run({ prepare: file => put(file("entries"), 'not-JSON-test-sentinel') });
  expect(malformed.status).toBe(1);
  expect(malformed.stderr).not.toContain("sentinel");
  expect(existsSync(malformed.output)).toBe(false);
  expect(run({ dry: true }).status).toBe(0);
  expect(existsSync(join(repo, "--dry-run"))).toBe(false);
}, 30000);

it("counts keys rather than punctuation inside JSON strings", () => {
  const entry = { ...last.entry, equipment: 'Bar: "A" \\ A:B' };
  const preview = run({ items: [{ ...last, entry }], dry: true });
  expect(preview.status, preview.stderr).toBe(0);
});
