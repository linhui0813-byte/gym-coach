#!/usr/bin/env node

import { resolve } from "node:path";
import { prepareRejectedPreviewEvidenceAmendment } from "./lib/rejected-preview-evidence-amendment.mjs";

const USAGE =
  "USAGE: npm run preview-amendment:prepare -- --input private-inputs/<corrected-input> --review data/reviews/<video-id>--<routine-id>.json --correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --preview private-inputs/prepublish-previews/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json";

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
    "--correction": "correctionPath",
    "--manifest": "manifestPath",
    "--preview": "previewPath"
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
  const result = await prepareRejectedPreviewEvidenceAmendment({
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
