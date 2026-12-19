import assert from "node:assert/strict";
import { createHash, verify, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const code = process.env.GC_VERSION_CODE;
const read = name => readFileSync(join(process.argv[2], name));
const apk = read(code + ".apk");
const digest = createHash("sha256").update(apk).digest("hex");
assert.deepEqual(read("feed/Gym-Coach-0.0." + code + ".apk"), apk);
const [signature, ...lines] = read("feed/update.txt").toString().split("\n");
const payload = lines.join("\n");
assert.equal(payload, ["gym-coach-update-v1", "io.github.linhui0813byte.gymcoach", code, apk.length,
  digest, read("notes").toString()].join("\n"));
const cert = new X509Certificate(read("test.der"));
assert.ok(verify("RSA-SHA256", Buffer.from(payload), cert.publicKey, Buffer.from(signature, "base64")));
const resources = read("feed/resources.txt");
const signed = resources.toString();
const cut = signed.indexOf("\n");
assert.ok(verify("RSA-SHA256", resources.subarray(cut+1), cert.publicKey,
  Buffer.from(signed.slice(0,cut), "base64")));
const list = signed.slice(cut+1).trim().split("\n");
assert.equal(list[0], "gym-coach-illustrations-v1");
assert.equal(Number(list[4]), list.length - 5);
