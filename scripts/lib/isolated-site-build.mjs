import { prepareIllustrationCatalog, writeIllustrationCatalog } from "./illustration-catalog.mjs";
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { buildCatalog } from "./content-pipeline.mjs";

async function copyOptional(source, destination, options = {}) {
  try {
    await cp(source, destination, { recursive: true, ...options });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

export async function copyStaticPublic(source, destination) {
  await copyOptional(source, destination, { filter: path => {
    const name = relative(source, path).split(sep).join("/");
    return !["data/catalog.json", "data/exercise-illustrations.json", "media/exercises", "media/illustrations"].includes(name) && !name.startsWith("media/exercises/") && !name.startsWith("media/illustrations/");
  } });
}

// Build with the production configuration, but keep plugin output, caches and
// generated catalog files inside this invocation's workspace.
export async function buildIsolatedSite({ projectRoot, publicDirectory, outputDirectory, catalog = false, illustrationCandidate = null }) {
  const workspace = await mkdtemp(join(tmpdir(), "gym-site-build-"));
  try {
    for (const path of ["index.html", "package.json", "package-lock.json", "vite.config.mjs", "src"]) {
      await cp(join(projectRoot, path), join(workspace, path), { recursive: true });
    }
    for (const path of ["wrangler.jsonc", "wrangler.json", "wrangler.toml", "worker", ".openai/hosting.json"]) {
      await copyOptional(join(projectRoot, path), join(workspace, path));
    }
    // The node_modules directory itself is private, so Vite's .vite-temp and
    // .vite caches cannot resolve through a shared node_modules symlink.
    await mkdir(join(workspace, "node_modules"));
    for (const name of await readdir(join(projectRoot, "node_modules"))) {
      if (!name.startsWith(".")) {
        await symlink(join(projectRoot, "node_modules", name), join(workspace, "node_modules", name));
      }
    }
    if (publicDirectory) await cp(publicDirectory, join(workspace, "public"), { recursive: true });
    else await copyStaticPublic(join(projectRoot, "public"), join(workspace, "public"));
    if (catalog) {
      await cp(join(projectRoot, "content"), join(workspace, "content"), { recursive: true });
      await cp(join(projectRoot, "data/routines"), join(workspace, "data/routines"), { recursive: true });
      await buildCatalog({ rootDir: workspace });
      if (illustrationCandidate) {
        const { routines } = JSON.parse(await readFile(join(workspace, "public/data/catalog.json"), "utf8"));
        const candidate = await prepareIllustrationCatalog({ rootDir: workspace, routines, ...illustrationCandidate, allowUnapproved: true });
        await writeIllustrationCatalog(workspace, candidate);
      }
    }
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [join(projectRoot, "node_modules/vite/bin/vite.js"), "build"], {
        cwd: workspace,
        env: {
          ...process.env,
          GYM_COACH_PREVIEW_PUBLIC_DIR: join(workspace, "public"),
          GYM_COACH_PREVIEW_OUT_DIR: join(workspace, "dist"),
          WRANGLER_WRITE_LOGS: "false",
          WRANGLER_LOG_PATH: join(workspace, ".wrangler/logs"),
          MINIFLARE_REGISTRY_PATH: join(workspace, ".wrangler/registry")
        },
        stdio: ["ignore", "pipe", "pipe"]
      });
      let output = "";
      const collect = chunk => { output = (output + chunk).slice(-16000); };
      child.stdout.on("data", collect);
      child.stderr.on("data", collect);
      child.once("error", reject);
      child.once("close", code => code === 0 ? resolve() : reject(new Error(`PREPUBLISH_BUILD_FAILED: exit ${code}: ${output}`)));
    });
    await cp(join(workspace, "dist"), outputDirectory, { recursive: true, errorOnExist: true, force: false });
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}
