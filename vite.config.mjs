import { sites } from "@openai/sites-vite-plugin";
import { defineConfig } from "vite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { firebaseCsp, readFirebaseConfig } from "./src/firebase-config.mjs";

export default defineConfig(async () => {
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  const { cloudflare } = await import("@cloudflare/vite-plugin");
  const previewPublicDir = process.env.GYM_COACH_PREVIEW_PUBLIC_DIR;
  const previewOutDir = process.env.GYM_COACH_PREVIEW_OUT_DIR;
  let webConfig = {};
  try { webConfig = JSON.parse(await readFile(resolve(previewPublicDir ?? "public", "firebase-config.json"), "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const config = readFirebaseConfig(webConfig);

  return {
    plugins: [sites(), cloudflare(), {
      name: "gym-firebase-csp",
      transformIndexHtml(html) {
        return html.replace(/(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*(")/, (_, before, after) => before + firebaseCsp(config) + after);
      }
    }],
    ...(previewPublicDir ? { publicDir: previewPublicDir } : {}),
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "firebase-auth", test: /node_modules[\\/]@firebase[\\/]auth[\\/]/, priority: 20 },
              { name: "firebase-firestore", test: /node_modules[\\/]@firebase[\\/]firestore[\\/]/, priority: 20 }
            ]
          }
        }
      },
      ...(previewOutDir ? { outDir: previewOutDir, emptyOutDir: true } : {})
    }
  };
});
