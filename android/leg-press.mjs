import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { crc32 } from "node:zlib";
import { routineExerciseEntries } from "../scripts/lib/illustration-catalog.mjs";
import { stableJsonStringify } from "../scripts/lib/routine-data.mjs";
import { illustrationImagePath } from "../src/illustration-data.mjs";

const id = "the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw:1:6";
const originalSourceName = "Single-leg 45-degree leg press";
export const displayName = "45-degree leg press";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const normalize = name => name.normalize("NFKC").toLowerCase().replaceAll("°", "degree")
  .replace(/[^\p{L}\p{N}]/gu, "");
export const matchesName = target => exercise => [exercise.name, ...(exercise.aliases ?? [])]
  .some(name => normalize(name) === normalize(target));
const matches = matchesName(displayName);

export function checkImage(png) {
  if (!Buffer.isBuffer(png) || png.length < 57 || png.length > 16 * 1024 * 1024 ||
      png.subarray(0, 16).toString("hex") !== "89504e470d0a1a0a0000000d49484452" ||
      !png.readUInt32BE(16) || !png.readUInt32BE(20))
    throw new Error("Invalid replacement image");
  let hasPixels = false;
  for (let offset = 8; offset + 12 <= png.length;) {
    const end = offset + 8 + png.readUInt32BE(offset);
    if (end + 4 > png.length || crc32(png.subarray(offset + 4, end)) !== png.readUInt32BE(end))
      throw new Error("Damaged replacement image");
    const type = png.toString("latin1", offset + 4, offset + 8);
    if (type === "IDAT" && end > offset + 8) hasPixels = true;
    if (type === "IEND" && hasPixels && end === offset + 8 && end + 4 === png.length) return;
    if (type === "IEND") break;
    offset = end + 4;
  }
  throw new Error("Incomplete replacement image");
}

export function checkDisplayPin(entry, entrySha256, title) {
  // Re-encode the repository's recursively sorted JSON without indentation or final LF.
  if (!entry || sha(JSON.stringify(JSON.parse(stableJsonStringify(entry)))) !== entrySha256)
    throw new Error(title + " display pin mismatch");
}

// Only called with the source-bound registry and visible manifest from prepareIllustrationCatalog.
export function legPressSource({ manifest, registry, blacklist, routines, revision }) {
  const original = manifest.entries.find(e => e.sourceKey === id);
  const sources = routineExerciseEntries(routines);
  if (!original || sources.filter(e => e.id === id).length !== 1 || blacklist.entries.some(matches))
    throw new Error("Leg press missing or excluded");
  if (revision.omitImages?.includes(id)) throw new Error("Leg press image omitted");
  if (registry.entries.some(matches) || sources.some(matches)) throw new Error("Duplicate leg press");
  const { equipment, classification: { group, subgroup }, muscles } = original;
  if (original.name !== originalSourceName || equipment !== "Machine" || group !== "legs" ||
      subgroup !== "quadriceps" || !isDeepStrictEqual(muscles, ["Quadriceps"]))
    throw new Error("Unexpected leg press source");

  return original;
}

export function legPressReplacement(library, { entry, entrySha256, png }) {
  const original = legPressSource(library);
  const { registry } = library;
  const { equipment, classification: { group, subgroup }, muscles } = original;
  checkDisplayPin(entry, entrySha256, "Leg press");
  checkImage(png);
  const sha256 = sha(png);
  const image = { src: illustrationImagePath(id, sha256), sha256 };
  if (entry.image?.sha256 !== sha256 || image.src === original.image.src ||
      registry.entries.some(e => e.image.sha256 === sha256))
    throw new Error("Changed or reused leg press image");
  if (!isDeepStrictEqual(entry, { id, originalSourceName, displayName, equipment, group, subgroup, muscles, image }))
    throw new Error("Unexpected leg press display entry");

  return {
    card: { ...original, name: displayName, image },
    asset: { tail: image.src.slice("/media/illustrations/".length), bytes: png }
  };
}
