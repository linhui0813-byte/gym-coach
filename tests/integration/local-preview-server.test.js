import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startPreviewServer, startPrepublishPreview, startCatalogPreview, verifyPreviewSession } from "../../scripts/lib/local-preview-server.mjs";
import { stableJsonStringify } from "../../scripts/lib/routine-data.mjs";
import { rendererWorkspace } from "../helpers/renderer-workspace.js";

const hash = value => createHash("sha256").update(value).digest("hex");
const cleanups = [];
afterEach(async () => { for (const close of cleanups.splice(0).reverse()) await close(); });

async function fixture(label = "preview") {
  const rootDir = await mkdtemp(join(tmpdir(), "gym-preview-server-"));
  cleanups.push(() => rm(rootDir, { recursive: true, force: true }));
  const siteRoot = join(rootDir, "private-inputs/prepublish-previews/server-routine/site/client");
  await mkdir(siteRoot, { recursive: true });
  const html = `<!doctype html><title>${label}</title><main>${label}</main>`;
  await writeFile(join(siteRoot, "index.html"), html);
  await writeFile(join(rootDir, "private-secret.txt"), "not public");
  const manifestBody = {
    prepublishManifestVersion: 1, state: "AWAITING_HUI_PREVIEW_APPROVAL", routineId: "server-routine",
    siteRoot: "private-inputs/prepublish-previews/server-routine/site/client",
    builtClientFiles: [{ path: "index.html", sha256: hash(html), size: Buffer.byteLength(html) }]
  };
  const manifest = { ...manifestBody, compositeDigest: hash(stableJsonStringify(manifestBody)) };
  const manifestPath = join(siteRoot, "../../manifest.json");
  await writeFile(manifestPath, stableJsonStringify(manifest));
  return { rootDir, siteRoot, html, manifestPath, manifest, compositeDigest: manifest.compositeDigest };
}

async function serve(options) {
  const server = await startPreviewServer(options);
  cleanups.push(server.close);
  return server;
}

describe("isolated local preview servers", () => {
  it("serves two immutable previews with 4173 occupied and closes only its own resources", async () => {
    const occupant = createServer((request, response) => response.end("unrelated listener"));
    const occupiedByUs = await new Promise((resolve, reject) => {
      occupant.once("error", error => error.code === "EADDRINUSE" ? resolve(false) : reject(error));
      occupant.listen(4173, "127.0.0.1", () => resolve(true));
    });
    if (occupiedByUs) cleanups.push(() => new Promise(resolve => occupant.close(resolve)));
    const left = await fixture("left");
    const right = await fixture("right");
    const [a, b] = await Promise.all([serve(left), serve(right)]);
    expect(a.url).not.toBe(b.url);
    expect(new URL(a.url).port).not.toBe("4173");
    expect(await (await fetch(a.url)).text()).toBe(left.html);
    expect(await (await fetch(b.url)).text()).toBe(right.html);
    await expect(verifyPreviewSession(a.url, a.identity)).resolves.toEqual(a.identity);
    await expect(verifyPreviewSession(b.url, a.identity)).rejects.toThrow("PREVIEW_SESSION_MISMATCH");
    await writeFile(join(left.siteRoot, "index.html"), "changed after serving");
    expect(await (await fetch(a.url)).text()).toBe(left.html);
    await a.close();
    await expect(fetch(a.url)).rejects.toThrow();
    expect(await (await fetch(b.url)).text()).toBe(right.html);
    expect(await readFile(join(left.siteRoot, "index.html"), "utf8")).toBe("changed after serving");
    if (occupiedByUs) expect(await (await fetch("http://127.0.0.1:4173")).text()).toBe("unrelated listener");
  });

  it("binds the served files to the exact preview manifest and digest", async () => {
    const workspace = await fixture();
    const server = await startPrepublishPreview(workspace);
    cleanups.push(server.close);
    expect(server.identity.compositeDigest).toBe(workspace.compositeDigest);
    expect(await (await fetch(server.url)).text()).toBe(workspace.html);
    await expect(startPrepublishPreview({ ...workspace, compositeDigest: "0".repeat(64) })).rejects.toThrow("PREVIEW_DIGEST_MISMATCH");
    await writeFile(join(workspace.siteRoot, "index.html"), "tampered");
    await expect(startPrepublishPreview(workspace)).rejects.toThrow("PREVIEW_FILES_MISMATCH");
  });

  it("rejects added public files and corrupted manifests", async () => {
    const workspace = await fixture();
    await writeFile(join(workspace.siteRoot, "unexpected.txt"), "extra");
    await expect(startPrepublishPreview(workspace)).rejects.toThrow("PREVIEW_FILES_MISMATCH");
    await writeFile(workspace.manifestPath, "not json");
    await expect(startPrepublishPreview(workspace)).rejects.toThrow("PREVIEW_MANIFEST_INVALID");
  });

  it("never serves parent paths or follows a symlink outside the public directory", async () => {
    const workspace = await fixture();
    const server = await serve(workspace);
    for (const path of ["/../private-secret.txt", "/%2e%2e%2fprivate-secret.txt", "/missing.js"]) {
      expect((await fetch(new URL(path, server.url))).status).toBe(404);
    }
    await symlink(join(workspace.rootDir, "private-secret.txt"), join(workspace.siteRoot, "linked.txt"));
    await expect(startPreviewServer(workspace)).rejects.toThrow("PREVIEW_SYMLINK_REJECTED");
  });

  it("rejects a manifest that names a site outside its private preview directory", async () => {
    const workspace = await fixture();
    const body = { ...workspace.manifest, siteRoot: "." };
    delete body.compositeDigest;
    const compositeDigest = hash(stableJsonStringify(body));
    await writeFile(workspace.manifestPath, stableJsonStringify({ ...body, compositeDigest }));
    await expect(startPrepublishPreview({ ...workspace, compositeDigest })).rejects.toThrow("PREVIEW_SITE_PATH_INVALID");
  });

  it("serves the real generated catalog and cleans up its owned build and listener", async () => {
    const projectRoot = await rendererWorkspace();
    cleanups.push(() => rm(projectRoot, { recursive: true, force: true }));
    const catalogPath = join(projectRoot, "public/data/catalog.json");
    const before = await readFile(catalogPath);
    const server = await startCatalogPreview({ projectRoot });
    cleanups.push(server.close);
    const response = await fetch(new URL("data/catalog.json", server.url));
    expect(response.headers.get("content-type")).toBe("application/json");
    const catalog = await response.json();
    expect(catalog.catalogVersion).toBe(4);
    expect(catalog.count).toBeGreaterThan(0);
    expect(catalog.routines).toHaveLength(catalog.count);
    expect(await readFile(catalogPath)).toEqual(before);
    await server.close();
    await expect(fetch(server.url)).rejects.toThrow();
    await expect(startCatalogPreview({ projectRoot: "/missing-gym-test-project" })).rejects.toMatchObject({ code: "ENOENT" });
  }, 15000);

  it("allows read-only HTTP methods and checks session URLs", async () => {
    const server = await serve(await fixture());
    const head = await fetch(server.url, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect(head.headers.get("x-gym-preview-run")).toBe(server.identity.runId);
    expect((await fetch(server.url, { method: "POST" })).status).toBe(405);
    expect((await fetch(new URL("/%zz", server.url))).status).toBe(400);
    await expect(verifyPreviewSession("https://example.com", server.identity)).rejects.toThrow("PREVIEW_URL_INVALID");
  });

  it("rejects a site without an index and a manifest outside the preview directory", async () => {
    const workspace = await fixture();
    await rm(join(workspace.siteRoot, "index.html"));
    await expect(startPreviewServer(workspace)).rejects.toThrow("PREVIEW_INDEX_MISSING");
    const outside = join(workspace.rootDir, "manifest.json");
    await writeFile(outside, stableJsonStringify(workspace.manifest));
    await expect(startPrepublishPreview({ ...workspace, manifestPath: outside })).rejects.toThrow("PREVIEW_MANIFEST_PATH_INVALID");
    await writeFile(workspace.manifestPath, stableJsonStringify({ ...workspace.manifest, state: "unverified" }));
    await expect(startPrepublishPreview(workspace)).rejects.toThrow("PREVIEW_MANIFEST_INVALID");
  });
});
