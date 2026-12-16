import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareIllustrationCatalog } from "../scripts/lib/illustration-catalog.mjs";
import { validateRoutine } from "../scripts/lib/routine-data.mjs";

const json = async path => JSON.parse(await readFile(path, "utf8"));

export async function exportLibrary(root, dest) {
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
  await mkdir(dest);
  for (const { tail, bytes } of assets) {
    const path = join(dest, "media/illustrations", tail);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  await writeFile(join(dest, "library.json"), JSON.stringify(manifest));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await exportLibrary(fileURLToPath(new URL("../", import.meta.url)), process.argv[2]);
}
