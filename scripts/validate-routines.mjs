#!/usr/bin/env node

import { validateRepository } from "./lib/content-pipeline.mjs";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--require-policy") || args.filter((arg) => arg === "--require-policy").length > 1) {
    throw new Error("USAGE: npm run content:validate -- [--require-policy]");
  }

  const { report } = await validateRepository({
    rootDir: process.cwd(),
    requirePolicy: args.includes("--require-policy")
  });
  process.stdout.write(`${JSON.stringify(report)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
