import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { checkTools } from "../tools/toolchain.mjs";

function environment(t) {
  const home = mkdtempSync(join(tmpdir(), "gc-toolchain-"));
  t.after(() => rmSync(home, { recursive: true }));
  return {
    HOME: home, TMPDIR: home, npm_config_cache: join(home, "npm"), GC_NPM_CACHE: join(home, "gc-cache"),
    XDG_CACHE_HOME: join(home, "cache"), XDG_CONFIG_HOME: join(home, "config"),
    XDG_DATA_HOME: join(home, "data"), XDG_STATE_HOME: join(home, "state"),
    npm_config_offline: "true", npm_config_update_notifier: "false"
  };
}

test("the installed offline build toolchain passes preflight", t => {
  const { JAVA_HOME, ANDROID_HOME, PATH } = process.env;
  const env = { ...environment(t), JAVA_HOME, ANDROID_HOME, PATH: join(JAVA_HOME, "bin") + delimiter + PATH };
  assert.doesNotThrow(() => checkTools(env));
});

function executable(path, output = "", status = 0) {
  writeFileSync(path, `#!/bin/sh\necho '${output}'\nexit ${status}\n`, { mode: 0o700 });
}

function fixture(t) {
  const env = environment(t);
  env.JAVA_HOME = join(env.HOME, "jdk");
  env.ANDROID_HOME = join(env.HOME, "sdk");
  const bin = join(env.HOME, "path");
  const jdk = join(env.JAVA_HOME, "bin");
  const platform = join(env.ANDROID_HOME, "platforms/android-35");
  const tools = join(env.ANDROID_HOME, "build-tools/35.0.0");
  env.PATH = jdk + delimiter + bin;
  for (const dir of [bin, jdk, platform, join(tools, "lib")]) mkdirSync(dir, { recursive: true });
  for (const name of "sh basename dirname expr readlink ls mktemp mkdir rm mv cp cmp env cut grep zip unzip shasum".split(" ")) {
    executable(join(bin, name));
  }
  executable(join(bin, "node"), "v22.20.0");
  executable(join(bin, "npm"), "10.9.3");
  executable(join(jdk, "java"), "openjdk 21.0.13.1 2026-11-17 LTS");
  executable(join(jdk, "javac"), "javac 21.0.13.1");
  for (const name of ["jar", "keytool"]) executable(join(jdk, name));
  for (const name of ["d8", "aapt2", "apksigner", "zipalign"]) executable(join(tools, name));
  for (const name of ["core-lambda-stubs.jar", "lib/d8.jar", "lib/apksigner.jar"]) writeFileSync(join(tools, name), "jar");
  writeFileSync(join(platform, "android.jar"), "jar");
  writeFileSync(join(platform, "source.properties"), "AndroidVersion.ApiLevel=35\nPkg.Revision=2\n");
  writeFileSync(join(tools, "source.properties"), "Pkg.Revision=35.0.0\n");
  return { env, bin, jdk, platform, tools };
}

for (const [name, version, expected] of [
  ["node", "v22.20.01", /node.*22\.20\.0/i],
  ["npm", "10.9.30", /npm.*10\.9\.3/i],
  ["java", "openjdk 21.0.13.10", /java.*21\.0\.13\.1/i],
  ["javac", "javac 21.0.13", /javac.*21\.0\.13\.1/i]
]) {
  test(`rejects a near match for ${name}`, t => {
    const { env, bin, jdk } = fixture(t);
    executable(join(name.startsWith("java") ? jdk : bin, name), version);
    assert.throws(() => checkTools(env), expected);
  });
}

test("a failed probe cannot disclose its output", t => {
  const { env, bin } = fixture(t);
  executable(join(bin, "npm"), "private diagnostic", 1);
  assert.throws(() => checkTools(env), error => {
    assert.match(error.message, /npm.*10\.9\.3/i);
    assert.doesNotMatch(error.message, /private diagnostic/);
    return true;
  });
});

for (const name of ["java", "javac", "jar", "keytool"]) {
  test(`another ${name} on PATH cannot replace a missing JAVA_HOME binary`, t => {
    const { env, jdk, bin } = fixture(t);
    assert.doesNotThrow(() => checkTools(env));
    unlinkSync(join(jdk, name));
    executable(join(bin, name), (name === "java" ? "openjdk" : name) + " 21.0.13.1");
    assert.throws(() => checkTools(env), new RegExp(`\\b${name}\\b`));
  });
}

for (const [directory, names] of [
  ["bin", ["zip", "unzip", "shasum", "mktemp"]],
  ["tools", ["aapt2", "d8", "apksigner", "zipalign", "core-lambda-stubs.jar", "lib/d8.jar", "lib/apksigner.jar"]],
  ["platform", ["android.jar"]]
]) {
  for (const name of names) {
    test(`rejects missing ${name}`, t => {
      const setup = fixture(t);
      unlinkSync(join(setup[directory], name));
      assert.throws(() => checkTools(setup.env), error => error.message.includes(name));
    });
  }
}

for (const [directory, properties, expected] of [
  ["platform", "AndroidVersion.ApiLevel=35\nPkg.Revision=20", /35.*revision 2/i],
  ["platform", "AndroidVersion.ApiLevel=350\nPkg.Revision=2", /35.*revision 2/i],
  ["platform", "AndroidVersion.ApiLevel=35\nPkg.Revision=1\nPkg.Revision=2", /35.*revision 2/i],
  ["tools", "Pkg.Revision=35.0.0=invalid", /35\.0\.0/],
  ["tools", "Pkg.Revision=35.0.01", /35\.0\.0/]
]) {
  test(`rejects incorrect ${directory} metadata ${properties.replace("\n", " ")}`, t => {
    const setup = fixture(t);
    writeFileSync(join(setup[directory], "source.properties"), properties);
    assert.throws(() => checkTools(setup.env), expected);
  });
}
