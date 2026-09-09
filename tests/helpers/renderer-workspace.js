import { cp, mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copyStaticPublic } from "../../scripts/lib/isolated-site-build.mjs";

export async function rendererWorkspace() {
  const root = await mkdtemp(join(tmpdir(), "gym-renderer-fixture-"));
  for (const path of ["index.html", "package.json", "package-lock.json", "vite.config.mjs", "src", "worker", "wrangler.jsonc", ".openai/hosting.json", "content", "data/routines"]) {
    await cp(join(process.cwd(), path), join(root, path), { recursive: true });
  }
  await copyStaticPublic(join(process.cwd(), "public"), join(root, "public"));
  await symlink(join(process.cwd(), "node_modules"), join(root, "node_modules"));
  await mkdir(join(root, ".wrangler/deploy"), { recursive: true });
  await mkdir(join(root, "dist/client"), { recursive: true });
  await mkdir(join(root, "public/data"), { recursive: true });
  await writeFile(join(root, ".wrangler/deploy/config.json"), "existing owned build state\n");
  await writeFile(join(root, "dist/client/index.html"), "existing owned production output\n");
  await writeFile(join(root, "public/data/catalog.json"), "existing owned generated catalog\n");
  return root;
}
