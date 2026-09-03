#!/usr/bin/env node

import { resolve } from "node:path";
import { prepareCapturedFrameSemanticCorrection } from "./lib/captured-frame-semantic-correction.mjs";

const USAGE =
  "USAGE: npm run semantic-correction:prepare -- --input private-inputs/<manual-observation> --review data/reviews/<video-id>--<routine-id>.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json";

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

function parseArguments(args) {
  const options = {};
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (["--input", "--review", "--manifest"].includes(argument)) {
      const key = {
        "--input": "inputPath",
        "--review": "reviewPath",
        "--manifest": "manifestPath"
      }[argument];
      const value = args[index + 1];
      if (options[key] || !value || value.startsWith("--")) throw new Error(USAGE);
      options[key] = resolve(value);
      index += 1;
    } else if (!argument.startsWith("--")) {
      positional.push(argument);
    } else {
      throw new Error(USAGE);
    }
  }
  if (!options.inputPath || !options.reviewPath || !options.manifestPath || positional.length !== 1) {
    throw new Error(USAGE);
  }
  return { ...options, draftPath: resolve(positional[0]) };
}

async function main() {
  const result = await prepareCapturedFrameSemanticCorrection({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2)),
    requestText: await readStandardInput()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
