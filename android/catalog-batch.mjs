import { createHash } from "node:crypto";
import { lstat, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { routineExerciseEntries } from "../scripts/lib/illustration-catalog.mjs";
import { STANDALONE_EXERCISE_ID } from "../src/exercise-id.mjs";
import { exactKeys, validateIllustrationEntries } from "../src/illustration-data.mjs";
import { formatResourceRows, readLibrary, resourceRows, verifyRetainedAsset } from "./catalog.mjs";
import { checkDisplayPin, checkImage } from "./leg-press.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const MiB = 1024 * 1024;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

async function read(path, limit, label) {
  const file = await lstat(path);
  if (!file.isFile() || file.size > limit) throw new Error(`Invalid or oversized ${label}`);
  const bytes = await readFile(path);
  if (bytes.length !== file.size) throw new Error(`Changed ${label}`);
  return bytes;
}

// JSON.parse keeps only the last occurrence of a repeated key. In valid JSON,
// every colon outside a string must account for exactly one surviving member.
function parse(bytes, label) {
  try {
    const text = utf8.decode(bytes);
    let members = 0;
    const value = JSON.parse(text, (_, obj) => {
      if (obj && typeof obj === "object" && !Array.isArray(obj)) members += Object.keys(obj).length;
      return obj;
    });
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      if (quoted && text[i] === "\\") i++;
      else if (text[i] === '"') quoted = !quoted;
      else if (!quoted && text[i] === ":") members--;
    }
    if (members === 0) return value;
  } catch {
    // Do not echo snippets of malformed input in diagnostics.
  }
  throw new Error(`Invalid or ambiguous ${label} JSON`);
}

function approvals(bytes, pin) {
  if (sha(bytes) !== pin) throw new Error("Selection pin mismatch");
  const selection = parse(bytes, "selection");
  if (!exactKeys(selection, ["predecessorSha256", "additions"]) || !digest(selection.predecessorSha256) ||
      !Array.isArray(selection.additions) || !selection.additions.length || selection.additions.length > 1000)
    throw new Error("Invalid or empty selection");
  const pins = new Map();
  for (const item of selection.additions) {
    if (!exactKeys(item, ["id", "entrySha256", "pngSha256", "commit"]) ||
        typeof item.id !== "string" || !STANDALONE_EXERCISE_ID.test(item.id) ||
        !digest(item.entrySha256) || !digest(item.pngSha256) ||
        typeof item.commit !== "string" || !/^[0-9a-f]{40}$/.test(item.commit))
      throw new Error("Invalid selection ID, hash or commit");
    if (pins.has(item.id)) throw new Error("Duplicate selection ID");
    pins.set(item.id, item);
  }
  return { pins, predecessorSha256: selection.predecessorSha256 };
}

// This is a projection, not authentication. FeedTool checks the signature and v1
// contract on this same snapshot and compares the exact baseline before signing.
function predecessor(bytes, expected) {
  if (sha(bytes) !== expected) throw new Error("Predecessor pin mismatch");
  const lf = bytes.indexOf(10);
  const signature = bytes.toString("latin1", 0, lf);
  if (lf < 1 || lf > 2048 || Buffer.from(signature, "base64").toString("base64") !== signature)
    throw new Error("Invalid predecessor signature line");
  const baseline = utf8.decode(bytes.subarray(lf + 1));
  const lines = baseline.split("\n");
  const version = Number(lines[2]) + 1;
  if (!Number.isSafeInteger(version) || version < 2 || version > 2147483647)
    throw new Error("Invalid or exhausted catalog revision");
  if (lines.pop() !== "" || lines.length <= 5 || lines.length > 1005) throw new Error("Invalid or empty predecessor");
  const cards = lines.slice(5).map(line => {
    const fields = line.split("\t");
    if (fields.length < 10 || fields.length > 21) throw new Error("Invalid predecessor row");
    return { sourceKey: fields[0], binding: fields.slice(1, 5), group: fields[6],
      name: utf8.decode(Buffer.from(fields[7], "base64")), labels: fields.slice(8) };
  });
  if (formatResourceRows(cards, version - 1) !== baseline) throw new Error("Noncanonical predecessor");
  return { baseline, version, cards };
}

// Cover both the registry's punctuation folding and the Android degree spelling.
function names({ name, aliases = [] }) {
  return [name, ...aliases].flatMap(value => {
    const text = value.normalize("NFKC").toLowerCase();
    return [text, text.replaceAll("°", "degree")].map(s => s.replace(/[^\p{L}\p{N}]/gu, ""));
  });
}

function checkConflicts({ registry, routines, blacklist }, cards, entries) {
  const sources = routineExerciseEntries(routines);
  validateIllustrationEntries(entries, sources);
  const excludedIds = new Set(blacklist.entries.map(e => e.id));
  const excludedNames = new Set(blacklist.entries.flatMap(names));
  for (const entry of [...cards, ...entries]) {
    if (excludedIds.has(entry.sourceKey ?? entry.id) || names(entry).some(n => excludedNames.has(n)))
      throw new Error("Excluded exercise in predecessor or additions");
  }
  const ids = new Set([...registry.entries.map(e => e.id), ...cards.map(c => c.sourceKey)]);
  const images = new Set([...registry.entries.map(e => e.image.sha256), ...cards.map(c => c.binding[1])]);
  const reserved = new Set([...registry.entries, ...sources, ...cards].flatMap(names));
  for (const entry of entries) {
    const keys = names(entry);
    if (!keys[0] || [entry.name, entry.equipment, ...entry.muscles].some(s => !s.isWellFormed() || s.includes("\0")))
      throw new Error("Invalid display label");
    if (ids.has(entry.id) || images.has(entry.image.sha256) || keys.some(n => reserved.has(n)))
      throw new Error("Exercise ID, image or name conflict");
    images.add(entry.image.sha256);
    for (const key of keys) reserved.add(key);
  }
}

async function project(out, previous, selection, pin, candidates, directory) {
  const { pins, predecessorSha256 } = approvals(await read(selection, MiB, "selection"), pin);
  const snapshot = await read(previous, MiB, "predecessor");
  const { baseline, version, cards } = predecessor(snapshot, predecessorSha256);
  if (pins.size + cards.length > 1000) throw new Error("Catalog count exceeds 1000");
  const entries = parse(await read(candidates, 8 * MiB, "candidates"), "candidate");
  if (!Array.isArray(entries) || entries.length !== pins.size || new Set(entries.map(e => e?.id)).size !== pins.size)
    throw new Error("Candidates do not match complete selection");
  for (const entry of entries) {
    const approval = pins.get(entry?.id);
    if (!approval) throw new Error("Candidate outside selection");
    checkDisplayPin(entry, approval.entrySha256, "Exercise");
    if (entry.image?.sha256 !== approval.pngSha256) throw new Error("Image pin mismatch");
  }
  checkConflicts(await readLibrary(root), cards, entries);
  const files = new Set(await readdir(directory));
  if (files.size !== pins.size || entries.some(e => !files.has(e.id + ".png")))
    throw new Error("PNG directory does not match selection");
  // Keep only row data between iterations, not the whole batch of PNG bytes.
  for (const entry of entries) {
    const { commit } = pins.get(entry.id);
    const bytes = await read(join(directory, entry.id + ".png"), 16 * MiB, "PNG");
    checkImage(bytes);
    const asset = { tail: entry.image.src.slice("/media/illustrations/".length), bytes };
    const [card] = resourceRows([{ ...entry, sourceKey: entry.id }], [asset], { version, commit });
    verifyRetainedAsset(root, commit, asset);
    cards.push(card);
  }
  const payload = formatResourceRows(cards, version);
  if (Buffer.byteLength(payload) + snapshot.indexOf(10) + 1 > MiB) throw new Error("Catalog exceeds size limit");
  if (out === "--dry-run") {
    console.log(JSON.stringify({ version, count: cards.length, payloadSha256: sha(payload) }));
    return;
  }
  for (const [name, bytes] of Object.entries({ previous: snapshot, baseline, payload }))
    await writeFile(join(out, name), bytes, { flag: "wx" });
}

await project(...process.argv.slice(2));
