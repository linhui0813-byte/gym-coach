#!/usr/bin/env node

import { resolve } from "node:path";
import { promoteRoutine } from "./lib/content-pipeline.mjs";

const USAGE =
  "USAGE: npm run routine:promote -- --input private-inputs/<file> --review data/reviews/<video-id>--<routine-id>.json data/drafts/<video-id>--<routine-id>.json";

function parseArguments(args) {
  const inputIndex = args.indexOf("--input");
  const reviewIndex = args.indexOf("--review");
  if (
    inputIndex === -1 ||
    reviewIndex === -1 ||
    !args[inputIndex + 1] ||
    !args[reviewIndex + 1] ||
    args.filter((arg) => arg === "--input").length !== 1 ||
    args.filter((arg) => arg === "--review").length !== 1
  ) {
    throw new Error(USAGE);
  }

  const inputPath = args[inputIndex + 1];
  const reviewPath = args[reviewIndex + 1];
  const consumed = new Set([
    inputIndex,
    inputIndex + 1,
    reviewIndex,
    reviewIndex + 1
  ]);
  const remaining = args.filter((_, index) => !consumed.has(index));
  if (remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(USAGE);
  }

  return {
    inputPath: resolve(inputPath),
    reviewPath: resolve(reviewPath),
    draftPath: resolve(remaining[0])
  };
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
