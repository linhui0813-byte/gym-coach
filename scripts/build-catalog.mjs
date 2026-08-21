#!/usr/bin/env node

import { buildCatalog } from "./lib/content-pipeline.mjs";

async function main() {
  if (process.argv.length !== 2) {
    throw new Error("USAGE: npm run catalog:build");
  }
  const result = await buildCatalog({ rootDir: process.cwd() });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
