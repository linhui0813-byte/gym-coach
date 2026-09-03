#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { repairCapturedFrameSemanticCorrection } from "./lib/captured-frame-semantic-correction.mjs";

const USAGE =
  "USAGE: npm run semantic-correction:repair -- --correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --rejected-review /path/to/cc-suite-wrapper.json data/drafts/<video-id>--<routine-id>.json";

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
    if (["--correction", "--manifest", "--rejected-review"].includes(argument)) {
      const key = {
        "--correction": "correctionPath",
        "--manifest": "manifestPath",
        "--rejected-review": "rejectedWrapperPath"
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
  if (
    !options.correctionPath ||
    !options.manifestPath ||
    !options.rejectedWrapperPath ||
    positional.length !== 1
  ) {
    throw new Error(USAGE);
  }
  return { ...options, draftPath: resolve(positional[0]) };
}

async function main() {
  const { rejectedWrapperPath, ...paths } = parseArguments(process.argv.slice(2));
  const result = await repairCapturedFrameSemanticCorrection({
    rootDir: process.cwd(),
    ...paths,
    rejectedWrapperText: await readFile(rejectedWrapperPath, "utf8"),
    requestText: await readStandardInput()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
