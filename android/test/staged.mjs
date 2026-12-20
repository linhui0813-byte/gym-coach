// Independent release consumer, including the literal manifest check in 0.0.5's Updater.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, verify, X509Certificate } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const [root, code] = process.argv.slice(2);
const dir = join(root, "history", code);
const tools = join(process.env.ANDROID_HOME, "build-tools/35.0.0");
const read = name => readFileSync(join(root, name));
const label = read("name").toString();
const notes = read("notes").toString();
const cert = new X509Certificate(read("test.der"));
const app = "io.github.linhui0813byte.gymcoach";
assert.deepEqual(readdirSync(dir).sort(),
  ["Gym-Coach-0.0." + code + ".apk", "Gym-Coach-" + code + ".apk", "resources.txt", "update-v2.txt", "update.txt"]);
assert.deepEqual(read("history/head.txt"), readFileSync(join(dir, "update.txt")));
const resources = readFileSync(join(dir, "resources.txt"));
let dex;
for (const legacy of [true, false]) {
  const file = join(dir, "Gym-Coach-" + (legacy ? "0.0." : "") + code + ".apk");
  const apk = readFileSync(file);
  const digest = createHash("sha256").update(apk).digest("hex");
  const bytes = readFileSync(join(dir, legacy ? "update.txt" : "update-v2.txt"));
  assert.ok(bytes.length <= 16384 && apk.length <= 512 * 1024 * 1024);
  const [signature, ...lines] = bytes.toString().split("\n");
  const payload = lines.join("\n");
  assert.equal(payload, ["gym-coach-update-v" + (legacy ? 1 : 2), app, code, apk.length, digest,
    legacy ? `Build ${code} • ${label}\n\n${notes}` : read("name").toString("base64") + "\n" + notes].join("\n"));
  assert.ok(verify("RSA-SHA256", Buffer.from(payload), cert.publicKey, Buffer.from(signature, "base64")));
  const info = execFileSync(join(tools, "aapt2"), ["dump", "badging", file], { encoding: "utf8" });
  assert.ok(info.startsWith(`package: name='${app}' versionCode='${code}' versionName='`));
  if (legacy) {
    assert.ok(Number(code) > 5);
    assert.ok(info.startsWith(`package: name='${app}' versionCode='${code}' versionName='0.0.${code}' `));
    const tree = execFileSync(join(tools, "aapt2"), ["dump", "xmltree", "--file", "AndroidManifest.xml", file]);
    assert.doesNotMatch(tree.toString(), /:(versionCodeMajor|debuggable|testOnly)\(/);
  }
  const verified = execFileSync(join(tools, "apksigner"), ["verify", "--verbose", "--print-certs", file]);
  assert.ok(verified.toString().split("\n").includes("Number of signers: 1"));
  assert.ok(verified.toString().split("\n").includes("Signer #1 certificate SHA-256 digest: " + process.env.GC_SIGNER_SHA256));
  const readApk = asset => execFileSync("unzip", ["-p", file, asset]);
  assert.deepEqual(readApk("assets/version.txt"), read("name"));
  assert.deepEqual(readApk("assets/resources.txt"), resources);
  const current = readApk("classes.dex");
  assert.ok(current.includes("latest/download/update-v2.txt"));
  if (dex) assert.deepEqual(current, dex);
  dex = current;
}
const signed = resources.toString();
const cut = signed.indexOf("\n");
assert.ok(verify("RSA-SHA256", resources.subarray(cut+1), cert.publicKey,
  Buffer.from(signed.slice(0,cut), "base64")));
const list = signed.slice(cut+1).trim().split("\n");
assert.equal(list[0], "gym-coach-illustrations-v1");
assert.equal(Number(list[4]), list.length - 5);
