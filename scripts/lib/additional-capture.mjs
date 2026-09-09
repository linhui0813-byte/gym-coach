import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";

const hash = value => createHash("sha256").update(value).digest("hex");
const invalid = () => { throw new Error("EXERCISE_MEDIA_CAPTURE_ADDITIONAL_AUTHORIZATION_INVALID"); };
const keys = ["schemaVersion", "approvedBy", "videoId", "routineId", "previousManifestSha256", "previousInvocationCount", "authorizationRef"];
const bindingKeys = ["routineId", "videoId", "inputPath", "inputSha256", "draftPath", "draftSha256", "reviewPath", "reviewSha256"];

async function validateAuthorization(rootDir, authorization, previous, bytes, current) {
  if (!authorization || JSON.stringify(Object.keys(authorization).sort()) !== JSON.stringify([...keys, ...(previous.invocationCount === 5 ? ["reason"] : [])].sort()) ||
      authorization.schemaVersion !== 1 || authorization.approvedBy !== "Hui" ||
      ![3, 4, 5].includes(authorization.previousInvocationCount) || authorization.previousManifestSha256 !== hash(bytes) ||
      typeof authorization.authorizationRef !== "string" || !/^[A-Za-z0-9][A-Za-z0-9:._/-]{0,199}$/.test(authorization.authorizationRef) ||
      authorization.videoId !== previous.videoId || authorization.routineId !== previous.routineId ||
      previous.captureManifestVersion !== 2 || previous.invocationCount !== authorization.previousInvocationCount || (previous.invocationCount < 5 ? previous.entries?.length !== 0 : (!Array.isArray(previous.entries) || previous.entries.length === 0 || authorization.reason !== "player_cover_overlay")) ||
      (previous.invocationCount === 3 && previous.additionalCapture) ||
      (previous.invocationCount >= 4 && (!previous.additionalCapture || authorization.authorizationRef === previous.authorizationRef)) ||
      previous.semanticCorrection || previous.previewAmendment ||
      bindingKeys.some(key => typeof previous[key] !== "string" || previous[key] !== current[key])) invalid();
  if (previous.invocationCount >= 4) await verifyAdditionalCapture(rootDir, previous, previous.invocationCount === 4 ? "failed" : "completed");
}

export async function reserveAdditionalCapture(rootDir, manifestPath, authorization, authorizationRef) {
  const previousManifestText = await readFile(manifestPath, "utf8");
  const previous = JSON.parse(previousManifestText);
  await validateAuthorization(rootDir, authorization, previous, previousManifestText, previous);
  const invocation = previous.invocationCount + 1;
  if (authorization.authorizationRef !== authorizationRef) invalid();
  const directory = join(rootDir, "private-inputs", "additional-captures", previous.routineId);
  await mkdir(directory, { recursive: true });
  if (await realpath(directory) !== directory) invalid();
  const auditPath = join(directory, `invocation-${invocation}.json`);
  const auditBytes = JSON.stringify({ authorization, previousManifestText }, null, 2) + "\n";
  // Exclusive creation reserves the one extra invocation even if the process dies.
  await writeFile(auditPath, auditBytes, { flag: "wx", mode: 0o400 });
  if (invocation === 6) {
    const archive = join(directory, "invocation-6-candidates");
    await mkdir(archive);
    if (await realpath(archive) !== archive) invalid();
    for (const entry of previous.entries) {
      if (!/^[1-9]\d*-[1-9]\d*$/.test(entry.target) || entry.candidatePath !== `private-inputs/exercise-media-candidates/${previous.routineId}/${entry.target}.png`) invalid();
      const source = join(rootDir, entry.candidatePath);
      if (await realpath(source) !== source) invalid();
      const bytes = await readFile(source);
      if (hash(bytes) !== entry.sha256) invalid();
      await writeFile(join(archive, `${entry.target}.png`), bytes, { flag: "wx", mode: 0o400 });
    }
  }
  const additionalCapture = { schemaVersion: 1, kind: "direct_hui_additional_capture",
    auditPath: relative(rootDir, auditPath).split(sep).join("/"), auditSha256: hash(auditBytes),
    invocation, status: "started" };
  await writeFile(manifestPath, JSON.stringify({ ...previous, invocationCount: invocation, additionalCapture }, null, 2) + "\n");
  return additionalCapture;
}

export async function verifyAdditionalCapture(rootDir, manifest, expectedStatus = "completed") {
  const extension = manifest.additionalCapture;
  if (!extension) return false;
  if (![2, 3].includes(manifest.captureManifestVersion) || ![4, 5, 6].includes(manifest.invocationCount) ||
      (manifest.captureManifestVersion === 3 &&
        (!Array.isArray(manifest.huiReplacementBatches) || manifest.huiReplacementBatches.length === 0)) ||
      (expectedStatus === "failed" && manifest.invocationCount !== 4) ||
      extension.schemaVersion !== 1 || extension.kind !== "direct_hui_additional_capture" ||
      extension.invocation !== manifest.invocationCount || extension.status !== expectedStatus ||
      extension.auditPath !== `private-inputs/additional-captures/${manifest.routineId}/invocation-${manifest.invocationCount}.json`) invalid();
  try {
    const path = resolve(rootDir, extension.auditPath);
    if (await realpath(path) !== path) invalid();
    const bytes = await readFile(path);
    if (hash(bytes) !== extension.auditSha256) invalid();
    const audit = JSON.parse(bytes);
    const previous = JSON.parse(audit.previousManifestText);
    await validateAuthorization(rootDir, audit.authorization, previous, audit.previousManifestText, manifest);
    if (previous.invocationCount + 1 !== manifest.invocationCount) invalid();
    if (audit.authorization.authorizationRef !== manifest.authorizationRef) invalid();
    if (manifest.invocationCount === 6) {
      for (const entry of previous.entries) {
        if (!/^[1-9]\d*-[1-9]\d*$/.test(entry.target)) invalid();
        const archive = join(rootDir, "private-inputs", "additional-captures", manifest.routineId, "invocation-6-candidates", `${entry.target}.png`);
        if (await realpath(archive) !== archive || hash(await readFile(archive)) !== entry.sha256) invalid();
      }
    }
  } catch { invalid(); }
  return true;
}
