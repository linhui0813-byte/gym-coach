import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateRepository } from "../../scripts/lib/content-pipeline.mjs";
import { routineExerciseEntries } from "../../scripts/lib/illustration-catalog.mjs";
import { validateIllustrationDisplay } from "../../src/illustration-data.mjs";
import { exportLibrary } from "../catalog.mjs";

it("shows and restores every region with the full bundled count and A–Z order", async () => {
  const dir = await mkdtemp(join(tmpdir(), "regions-"));
  try {
    // Expected counts are anchored to the released APK seed, not the online catalog.
    const counts = [98, 12, 14, 16, 23, 16, 11, 6];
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
    expect(android.map(row => row.length - 1)).toEqual(counts);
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
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);

it("ships exactly the visible cards in production A–Z order with their original PNG bytes", async () => {
  const dir = await mkdtemp(join(tmpdir(), "library-"));
  try {
    const { routines, illustrations } = await validateRepository();
    const { manifest, registry } = illustrations;
    const collator = new Intl.Collator("en", { sensitivity: "accent" });
    const ids = validateIllustrationDisplay(manifest, routineExerciseEntries(routines))
      .toSorted((a, b) => collator.compare(a.name, b.name) || a.sourceKey.localeCompare(b.sourceKey))
      .map(entry => entry.sourceKey);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.length).toBeLessThan(registry.entries.length);
    const dest = join(dir, "assets");
    await exportLibrary(process.cwd(), dest);
    const bytes = await readFile(join(dest, "library.json"));
    // SHA-256 of the actual assets/library.json in Build 11. Only update with a reviewed seed change.
    expect(createHash("sha256").update(bytes).digest("hex"))
      .toBe("9a9fb7fd82255311d284b55a57f9f6f795bf806229b625551f641fb3ea4e014f");
    const catalog = JSON.parse(bytes);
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
