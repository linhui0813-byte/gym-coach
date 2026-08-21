#!/usr/bin/env node

import { importDraft } from "./lib/content-pipeline.mjs";

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--replace") || args.filter((arg) => arg === "--replace").length > 1) {
    throw new Error("USAGE: npm run draft:import -- [--replace]");
  }

  const result = await importDraft({
    rootDir: process.cwd(),
    inputText: await readStandardInput(),
    replace: args.includes("--replace")
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
