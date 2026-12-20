// Inspect the packaged resources and DEX, independently of the staging directory.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { resourcePayload } from "../catalog.mjs";
import { readFileSync } from "node:fs";
import { validateRepository } from "../../scripts/lib/content-pipeline.mjs";

const [apk, tools, code, mode] = process.argv.slice(2);
const app = "io.github.linhui0813byte.gymcoach";
const rootDir = fileURLToPath(new URL("../../", import.meta.url));
const aapt = (...args) => execFileSync(join(tools, "aapt2"), ["dump", ...args, apk], { encoding: "utf8" });
const manifest = aapt("xmltree", "--file", "AndroidManifest.xml");
const info = aapt("badging");
assert.equal(info.match(/^package: name='([^']+)'/m)?.[1], app, "separate from GC1 and other signing modes");
assert.equal(info.match(/versionCode='(\d+)'/)?.[1], code);
assert.ok(info.includes("application-label:'Gym Coach'"));
assert.ok(info.includes("versionName='0.0." + code + "'"));
assert.match(info, /^launchable-activity: name='io\.github\.linhui0813byte\.gymcoach\.CoachActivity'/m);
assert.doesNotMatch(info, /^application-debuggable/m);
assert.doesNotMatch(manifest, /:(debuggable|testOnly)\(/);
assert.doesNotMatch(manifest, /E: (service|receiver)/);
assert.deepEqual([...info.matchAll(/^uses-permission: name='([^']+)'/gm)].map(m => m[1]).sort(),
  ["android.permission.ACCESS_NETWORK_STATE", "android.permission.INTERNET", "android.permission.REQUEST_INSTALL_PACKAGES"]);
assert.equal(manifest.match(/E: provider\b/g)?.length, 1);
const provider = manifest.split("E: provider")[1];
assert.ok(provider.includes(app + ".updates"));
assert.match(provider, /:exported\([^)]*\)=false/);
assert.match(provider, /:grantUriPermissions\([^)]*\)=true/);
assert.match(manifest, /:usesCleartextTraffic\([^)]*\)=false/);
assert.match(manifest, /:allowBackup\([^)]*\)=false/);
assert.match(manifest, /:fullBackupContent\([^)]*\)=false/);
assert.equal(manifest.match(/E: activity\b/g)?.length, 1);

const read = name => execFileSync("unzip", ["-p", apk, name], { maxBuffer: 16 * 1024 * 1024 });
const files = execFileSync("unzip", ["-Z1", apk], { encoding: "utf8" }).trim().split("\n");
const dex = read("classes.dex").toString("latin1");
assert.match(dex, /Lio\/github\/linhui0813byte\/gymcoach\/CoachActivity;/);
assert.ok(dex.includes("Check for Updates") && dex.includes("Update Now"));
assert.doesNotMatch(dex, /Landroid\/webkit\/WebView;/);
const { illustrations } = await validateRepository({ rootDir });
const expected = illustrations.manifest;
const actual = JSON.parse(read("assets/library.json"));
assert.equal(actual.libraryVersion, expected.libraryVersion);
const byId = new Map(expected.entries.map(e => [e.sourceKey, e]));
assert.deepEqual(actual, { libraryVersion: 1, entries: actual.entries.map(e => byId.get(e.sourceKey)) });
assert.deepEqual(actual.entries.map(e => e.name), expected.entries.map(e => e.name)
  .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "accent" })));
assert.ok(["bridge", "light"].includes(mode));
const revision = JSON.parse(readFileSync(join(rootDir,"android/resources.json")));
const assets = ["assets/library.json", "assets/resources.txt"];
if (mode === "bridge") for (const { image, sourceKey } of actual.entries) {
  if (revision.omitImages?.includes(sourceKey)) continue;
  const hash = createHash("sha256").update(read("assets" + image.src)).digest("hex");
  assert.equal(hash, image.sha256, image.src);
  assets.push("assets" + image.src);
}
assert.deepEqual(files.filter(path => path.startsWith("assets/")).sort(), assets.sort());
const signed = read("assets/resources.txt").toString();
assert.equal(signed.slice(signed.indexOf("\n") + 1), resourcePayload(expected.entries, illustrations.assets, revision));
if (mode === "light") assert.ok(!files.some(f => f.endsWith(".png")));
console.log(`Verified ${app}, private installer provider, backup off, ${byId.size} approved entries, ${mode} APK`);
