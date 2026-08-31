import { sites } from "@openai/sites-vite-plugin";
import { defineConfig } from "vite";

export default defineConfig(async () => {
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  const { cloudflare } = await import("@cloudflare/vite-plugin");
  const previewPublicDir = process.env.GYM_COACH_PREVIEW_PUBLIC_DIR;
  const previewOutDir = process.env.GYM_COACH_PREVIEW_OUT_DIR;

  return {
    plugins: [sites(), cloudflare()],
    ...(previewPublicDir ? { publicDir: previewPublicDir } : {}),
    ...(previewOutDir ? {
      build: {
        outDir: previewOutDir,
        emptyOutDir: true
      }
    } : {})
  };
});
