import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { routineExerciseEntries } from "../scripts/lib/illustration-catalog.mjs";
import { STANDALONE_EXERCISE_ID } from "../src/exercise-id.mjs";
import { illustrationImagePath, validateIllustrationEntries } from "../src/illustration-data.mjs";
import { formatResourceRows, readLibrary, resourceRows, verifyRetainedAsset } from "./catalog.mjs";
import { checkDisplayPin, checkImage, displayName as legPressName, legPressSource, matchesName } from "./leg-press.mjs";

const priorSha256 = "02edbcccf2351a7f9ccd0f8b21f37b7bafd3b4231fcdee34554f54dd617deb2d";
const name = "Scissor-Style Lat Pulldown";
const matchesPulldown = matchesName(name);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function priorBody(signed) {
  const split = Buffer.isBuffer(signed) ? signed.indexOf(10) : -1;
  if (split < 1 || split > 2048 || signed.length > 1024 * 1024) throw new Error("Missing signed baseline");
  const signature = signed.toString("latin1", 0, split);
  const body = signed.subarray(split + 1);
  if (Buffer.from(signature, "base64").toString("base64") !== signature || sha(body) !== priorSha256)
    throw new Error("Expected the pinned revision 2 baseline");
  return body.toString("utf8");
}

function priorCards(library, previousPayload) {
  const { manifest, assets, revision } = library;
  const original = legPressSource(library);
  const cards = previousPayload.split("\n").slice(5, -1).map(line => {
    const fields = line.split("\t");
    return { sourceKey: fields[0], binding: fields.slice(1, 5), group: fields[6],
      name: Buffer.from(fields[7], "base64").toString("utf8"), labels: fields.slice(8) };
  });
  const corrected = cards.find(card => card.sourceKey === original.sourceKey);
  const expected = resourceRows(manifest.entries, assets, revision);
  const source = expected.find(card => card.sourceKey === original.sourceKey);
  if (!corrected || corrected.binding[0] === "-" || corrected.binding[1] === original.image.sha256)
    throw new Error("Missing leg press correction in baseline");
  source.name = legPressName;
  source.binding = corrected.binding;
  if (formatResourceRows(expected, 2) !== previousPayload) throw new Error("Library differs from baseline");
  return cards;
}

export function pulldownAddition(library, cards, { entry, entrySha256, png, version, commit }) {
  if (!Number.isSafeInteger(version) || version <= 2) throw new Error("Expected a higher catalog revision");
  checkDisplayPin(entry, entrySha256, "Pulldown");
  checkImage(png);
  const { id } = entry;
  if (typeof id !== "string" || !STANDALONE_EXERCISE_ID.test(id)) throw new Error("Expected a standalone pulldown ID");
  const sha256 = sha(png);
  if (entry.image?.sha256 !== sha256) throw new Error("Changed pulldown image");
  const image = { src: illustrationImagePath(id, sha256), sha256 };
  if (!isDeepStrictEqual(entry, { id, name, equipment: "Machine",
    classification: { sourceName: name, group: "back", subgroup: "lats" }, muscles: ["Latissimus dorsi"], image }))
    throw new Error("Unexpected pulldown display entry");
  const { registry, blacklist, routines } = library;
  validateIllustrationEntries([...registry.entries, entry], routineExerciseEntries(routines));
  if (blacklist.entries.some(item => item.id === id || matchesPulldown(item))) throw new Error("Pulldown excluded");
  if (registry.entries.some(item => item.image.sha256 === sha256) || cards.some(card => card.binding[1] === sha256))
    throw new Error("Reused pulldown image");
  const asset = { tail: image.src.slice("/media/illustrations/".length), bytes: png };
  const [card] = resourceRows([{ ...entry, sourceKey: id }], [asset], { version, commit });
  return { card, asset };
}

export function appendPulldown(library, previousPayload, options) {
  const cards = priorCards(library, previousPayload);
  const { card, asset } = pulldownAddition(library, cards, options);
  return { payload: formatResourceRows([...cards, card], options.version), asset };
}

async function project(root, { previousSigned, ...options }) {
  const previousPayload = priorBody(previousSigned);
  return { previousPayload, ...appendPulldown(await readLibrary(root), previousPayload, options) };
}

export async function projectScissorPulldown(root, options) {
  const { previousPayload, payload } = await project(root, options);
  return { previousPayload, payload };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [baseline, output, previous, entry, png, pin, version, commit, ...extra] = process.argv.slice(2);
  if (!commit || extra.length || !/^[1-9]\d*$/.test(version)) throw new Error("Bad pulldown staging arguments");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const result = await project(root, { previousSigned: await readFile(previous),
    entry: JSON.parse(await readFile(entry, "utf8")), png: await readFile(png),
    entrySha256: (await readFile(pin, "utf8")).replace(/\r?\n$/, ""), version: Number(version), commit });
  verifyRetainedAsset(root, commit, result.asset);
  await writeFile(baseline, result.previousPayload, { flag: "wx" });
  await writeFile(output, result.payload, { flag: "wx" });
}
