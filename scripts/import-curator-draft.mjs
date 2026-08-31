#!/usr/bin/env node

import { resolve } from "node:path";
import { importCuratorDraft } from "./lib/curator-pipeline.mjs";

const USAGE =
  "USAGE: npm run curator:import -- --spec private-inputs/<video-id>--<curator-spec>.json [--replace]";

function parseArguments(args) {
  const specificationIndex = args.indexOf("--spec");
  const replaceCount = args.filter((arg) => arg === "--replace").length;
  if (
    specificationIndex === -1 ||
    !args[specificationIndex + 1] ||
    args.filter((arg) => arg === "--spec").length !== 1 ||
    replaceCount > 1
  ) {
    throw new Error(USAGE);
  }
  const consumed = new Set([specificationIndex, specificationIndex + 1]);
  const remaining = args.filter((_, index) => !consumed.has(index));
  if (remaining.some((arg) => arg !== "--replace")) throw new Error(USAGE);
  return {
    specificationPath: resolve(args[specificationIndex + 1]),
    replace: remaining.includes("--replace")
  };
}

async function main() {
  const result = await importCuratorDraft({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2))
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
