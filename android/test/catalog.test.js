import { it, expect, vi } from "vitest";
import { JSDOM } from "jsdom";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateRepository } from "../../scripts/lib/content-pipeline.mjs";
import { routineExerciseEntries } from "../../scripts/lib/illustration-catalog.mjs";
import { renderIllustrationLibrary } from "../../src/illustration-library.js";
import { exportLibrary } from "../catalog.mjs";

it("shows and restores every region with the full bundled count and A–Z order", async () => {
  const dir = await mkdtemp(join(tmpdir(), "regions-"));
  try {
    const { routines, illustrations } = await validateRepository();
    vi.stubGlobal("document", new JSDOM().window.document);
    const section = document.createElement("section");
    renderIllustrationLibrary(section, illustrations.manifest, routineExerciseEntries(routines));
    const web = [...section.querySelectorAll("button[data-group]")].map(chip => {
      chip.click();
      const ids = [...section.querySelectorAll("[data-exercise-id]")].map(card => card.dataset.exerciseId);
      return [chip.textContent, ...ids];
    });
    expect(web).toHaveLength(8);
    const dest = join(dir, "assets");
    await exportLibrary(process.cwd(), dest);
    const { entries } = JSON.parse(await readFile(join(dest, "library.json"), "utf8"));
    execFileSync("javac", ["--release", "8", "-encoding", "UTF-8", "-d", dir,
      "android/src/Coach.java", "android/src/WorkoutStore.java", "android/src/SavedRows.java",
      "android/test/RegionProbe.java"]);
    const output = execFileSync("java", ["-cp", dir, "io.github.linhui0813byte.gymcoach.RegionProbe",
      join(dir, "workouts.bin")], {
      input: entries.map(e => `${e.sourceKey}\t${e.classification.group}`).join("\n"), encoding: "utf8"
    });
    const android = output.trimEnd().split(/\r?\n/).map(line => line.split("\t").filter(Boolean));
    expect(android).toEqual(web);
    const regions = ["All", "Back", "Chest", "Shoulders", "Arms", "Legs", "Core", "Glutes"];
    expect(android).toEqual(regions.map(label => {
      const rows = entries.filter(e => label === "All" || e.classification.group === label.toLowerCase());
      return [`${label} (${rows.length})`, ...rows.map(e => e.sourceKey)];
    }));
    expect(entries.every(e => e.equipment.trim())).toBe(true);
    const back = entries.filter(e => e.classification.group === "back");
    expect(back.some(e => /cable/i.test(e.equipment))).toBe(true);
    expect(back.some(e => /dumbbell/i.test(e.equipment))).toBe(true);
    console.log(android.map(([chip]) => chip).join(", "));
  } finally {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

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
