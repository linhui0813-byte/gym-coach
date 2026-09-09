import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, readdir, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { stableJsonStringify } from "./routine-data.mjs";
import { buildIsolatedSite } from "./isolated-site-build.mjs";

const hash = value => createHash("sha256").update(value).digest("hex");
const SESSION_PATH = "/__gym_preview_session.json";
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };

async function snapshotFiles(root, prefix = "") {
  const files = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error("PREVIEW_SYMLINK_REJECTED");
    if (entry.isDirectory()) files.push(...await snapshotFiles(root, path));
    else if (entry.isFile()) {
      const bytes = await readFile(join(root, path));
      files.push({ path, bytes, sha256: hash(bytes), size: bytes.length });
    }
  }
  return files.sort((left, right) => left.path.localeCompare(right.path, "en"));
}

export async function startPreviewServer({ siteRoot, expectedFiles, compositeDigest = null }) {
  const files = await snapshotFiles(await realpath(siteRoot));
  const descriptions = files.map(({ bytes: _bytes, ...file }) => file).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (expectedFiles && stableJsonStringify(descriptions) !== stableJsonStringify(expectedFiles)) {
    throw new Error("PREVIEW_FILES_MISMATCH");
  }
  const byPath = new Map(files.map(file => [`/${file.path}`, file]));
  if (!byPath.has("/index.html")) throw new Error("PREVIEW_INDEX_MISSING");
  const identity = Object.freeze({ runId: randomUUID(), compositeDigest, filesSha256: hash(stableJsonStringify(descriptions)) });
  // Responses come from this verified immutable snapshot, even if a subsequent
  // build replaces the canonical preview directory while this server is open.
  const server = createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Gym-Preview-Run", identity.runId);
    if (!["GET", "HEAD"].includes(request.method)) {
      response.writeHead(405); response.end(); return;
    }
    let path;
    try { path = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname); }
    catch { response.writeHead(400); response.end(); return; }
    if (path === SESSION_PATH) {
      response.setHeader("Content-Type", "application/json");
      response.end(request.method === "HEAD" ? undefined : JSON.stringify(identity));
      return;
    }
    const file = byPath.get(path === "/" ? "/index.html" : path);
    if (!file) { response.writeHead(404); response.end(); return; }
    response.setHeader("Content-Type", MIME[extname(file.path)] ?? "application/octet-stream");
    response.setHeader("Content-Length", file.size);
    response.end(request.method === "HEAD" ? undefined : file.bytes);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const url = `http://127.0.0.1:${server.address().port}/`;
  let closed;
  const close = () => closed ??= new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
  return { url, identity, close };
}

export async function verifyPreviewSession(url, identity) {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" || parsed.hostname !== "127.0.0.1" || parsed.username || parsed.password) {
    throw new Error("PREVIEW_URL_INVALID");
  }
  const response = await fetch(new URL(SESSION_PATH, parsed), { signal: AbortSignal.timeout(5000), redirect: "error" });
  const actual = await response.json();
  if (!response.ok || stableJsonStringify(actual) !== stableJsonStringify(identity)) {
    throw new Error("PREVIEW_SESSION_MISMATCH");
  }
  return actual;
}

export async function startPrepublishPreview({ rootDir = process.cwd(), manifestPath, compositeDigest }) {
  const root = await realpath(rootDir);
  const previewBase = join(root, "private-inputs/prepublish-previews");
  const path = await realpath(resolve(root, manifestPath));
  if (!path.startsWith(`${previewBase}${sep}`)) throw new Error("PREVIEW_MANIFEST_PATH_INVALID");
  let manifest;
  try { manifest = JSON.parse(await readFile(path, "utf8")); }
  catch { throw new Error("PREVIEW_MANIFEST_INVALID"); }
  const { compositeDigest: stored, ...body } = manifest;
  if (manifest.prepublishManifestVersion !== 1 || manifest.state !== "AWAITING_HUI_PREVIEW_APPROVAL" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.routineId) || !Array.isArray(manifest.builtClientFiles)) {
    throw new Error("PREVIEW_MANIFEST_INVALID");
  }
  if (stored !== compositeDigest || !/^[a-f0-9]{64}$/.test(stored) || hash(stableJsonStringify(body)) !== stored) {
    throw new Error("PREVIEW_DIGEST_MISMATCH");
  }
  const siteRoot = await realpath(resolve(root, manifest.siteRoot));
  const routineBase = join(previewBase, manifest.routineId);
  if (!siteRoot.startsWith(`${routineBase}${sep}`)) throw new Error("PREVIEW_SITE_PATH_INVALID");
  return startPreviewServer({ siteRoot, expectedFiles: manifest.builtClientFiles, compositeDigest });
}

export async function startCatalogPreview({ projectRoot = process.cwd() } = {}) {
  const workspace = await mkdtemp(join(tmpdir(), "gym-catalog-preview-"));
  try {
    await buildIsolatedSite({ projectRoot, outputDirectory: join(workspace, "site"), catalog: true });
    const server = await startPreviewServer({ siteRoot: join(workspace, "site/client") });
    return { ...server, async close() {
      try { await server.close(); }
      finally { await rm(workspace, { recursive: true, force: true }); }
    } };
  } catch (error) {
    await rm(workspace, { recursive: true, force: true });
    throw error;
  }
}
