import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareIllustrationCatalog } from "../scripts/lib/illustration-catalog.mjs";
import { validateRoutine } from "../scripts/lib/routine-data.mjs";
import { legPressReplacement } from "./leg-press.mjs";

const json = async path => JSON.parse(await readFile(path, "utf8"));

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const encode = text => Buffer.from(text, "utf8").toString("base64");
const base = "https://raw.githubusercontent.com/linhui0813-byte/gym-coach/";
const fullCommit = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const byName = (left, right) =>
  left.name.toLocaleLowerCase("en").localeCompare(right.name.toLocaleLowerCase("en"), "en") ||
  left.sourceKey.localeCompare(right.sourceKey);

export function resourceRows(entries, assets, { version, commit, omitImages = [] }) {
  if (!Number.isSafeInteger(version) || version < 1 || version > 2147483647 ||
      !fullCommit(commit)) throw new Error("Bad resource revision");
  if (!Array.isArray(omitImages) || new Set(omitImages).size !== omitImages.length ||
      omitImages.some(id => !entries.some(e => e.sourceKey === id))) throw new Error("Unknown illustration omission");
  const byPath = new Map(assets.map(a => [a.tail, a]));
  return entries.map(({ sourceKey, image, name, equipment, classification, muscles }) => {
    const tail = image.src.slice("/media/illustrations/".length);
    const { bytes, commit: pin = commit } = byPath.get(tail) ?? {};
    if (!bytes || sha(bytes) !== image.sha256 || !fullCommit(pin)) throw new Error("Unverified illustration");
    const binding = omitImages.includes(sourceKey) ? ["-", "-", 0, "-"]
      : [tail, image.sha256, bytes.length, `${base}${pin}/content/illustration-assets/${tail}`];
    return { sourceKey, name, binding, group: classification.group, labels: [equipment, ...muscles].map(encode) };
  });
}

// Sorting by stable identity, not locale or UI order, keeps signatures reproducible.
export function formatResourceRows(cards, version) {
  const rows = [...cards].sort(byName).map(({ sourceKey, name, binding, group, labels }, index) =>
    [sourceKey, ...binding, index + 1, group, encode(name), ...labels]
  ).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  const catalog = sha(rows.map(([id]) => id + "\n").join(""));
  return ["gym-coach-illustrations-v1", "io.github.linhui0813byte.gymcoach", version, catalog,
    rows.length, ...rows.map(row => row.join("\t")), ""].join("\n");
}

export function resourcePayload(entries, assets, revision) {
  return formatResourceRows(resourceRows(entries, assets, revision), revision.version);
}

export async function readLibrary(root) {
  // The shared helper permits a missing blacklist for historical builds. This APK must not.
  const blacklist = await json(join(root, "content/exercise-blacklist.json"));
  const registry = await json(join(root, "content/exercise-illustrations.json"));
  const directory = join(root, "data/routines");
  const routines = [];
  for (const file of await readdir(directory)) {
    if (!file.endsWith(".json")) continue;
    const routine = await json(join(directory, file));
    validateRoutine(routine, { publication: true });
    routines.push(routine);
  }
  const library = await prepareIllustrationCatalog({ rootDir: root, routines, registry, blacklist });
  const revision = await json(join(root, "android/resources.json"));
  return { ...library, revision, blacklist, routines };
}

function git(root, ...args) {
  return execFileSync("git", ["--no-lazy-fetch", "--no-replace-objects", ...args],
    { cwd: root, maxBuffer: 16 * 1024 * 1024 });
}

function verifyGitAssets(root, commit, assets) {
  if (git(root, "cat-file", "-t", commit).toString().trim() !== "commit")
    throw new Error("Expected a pinned Git commit");
  const tree = git(root, "ls-tree", "-r", commit, "--", "content/illustration-assets").toString();
  const pins = new Map(tree.trimEnd().split("\n").map(line => {
    const [info, path] = line.split("\t");
    return [path, info];
  }));
  for (const { tail, bytes } of assets) {
    // Match Git's object identifier in addition to the mandatory SHA-256 validation above.
    const oid = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
    if (pins.get("content/illustration-assets/" + tail) !== "100644 blob " + oid)
      throw new Error("Pinned Git commit does not contain approved bytes");
  }
}

export async function exportLibrary(root, dest, { mode = "bridge" } = {}) {
  if (!["light", "bridge"].includes(mode)) throw new Error("Unknown packaging mode");
  const { manifest, assets, revision } = await readLibrary(root);
  if (!manifest.entries.length) throw new Error("No approved illustrations to package");
  // The web comparator is inline in renderIllustrationLibrary. Test parity against its rendered IDs.
  manifest.entries.sort(byName);
  const payload = resourcePayload(manifest.entries, assets, revision);
  verifyGitAssets(root, revision.commit, assets);

  // Require a fresh destination. Only copy the bytes checked by the validator.
  await mkdir(dest);
  const omitted = new Set(manifest.entries.filter(e => revision.omitImages?.includes(e.sourceKey))
    .map(e => e.image.src.slice("/media/illustrations/".length)));
  if (mode === "bridge") for (const { tail, bytes } of assets) {
    if (omitted.has(tail)) continue;
    const path = join(dest, "media/illustrations", tail);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  await writeFile(join(dest, "library.json"), JSON.stringify(manifest));
  return payload;
}

function project(library, { version, commit, ...input }) {
  const { manifest, assets, revision } = library;
  const previousPayload = resourcePayload(manifest.entries, assets, revision);
  if (!Number.isSafeInteger(version) || version <= revision.version || !fullCommit(commit))
    throw new Error("Bad replacement revision or commit");
  const { card, asset } = legPressReplacement(library, input);
  const entries = manifest.entries.map(e => e.sourceKey === card.sourceKey ? card : e);
  const replacement = { ...asset, commit };
  const payload = resourcePayload(entries, [...assets, replacement], { ...revision, version });
  return { previousPayload, payload, replacement };
}

// Unsigned, in memory only. Staging always checks both retained Git trees separately.
export async function projectLegPress(root, options) {
  const { previousPayload, payload } = project(await readLibrary(root), options);
  return { previousPayload, payload };
}

export function verifyRetainedAsset(root, commit, asset, description = "illustration") {
  verifyGitAssets(root, commit, [asset]);
  // A partial clone can contain the tree entry without the replacement blob.
  const blob = git(root, "cat-file", "blob", commit + ":content/illustration-assets/" + asset.tail);
  if (!blob.equals(asset.bytes)) throw new Error(`Pinned ${description} differs`);
}

async function stageLegPress(root, baseline, output, args) {
  const [entryFile, imageFile, pinFile, version, commit] = args;
  if (args.length !== 5 || !/^[1-9]\d*$/.test(version)) throw new Error("Bad leg press staging arguments");
  const library = await readLibrary(root);
  const { previousPayload, payload, replacement } = project(library, {
    entry: await json(entryFile), png: await readFile(imageFile),
    entrySha256: (await readFile(pinFile, "utf8")).replace(/\r?\n$/, ""), version: Number(version), commit
  });
  verifyRetainedAsset(root, commit, replacement, "leg press image");
  verifyGitAssets(root, library.revision.commit, library.assets);
  await writeFile(baseline, previousPayload, { flag: "wx" });
  await writeFile(output, payload, { flag: "wx" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dest, output, mode = "light", ...args] = process.argv.slice(2);
  const root = fileURLToPath(new URL("../", import.meta.url));
  if (mode === "--leg-press") await stageLegPress(root, dest, output, args);
  else {
    if (args.length) throw new Error("Unexpected catalog arguments");
    await writeFile(output, await exportLibrary(root, dest, { mode }), { flag: "wx" });
  }
}
