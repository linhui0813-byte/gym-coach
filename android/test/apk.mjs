// Inspect the packaged resources and DEX, independently of the staging directory.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateRepository } from "../../scripts/lib/content-pipeline.mjs";

const [apk, tools] = process.argv.slice(2);
const rootDir = fileURLToPath(new URL("../../", import.meta.url));
const aapt = (...args) => execFileSync(join(tools, "aapt2"), ["dump", ...args, apk], { encoding: "utf8" });
const manifest = aapt("xmltree", "--file", "AndroidManifest.xml");
const info = aapt("badging");
assert.match(info, /^package: name='coach\.spike\.debug'/m);
assert.match(info, /^launchable-activity: name='coach\.spike\.debug\.CoachActivity'/m);
assert.match(info, /^application-debuggable/m);
assert.doesNotMatch(manifest, /E: (uses-permission|service|provider|receiver)/);
assert.match(manifest, /:allowBackup\([^)]*\)=false/);
assert.match(manifest, /:fullBackupContent\([^)]*\)=false/);
assert.equal(manifest.match(/E: activity\b/g)?.length, 1);

const read = name => execFileSync("unzip", ["-p", apk, name], { maxBuffer: 16 * 1024 * 1024 });
const files = execFileSync("unzip", ["-Z1", apk], { encoding: "utf8" }).trim().split("\n");
const dex = read("classes.dex").toString("latin1");
assert.match(dex, /Lcoach\/spike\/debug\/CoachActivity;/);
assert.doesNotMatch(dex, /Landroid\/webkit\/WebView;/);
const { illustrations } = await validateRepository({ rootDir });
const expected = illustrations.manifest;
const actual = JSON.parse(read("assets/library.json"));
assert.equal(actual.libraryVersion, expected.libraryVersion);
const byId = new Map(expected.entries.map(e => [e.sourceKey, e]));
assert.deepEqual(actual, { libraryVersion: 1, entries: actual.entries.map(e => byId.get(e.sourceKey)) });
assert.deepEqual(actual.entries.map(e => e.name), expected.entries.map(e => e.name)
  .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "accent" })));
assert.deepEqual(files.filter(path => path.startsWith("assets/")).sort(),
  ["assets/library.json", ...expected.entries.map(e => "assets" + e.image.src)].sort());
for (const { image } of actual.entries) {
  const hash = createHash("sha256").update(read("assets" + image.src)).digest("hex");
  assert.equal(hash, image.sha256, image.src);
}
console.log(`Verified native debug APK, no permissions, backup off, ${byId.size} approved entries and PNGs`);
