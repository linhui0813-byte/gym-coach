import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

// Exercise the command with real files, never a modified shared cache or install.
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "gc-rebuild-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "project");
  const tmp = join(dir, "temporary files");
  const cache = join(dir, "cache");
  for (const path of [root, tmp, cache, join(root, "android")]) mkdirSync(path);
  for (const name of ["rebuild.sh", "tools", "test", "vitest.config.mjs", "AndroidManifest.xml"]) {
    symlinkSync(resolve("android", name), join(root, "android", name));
  }
  const name = "native";
  const bytes = Buffer.from("local optional package");
  const hash = createHash("sha512").update(bytes).digest();
  const hex = hash.toString("hex");
  const file = join(cache, "_cacache/content-v2/sha512", hex.slice(0, 2), hex.slice(2, 4), hex.slice(4));
  mkdirSync(dirname(file), { recursive: true });
  const pkg = { name: "fixture", optionalDependencies: { [name]: "1.0.0" } };
  const entry = { version: "1.0.0", resolved: "https://registry.npmjs.org/native/-/native-1.0.0.tgz",
    integrity: "sha512-" + hash.toString("base64"), optional: true, os: [process.platform], cpu: [process.arch] };
  const lock = { lockfileVersion: 3, packages: { "": pkg, "node_modules/native": entry } };
  writeFileSync(join(root, "package.json"), JSON.stringify(pkg));
  function reject(pattern, overrides = {}) {
    writeFileSync(join(root, "package-lock.json"), JSON.stringify(lock));
    const result = spawnSync("sh", ["android/rebuild.sh"], {
      cwd: root, encoding: "utf8", env: { ...process.env, TMPDIR: tmp, GC_NPM_CACHE: cache, ...overrides }
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, pattern);
    assert.doesNotMatch(result.stderr, /unexpected\.tgz/);
    assert.deepEqual(readdirSync(tmp), [], "failed run left scratch or a deliverable");
  }
  return { root, cache, entry, lock, file, bytes, reject };
}

test("rejects missing and corrupt optional native bytes before npm can discard them", t => {
  const { reject, file } = fixture(t);
  reject(/missing.*native/i);
  writeFileSync(file, "bad tarball");
  reject(/corrupt.*native/i);
  assert.equal(readFileSync(file, "utf8"), "bad tarball");
});

test("checks digest and platform, ignoring only foreign optional packages", t => {
  const { reject, entry, file, bytes, lock } = fixture(t);
  writeFileSync(file, bytes);
  lock.packages["node_modules/foreign"] = { ...entry, cpu: ["other"], integrity: "sha512-" + Buffer.alloc(64).toString("base64") };
  reject(/JAVA_HOME/, { JAVA_HOME: "" });
  entry.integrity = "sha512-incomplete";
  reject(/integrity.*native/i);
});

test("rejects an unexpected source without echoing the URL", t => {
  const { reject, entry } = fixture(t);
  entry.resolved = "file:../unexpected.tgz";
  reject(/registry.npmjs.org.*native/i);
});

test("refuses existing dependencies, including a dangling link, without replacing them", t => {
  const { root, reject } = fixture(t);
  const modules = join(root, "node_modules");
  mkdirSync(modules);
  writeFileSync(join(modules, "keep"), "original");
  reject(/node_modules/);
  assert.equal(readFileSync(join(modules, "keep"), "utf8"), "original");
  rmSync(modules, { recursive: true });
  symlinkSync("absent", modules);
  reject(/node_modules/);
  assert.equal(readlinkSync(modules), "absent");
});

test("requires a usable external temporary directory and explicit cache", t => {
  const { root, reject } = fixture(t);
  symlinkSync(root, join(root, "alias"));
  for (const TMPDIR of ["relative", join(root, "package.json"), join(root, "alias")]) {
    reject(/TMPDIR/, { TMPDIR });
  }
  reject(/GC_NPM_CACHE/, { GC_NPM_CACHE: "" });
});

test("rejects an incompatible Node launcher even if it exits successfully", t => {
  const { root, reject } = fixture(t);
  writeFileSync(join(root, "node"), "#!/bin/sh\necho v20.0.0\n", { mode: 0o700 });
  reject(/Node.*22\.20\.0/i, { PATH: root + ":" + process.env.PATH });
});

test("diagnoses a missing manifest before installation", t => {
  const { root, reject } = fixture(t);
  rmSync(join(root, "android/AndroidManifest.xml"));
  reject(/AndroidManifest\.xml/);
});

test("isolates a real offline install and cleans up after a downstream failure", t => {
  const { root, lock, reject } = fixture(t);
  const { packages } = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const colors = packages["node_modules/picocolors"];
  const pkg = { name: "fixture", dependencies: { picocolors: colors.version }, scripts: { postinstall: "exit 1" } };
  lock.packages = { "": pkg, "node_modules/picocolors": colors };
  writeFileSync(join(root, "package.json"), JSON.stringify(pkg));
  // Like macOS, put untemplated directories outside the caller's TMPDIR.
  writeFileSync(join(root, "mktemp"), [
    "#!/bin/sh",
    'if [ "$#" = 1 ] && [ "$1" = -d ]; then exec /usr/bin/mktemp -d "$PWD/../system.XXXXXXXX"; fi',
    'exec /usr/bin/mktemp "$@"'
  ].join("\n"), { mode: 0o700 });
  const tests = join(root, "android/test");
  rmSync(tests);
  mkdirSync(tests);
  writeFileSync(join(tests, "pair.sh"), "exit 1");
  writeFileSync(join(tests, "run.sh"), [
    "set -e", "test -z \"$GC_KEYSTORE\"", "test -f node_modules/picocolors/package.json",
    'test "$HOME/../.." -ef "../temporary files" || { echo "HOME outside result under TMPDIR" >&2; exit 1; }',
    "echo 'isolated installation reached JVM step' >&2", "exit 1"
  ].join("\n"));
  reject(/isolated installation reached JVM step/, {
    PATH: root + ":" + process.env.PATH, GC_NPM_CACHE: process.env.GC_NPM_CACHE, GC_KEYSTORE: "sentinel"
  });
  assert.ok(!readdirSync(root).includes("node_modules"));
});
