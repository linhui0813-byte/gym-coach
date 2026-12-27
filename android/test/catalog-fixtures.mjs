import { afterEach } from "vitest";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { illustrationEntrySetHash } from "../../scripts/lib/illustration-catalog.mjs";
import { illustrationImagePath } from "../../src/illustration-data.mjs";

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

async function fixture({ exclude, duplicate, renameSource, omitImages, missingList, back } = {}) {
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
  for (const file of ["content/sources.json", "content/vocabularies.json"]) {
    await put(file, JSON.parse(await readFile(file)));
  }
  const entries = [];
  const others = back ? ["One-arm machine pulldown", "Wide-grip cable pulldown"] : [duplicate ?? "alpha", "Zulu"];
  for (const [i, name] of [originalSourceName, ...others].entries()) {
    const key = i ? "spike-00000000-0000-0000-0000-" + String(i).padStart(12, "0") : id;
    const art = image(key, pixel(i));
    await put("content/illustration-assets/" + art.src.slice("/media/illustrations/".length), pixel(i));
    const lats = back && i > 0;
    entries.push({ id: key, name, equipment: lats && i === 2 ? "Cable" : "Machine",
      muscles: [lats ? "Latissimus dorsi" : "Quadriceps"], image: art,
      classification: { sourceName: name, group: lats ? "back" : "legs", subgroup: lats ? "lats" : "quadriceps" } });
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

const rows = body => body.trimEnd().split("\n").slice(5).map(line => line.split("\t"));
const label = field => Buffer.from(field, "base64").toString("utf8");

export { id, originalSourceName, displayName, sha, pin, image, roots, pixel, png, display, options,
  fixture, rows, label };
