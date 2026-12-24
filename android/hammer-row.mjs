import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { routineExerciseEntries } from "../scripts/lib/illustration-catalog.mjs";
import { STANDALONE_EXERCISE_ID } from "../src/exercise-id.mjs";
import { illustrationImagePath } from "../src/illustration-data.mjs";
import { formatResourceRows, readLibrary, resourceRows, verifyRetainedAsset } from "./catalog.mjs";
import { checkDisplayPin, checkImage, displayName, legPressSource, matchesName } from "./leg-press.mjs";

const baselineSha256 = "02edbcccf2351a7f9ccd0f8b21f37b7bafd3b4231fcdee34554f54dd617deb2d";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const name = "Hammer Strength Row";
const matches = matchesName(name);

// Pin the exact bytes after the signature LF. Only FeedTool authenticates the signer.
function baseline(previousSigned) {
  if (typeof previousSigned === "string") previousSigned = Buffer.from(previousSigned);
  if (!Buffer.isBuffer(previousSigned) || previousSigned.length > 1024 * 1024)
    throw new Error("Missing or oversized signed baseline");
  const lf = previousSigned.indexOf(10);
  const signature = previousSigned.toString("latin1", 0, lf);
  const body = previousSigned.subarray(lf + 1);
  if (lf < 1 || lf > 2048 || Buffer.from(signature, "base64").toString("base64") !== signature ||
      sha(body) !== baselineSha256) throw new Error("Expected the published revision 2 baseline");
  return body.toString("utf8");
}

function previousRows(library, previousPayload) {
  const { manifest, assets, revision } = library;
  const original = legPressSource(library);
  const cards = resourceRows(manifest.entries, assets, revision);
  const paired = cards.find(card => card.name === "Chest-supported plate-loaded row");
  if (revision.version !== 1 || cards.length !== 98 || paired?.group !== "back" || paired.binding[0] === "-")
    throw new Error("Missing paired row or unexpected baseline library");

  // The corrected image lives only in the pinned snapshot. Reproduce every byte
  // from the validated registry except that binding and the known display name.
  const press = cards.find(card => card.sourceKey === original.sourceKey);
  const row = previousPayload.split("\n").find(line => line.startsWith(press.sourceKey + "\t"));
  press.name = displayName;
  press.binding = row?.split("\t").slice(1, 5);
  if (!press.binding || press.binding[0] === "-" || press.binding[1] === original.image.sha256 ||
      formatResourceRows(cards, 2) !== previousPayload) throw new Error("Library differs from revision 2 baseline");
  return cards;
}

function addition({ blacklist, registry, routines }, { entry, entrySha256, png }) {
  checkDisplayPin(entry, entrySha256, name);
  const { id } = entry;
  if (typeof id !== "string" || !STANDALONE_EXERCISE_ID.test(id)) throw new Error("Expected standalone display ID");
  if (blacklist.entries.some(e => e.id === id || matches(e))) throw new Error("Hammer Strength Row excluded");
  if ([...registry.entries, ...routineExerciseEntries(routines)].some(e => e.id === id || matches(e)))
    throw new Error("Duplicate Hammer Strength Row");
  checkImage(png);
  const sha256 = sha(png);
  const image = { src: illustrationImagePath(id, sha256), sha256 };
  if (entry.image?.sha256 !== sha256 || registry.entries.some(e => e.image.sha256 === sha256))
    throw new Error("Changed or reused Hammer Strength Row image");
  if (!isDeepStrictEqual(entry, { id, name, equipment: "Plate-Loaded Chest-Supported Row Machine",
    muscles: ["Middle trapezius", "Rhomboids", "Posterior deltoids", "Latissimus dorsi", "Biceps brachii"],
    classification: { sourceName: name, group: "back", subgroup: "upper-middle-back" }, image }))
    throw new Error("Unexpected Hammer Strength Row display entry");
  return { tail: image.src.slice("/media/illustrations/".length), bytes: png };
}

export async function prepareHammerRow(root, options) {
  const { previousSigned, version, commit, entry } = options;
  const previousPayload = baseline(previousSigned);
  if (!Number.isSafeInteger(version) || version <= 2) throw new Error("Expected a higher catalog revision");
  const library = await readLibrary(root);
  const asset = addition(library, options);
  const cards = previousRows(library, previousPayload);
  if (cards.some(card => card.binding[1] === entry.image.sha256)) throw new Error("Reused baseline image");
  const [card] = resourceRows([{ ...entry, sourceKey: entry.id }], [asset], { version, commit });
  return { previousPayload, library, cards, card, asset };
}

async function project(root, options) {
  const { previousPayload, cards, card, asset } = await prepareHammerRow(root, options);
  return { previousPayload, payload: formatResourceRows([...cards, card], options.version), asset };
}

// Local and unsigned. No Git access, signer, network or output files.
export async function projectHammerRow(root, options) {
  const { previousPayload, payload } = await project(root, options);
  return { previousPayload, payload };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [prior, output, previous, entry, png, pin, version, commit] = process.argv.slice(2);
  if (process.argv.length !== 10 || !/^[1-9]\d*$/.test(version)) throw new Error("Bad staging arguments");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const { previousPayload, payload, asset } = await project(root, {
    previousSigned: await readFile(previous), entry: JSON.parse(await readFile(entry, "utf8")),
    png: await readFile(png), entrySha256: (await readFile(pin, "utf8")).replace(/\r?\n$/, ""),
    version: Number(version), commit
  });
  verifyRetainedAsset(root, commit, asset, name);
  await writeFile(prior, previousPayload, { flag: "wx" });
  await writeFile(output, payload, { flag: "wx" });
}
