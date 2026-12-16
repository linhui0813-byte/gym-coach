import { it, expect, vi } from "vitest";
import { JSDOM } from "jsdom";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateRepository } from "../../scripts/lib/content-pipeline.mjs";
import { routineExerciseEntries } from "../../scripts/lib/illustration-catalog.mjs";
import { renderIllustrationLibrary } from "../../src/illustration-library.js";
import { exportLibrary } from "../catalog.mjs";

it("ships exactly the visible cards in production A–Z order with their original PNG bytes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "library-"));
  try {
    const { routines, illustrations } = await validateRepository();
    const { manifest, registry } = illustrations;
    vi.stubGlobal("document", new JSDOM().window.document);
    const section = document.createElement("section");
    renderIllustrationLibrary(section, manifest, routineExerciseEntries(routines));
    const ids = [...section.querySelectorAll("[data-exercise-id]")].map(card => card.dataset.exerciseId);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(registry.entries.length);
    const dest = join(dir, "assets");
    await exportLibrary(process.cwd(), dest);
    const catalog = JSON.parse(await readFile(join(dest, "library.json"), "utf8"));
    expect(catalog).toEqual({
      libraryVersion: 1,
      entries: ids.map(id => manifest.entries.find(entry => entry.sourceKey === id))
    });
    const expected = ["library.json"];
    for (const { image } of catalog.entries) {
      expected.push(image.src.slice(1));
      const bytes = await readFile(join(dest, image.src));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(image.sha256);
    }
    const files = await readdir(dest, { recursive: true, withFileTypes: true });
    expect(files.filter(f => !f.isDirectory()).map(f =>
      join(f.parentPath, f.name).slice(dest.length + 1)).sort()).toEqual(expected.sort());
    // A second build must never pick up stale or manually added files.
    await writeFile(join(dest, "extra.txt"), "stale");
    await expect(exportLibrary(process.cwd(), dest)).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

it("fails closed before staging when the mandatory exclusion list is absent", async () => {
  const root = await mkdtemp(join(tmpdir(), "missing-"));
  try {
    await expect(exportLibrary(root, join(root, "assets"))).rejects.toThrow(/exercise-blacklist.json/);
    expect(await readdir(root)).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
