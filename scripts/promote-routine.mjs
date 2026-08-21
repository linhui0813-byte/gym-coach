#!/usr/bin/env node

import { resolve } from "node:path";
import { promoteRoutine } from "./lib/content-pipeline.mjs";

function parseArguments(args) {
  const inputIndex = args.indexOf("--input");
  if (inputIndex === -1 || !args[inputIndex + 1]) {
    throw new Error(
      "USAGE: npm run routine:promote -- --input private-inputs/<file> data/drafts/<video-id>--<routine-id>.json"
    );
  }

  const inputPath = args[inputIndex + 1];
  const remaining = args.filter((_, index) => index !== inputIndex && index !== inputIndex + 1);
  if (remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(
      "USAGE: npm run routine:promote -- --input private-inputs/<file> data/drafts/<video-id>--<routine-id>.json"
    );
  }

  return { inputPath: resolve(inputPath), draftPath: resolve(remaining[0]) };
}

async function main() {
  const paths = parseArguments(process.argv.slice(2));
  const result = await promoteRoutine({ rootDir: process.cwd(), ...paths });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
