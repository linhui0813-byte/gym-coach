import { expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as catalog from "../catalog.mjs";
import { fixture, id as legPress, image, label, options as correction, pixel, roots, rows, sha } from "./catalog-fixtures.mjs";

const id = "spike-00000000-0000-0000-0000-000000000017";
const name = "Scissor-Style Lat Pulldown";
const png = pixel(17);
const entry = { id, name, equipment: "Machine", classification: { sourceName: name, group: "back", subgroup: "lats" },
  muscles: ["Latissimus dorsi"], image: image(id, png) };
const pin = value => sha(JSON.stringify(value, (key, item) => item && typeof item === "object" && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left < right ? -1 : 1)) : item));
const options = { entry, png, entrySha256: pin(entry), version: 3, commit: "c".repeat(40) };

async function setup(settings) {
  const root = await fixture(settings);
  const { payload: previous } = await catalog.projectLegPress(root, correction);
  const library = await catalog.readLibrary(root);
  const { appendPulldown } = await import("../scissor-pulldown.mjs");
  const append = (changes, source = library, body = previous) =>
    appendPulldown(source, body, { ...options, ...changes }).payload;
  return { root, library, previous, append };
}

it("rejects bootstrap and a different prior body before signing or creating output", async () => {
  const root = await mkdtemp(join(tmpdir(), "pulldown-"));
  roots.push(root);
  const files = ["entry", "image", "pin", "previous"].map(file => join(root, file));
  await Promise.all([JSON.stringify(entry), png, options.entrySha256, "YQ==\nwrong\n"]
    .map((value, index) => writeFile(files[index], value)));
  const stage = previous => spawnSync("sh", ["android/catalog-stage.sh", previous, join(root, "new"),
    "--scissor-pulldown", ...files.slice(0, 3), "3", options.commit], { encoding: "utf8",
    env: { PATH: process.env.PATH, TMPDIR: tmpdir(), HOME: root } });
  for (const [prior, message] of [["--first", /previous signed/i], [files[3], /baseline/i]]) {
    const result = stage(prior);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
  }
  expect(await readdir(root)).not.toContain("new");
});

it("adds one standalone v1 row and preserves every field except rank through the corrected snapshot", async () => {
  const { append, previous } = await setup();
  const payload = append();
  const before = rows(previous), after = rows(payload);
  const ids = [...before.map(row => row[0]), id].sort();
  expect(payload.split("\n").slice(0, 5)).toEqual(["gym-coach-illustrations-v1", "io.github.linhui0813byte.gymcoach",
    "3", sha(ids.join("\n") + "\n"), "4"]);
  expect(after.map(row => row[0])).toEqual(ids);
  const withoutRank = row => row.filter((field, index) => index !== 5);
  expect(after.filter(row => row[0] !== id).map(withoutRank)).toEqual(before.map(withoutRank));
  expect(label(after.find(row => row[0] === legPress)[7])).toBe("45-degree leg press");
  const tail = entry.image.src.slice("/media/illustrations/".length);
  const added = after.find(row => row[0] === id);
  expect(added.slice(1, 7)).toEqual([tail, sha(png), String(png.length),
    `https://raw.githubusercontent.com/linhui0813-byte/gym-coach/${options.commit}/content/illustration-assets/${tail}`,
    "3", "back"]);
  expect(added.slice(7).map(label)).toEqual([name, "Machine", "Latissimus dorsi"]);
  expect(after.sort((left, right) => left[5] - right[5]).map(row => label(row[7])))
    .toEqual(["45-degree leg press", "alpha", name, "Zulu"]);
  const reversed = value => Object.fromEntries(Object.entries(value).reverse());
  expect(append({ entry: reversed({ ...entry, classification: reversed(entry.classification), image: reversed(entry.image) }) }))
    .toBe(payload);
});

it("binds the entire entry to an independent pin and rejects even re-pinned invalid cards", async () => {
  const { append } = await setup();
  for (const entrySha256 of [undefined, sha("stale"), sha(JSON.stringify(entry))])
    expect(() => append({ entrySha256 })).toThrow(/pin/i);
  const other = id.replace(/17$/, "18");
  expect(() => append({ entry: { ...entry, id: other, image: image(other, png) } })).toThrow(/pin/i);
  for (const change of [{ id: "source:1:1", image: image("source:1:1", png) }, { id: "spike-invalid" },
    { name: name + " (machine)" }, { equipment: "Cable" }, { muscles: ["Lats"] }, { extra: true },
    { image: { ...entry.image, src: "/another.png" } }, ...[{ group: "legs" }, { subgroup: "upper-middle-back" },
      { sourceName: "Other" }, { extra: true }].map(fields => ({ classification: { ...entry.classification, ...fields } }))]) {
    const changed = { ...entry, ...change };
    expect(() => append({ entry: changed, entrySha256: pin(changed) })).toThrow();
  }
  expect(() => append({ png: pixel(18) })).toThrow(/image/i);
  const damaged = Buffer.from(png);
  damaged[42] ^= 1;
  for (const bytes of [damaged, png.subarray(0, 25), pixel(0), correction.png]) {
    const changed = { ...entry, image: image(id, bytes) };
    expect(() => append({ entry: changed, entrySha256: pin(changed), png: bytes })).toThrow(/image/i);
  }
});

it("requires the current visible library, source aliases, mandatory exclusions and increasing revision", async () => {
  const { append, library, previous } = await setup();
  for (const version of [undefined, 0, 1, 2, 2.5, 2147483648])
    expect(() => append({ version })).toThrow(/revision/i);
  for (const commit of [undefined, "HEAD", "d".repeat(39)])
    expect(() => append({ commit })).toThrow(/commit|revision/i);
  await expect(catalog.readLibrary(await fixture({ missingList: true }))).rejects.toThrow(/exercise-blacklist/);
  const alias = "ＳＣＩＳＳＯＲ style LAT-pulldown";
  for (const exclude of [{ id }, { name }, { aliases: [alias] }, { name: "45-degree leg press" }, { name: "Zulu" }]) {
    const excluded = await catalog.readLibrary(await fixture({ exclude }));
    expect(() => append({}, excluded)).toThrow(/excluded|baseline|missing/i);
  }
  const duplicate = await catalog.readLibrary(await fixture({ duplicate: alias }));
  expect(() => append({}, duplicate)).toThrow(/duplicate|baseline/i);
  const existing = library.manifest.entries.find(card => card.name === "alpha").sourceKey;
  const reused = { ...entry, id: existing, image: image(existing, png) };
  expect(() => append({ entry: reused, entrySha256: pin(reused) })).toThrow(/duplicate/i);
  expect(() => append({}, library, previous.replace("YWxwaGE=", "T3RoZXI="))).toThrow(/baseline/i);
  library.routines[0].blocks[0].exercises[0].aliases = [alias];
  expect(() => append()).toThrow(/duplicate/i);
});

it("rejects a different signed file even when it contains a well formed corrected v2 body", async () => {
  const { root, previous } = await setup();
  const { projectScissorPulldown } = await import("../scissor-pulldown.mjs");
  for (const previousSigned of [undefined, Buffer.from(previous), Buffer.from("YQ==\n" + previous)])
    await expect(projectScissorPulldown(root, { ...options, previousSigned })).rejects.toThrow(/baseline/i);
});

it("refuses an asset commit that lacks the canonical PNG", () => {
  const head = spawnSync("git", ["--no-lazy-fetch", "rev-parse", "HEAD"], { encoding: "utf8" });
  expect(head.status).toBe(0);
  expect(() => catalog.verifyRetainedAsset(process.cwd(), head.stdout.trim(), {
    tail: entry.image.src.slice("/media/illustrations/".length), bytes: png
  })).toThrow(/does not contain approved bytes/);
});

it("offers setup, retries one download and reopens the new All and Back indexes without changing saved data", async () => {
  const { root, previous, append } = await setup({ back: true });
  for (const [file, bytes] of [["previous", previous], ["next", append()], ["corrected", correction.png], ["added", png]])
    await writeFile(join(root, file), bytes);
  const compile = spawnSync("javac", ["-encoding", "UTF-8", "-d", root, ...[
    "src/Update", "src/ResourceManifest", "src/ResourceStore", "src/CatalogPolicy", "src/CatalogSync",
    "src/Coach", "src/WorkoutStore", "src/SavedRows", "src/DraftStore", "test/ResourceTest", "test/PulldownTest"
  ].map(file => `android/${file}.java`)], { encoding: "utf8" });
  expect(compile.status, compile.stderr).toBe(0);
  const run = spawnSync("java", ["-cp", root, "io.github.linhui0813byte.gymcoach.PulldownTest", root, id],
    { encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
}, 30000);
