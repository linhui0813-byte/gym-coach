#!/usr/bin/env node

import { resolve } from "node:path";
import { preparePrepublishPreview } from "./lib/prepublish-preview.mjs";

const USAGE =
  "USAGE: npm run prepublish:prepare -- --input private-inputs/<file> --review data/reviews/<video-id>--<routine-id>.json --candidates private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json";

function parseArguments(args) {
  const values = {};
  const remaining = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (["--input", "--review", "--candidates"].includes(argument)) {
      if (values[argument] || !args[index + 1] || args[index + 1].startsWith("--")) {
        throw new Error(USAGE);
      }
      values[argument] = args[index + 1];
      index += 1;
    } else {
      remaining.push(argument);
    }
  }
  if (!values["--input"] || !values["--review"] || !values["--candidates"] ||
    remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(USAGE);
  }
  return {
    inputPath: resolve(values["--input"]),
    reviewPath: resolve(values["--review"]),
    candidateManifestPath: resolve(values["--candidates"]),
    draftPath: resolve(remaining[0])
  };
}

async function main() {
  const result = await preparePrepublishPreview({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2))
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
