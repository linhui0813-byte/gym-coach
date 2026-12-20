import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, realpathSync, statSync, symlinkSync } from "node:fs";
import { isAbsolute, join, sep } from "node:path";
import { checkTools } from "./toolchain.mjs";

function externalDirectory(name) {
  const path = process.env[name];
  if (path && isAbsolute(path) && statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    const dir = realpathSync(path);
    if (!(dir + sep).startsWith(process.cwd() + sep)) return dir;
  }
  throw new Error(`Set ${name} to an existing absolute directory outside the checkout`);
}

function json(path) {
  try { return JSON.parse(readFileSync(path, "utf8")); }
  catch { throw new Error(`Missing or invalid ${path}. Check the checkout and offline install.`); }
}

// npm 10 can discard bad cache entries or silently omit optional packages.
// Verify the locked tarballs ourselves before allowing npm to touch the cache.
function checkCache(cache) {
  const lock = json("package-lock.json");
  if (lock.lockfileVersion !== 3 || !lock.packages?.[""]) throw new Error("Use the checked-in npm v3 lockfile");
  const required = [];
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (!path) continue;
    if (!/^node_modules\/(?:[\w@.-]+\/)*[\w.-]+$/.test(path) || path.split("/").includes("..")) {
      throw new Error("Unexpected package path. Use the checked-in package-lock.json");
    }
    if (!pkg.resolved?.startsWith("https://registry.npmjs.org/")) {
      throw new Error(`Expected registry.npmjs.org for ${path}. Check package-lock.json`);
    }
    if (pkg.optional && ((pkg.os && !pkg.os.includes(process.platform)) ||
        (pkg.cpu && !pkg.cpu.includes(process.arch)))) continue;
    if (!/^sha512-[A-Za-z0-9+/]{86}==$/.test(pkg.integrity)) throw new Error(`Invalid lockfile integrity for ${path}`);
    const hex = Buffer.from(pkg.integrity.slice(7), "base64").toString("hex");
    const file = join(cache, "_cacache/content-v2/sha512", hex.slice(0, 2), hex.slice(2, 4), hex.slice(4));
    let bytes;
    try { bytes = readFileSync(file); }
    catch { throw new Error(`Missing or unreadable cached ${path}. Repeat the proxied cache preparation.`); }
    if ("sha512-" + createHash("sha512").update(bytes).digest("base64") !== pkg.integrity) {
      throw new Error(`Corrupt cached ${path}. Repeat the proxied cache preparation.`);
    }
    required.push([path, pkg.version]);
  }
  if (!required.length) throw new Error("Empty package-lock.json. Use the checked-in lockfile.");
  return required;
}

function run(command, args, message, cwd = process.cwd()) {
  const child = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (child.status !== 0) throw new Error(message);
}

function rebuild() {
  if (!process.env.TMPDIR || process.env.HOME !== process.env.TMPDIR) {
    throw new Error("Run sh android/rebuild.sh for an isolated test build.");
  }
  const cache = externalDirectory("GC_NPM_CACHE");
  const required = checkCache(cache);
  externalDirectory("JAVA_HOME");
  externalDirectory("ANDROID_HOME");
  checkTools(process.env);
  console.log(`Toolchain OK. Verified ${required.length} locked packages in the offline cache.`);

  // npm ci deletes its destination. Give it only our private directory and two manifests.
  const install = join(process.env.TMPDIR, "install");
  mkdirSync(install);
  for (const name of ["package.json", "package-lock.json"]) copyFileSync(name, join(install, name));
  run("npm", ["ci", "--offline", "--cache", cache, "--include=dev", "--include=optional",
    "--ignore-scripts", "--no-audit", "--no-fund", "--no-update-notifier", "--logs-max=0"],
    "Offline npm ci failed. Check the lockfile and prepare GC_NPM_CACHE again.", install);
  for (const [path, version] of required) {
    if (json(join(install, path, "package.json")).version !== version) throw new Error(`Wrong installed version for ${path}`);
  }
  // Exclusive creation prevents two rebuilds from taking over each other's install.
  symlinkSync(join(install, "node_modules"), "node_modules");
  run("sh", ["android/test/run.sh"], "Android JVM checks failed");
  run("node_modules/.bin/vitest", ["run", "--config", "android/vitest.config.mjs"], "Android catalog checks failed");
  run("sh", ["android/test/pair.sh", "--keep-test-apk"], "Android test signing or verification failed");
}

try { rebuild(); }
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
