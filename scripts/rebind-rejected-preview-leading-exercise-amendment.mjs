#!/usr/bin/env node

import { resolve } from "node:path";
import { rebindRejectedPreviewLeadingExerciseAmendment } from "./lib/rejected-preview-leading-exercise-amendment.mjs";

const USAGE =
  "USAGE: npm run leading-exercise-amendment:rebind -- --amendment private-inputs/rejected-preview-leading-exercise-amendments/<routine-id>/amendment.json --input private-inputs/rejected-preview-leading-exercise-amendments/<routine-id>/amended-input.md --review data/reviews/<video-id>--<routine-id>.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json";

function parseArguments(args) {
  const options = {};
  const positional = [];
  const names = {
    "--amendment": "amendmentPath",
    "--input": "inputPath",
    "--review": "reviewPath",
    "--manifest": "manifestPath"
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
  const result = await rebindRejectedPreviewLeadingExerciseAmendment({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2))
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
