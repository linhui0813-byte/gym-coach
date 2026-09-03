#!/usr/bin/env node

import { resolve } from "node:path";
import { prepareRejectedPreviewLeadingExerciseAmendment } from "./lib/rejected-preview-leading-exercise-amendment.mjs";

const USAGE =
  "USAGE: npm run leading-exercise-amendment:prepare -- --input private-inputs/<manual-observation> --review data/reviews/<video-id>--<routine-id>.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --preview private-inputs/prepublish-previews/<routine-id>/manifest.json --rollback private-inputs/exercise-media-candidates/<rollback-directory> --supplied-calf /path/to/image.png data/drafts/<video-id>--<routine-id>.json";

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

function parseArguments(args) {
  const options = {};
  const positional = [];
  const names = {
    "--input": "inputPath",
    "--review": "reviewPath",
    "--manifest": "manifestPath",
    "--preview": "previewPath",
    "--rollback": "rollbackPath",
    "--supplied-calf": "suppliedCalfPath"
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (Object.hasOwn(names, argument)) {
      const key = names[argument];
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
  if (Object.keys(names).some((name) => !options[names[name]]) || positional.length !== 1) {
    throw new Error(USAGE);
  }
  return { ...options, draftPath: resolve(positional[0]) };
}

async function main() {
  const result = await prepareRejectedPreviewLeadingExerciseAmendment({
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
