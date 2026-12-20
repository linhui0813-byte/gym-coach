import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareIllustrationCatalog } from "../scripts/lib/illustration-catalog.mjs";
import { validateRoutine } from "../scripts/lib/routine-data.mjs";

const json = async path => JSON.parse(await readFile(path, "utf8"));

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const base = "https://raw.githubusercontent.com/linhui0813-byte/gym-coach/";

// Sorting by stable identity, not locale or UI order, keeps signatures reproducible.
export function resourcePayload(entries, assets, { version, commit, omitImages = [] }) {
  if (!Number.isSafeInteger(version) || version < 1 || version > 2147483647 ||
      !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Bad resource revision");
  if (!Array.isArray(omitImages) || new Set(omitImages).size !== omitImages.length ||
      omitImages.some(id => !entries.some(e => e.sourceKey === id))) throw new Error("Unknown illustration omission");
  const byPath = new Map(assets.map(a => [a.tail, a.bytes]));
  const encode = text => Buffer.from(text, "utf8").toString("base64");
  const ordered = [...entries].sort((a, b) =>
    a.name.toLocaleLowerCase("en").localeCompare(b.name.toLocaleLowerCase("en"), "en") ||
    a.sourceKey.localeCompare(b.sourceKey));
  const rows = ordered.map(({ sourceKey, image, name, equipment, classification, muscles }, i) => {
    const tail = image.src.slice("/media/illustrations/".length);
    const bytes = byPath.get(tail);
    if (!bytes || sha(bytes) !== image.sha256) throw new Error("Unverified illustration");
    const binding = omitImages.includes(sourceKey) ? ["-", "-", 0, "-"]
      : [tail, image.sha256, bytes.length, `${base}${commit}/content/illustration-assets/${tail}`];
    return [sourceKey, ...binding,
      i+1, classification.group, ...[name, equipment, ...muscles].map(encode)];
  }).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const catalog = sha(rows.map(([id]) => id + "\n").join(""));
  return ["gym-coach-illustrations-v1", "io.github.linhui0813byte.gymcoach", version, catalog,
    rows.length, ...rows.map(row => row.join("\t")), ""].join("\n");
}

export async function exportLibrary(root, dest, { mode = "bridge" } = {}) {
  if (!["light", "bridge"].includes(mode)) throw new Error("Unknown packaging mode");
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
  const { manifest, assets } = await prepareIllustrationCatalog({ rootDir: root, routines, registry, blacklist });
  if (!manifest.entries.length) throw new Error("No approved illustrations to package");

  // The web comparator is inline in renderIllustrationLibrary. Test parity against its rendered IDs.
  manifest.entries.sort((a, b) =>
    a.name.toLocaleLowerCase("en").localeCompare(b.name.toLocaleLowerCase("en"), "en") ||
    a.sourceKey.localeCompare(b.sourceKey));

  // Require a fresh destination. Only copy the bytes checked by the validator.
  const revision = await json(join(root, "android/resources.json"));
  const payload = resourcePayload(manifest.entries, assets, revision);
  // The fixed public commit must actually contain every approved blob. Never fetch implicitly.
  const tree = execFileSync("git", ["--no-lazy-fetch", "ls-tree", "-r", revision.commit, "--", "content/illustration-assets"],
    { cwd: root, encoding: "utf8" });
  const pins = new Map(tree.trimEnd().split("\n").map(line => {
    const [info, path] = line.split("\t");
    return [path, info];
  }));
  for (const { tail, bytes } of assets) {
    // Match Git's object identifier in addition to the mandatory SHA-256 validation above.
    const oid = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
    if (pins.get("content/illustration-assets/" + tail) !== "100644 blob " + oid)
      throw new Error("Pinned Git commit does not contain approved bytes: " + tail);
  }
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dest, output, mode = "light"] = process.argv.slice(2);
  const payload = await exportLibrary(fileURLToPath(new URL("../", import.meta.url)), dest, { mode });
  await writeFile(output, payload, { flag: "wx" });
}
