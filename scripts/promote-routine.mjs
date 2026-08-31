#!/usr/bin/env node

import { resolve } from "node:path";
import { promoteApprovedPreview } from "./lib/content-pipeline.mjs";

const USAGE =
  "USAGE: npm run routine:promote -- --input private-inputs/<file> --review data/reviews/<video-id>--<routine-id>.json --preview-manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --preview-approval private-inputs/prepublish-previews/<routine-id>/approval.json data/drafts/<video-id>--<routine-id>.json";

function parseArguments(args) {
  const allowed = new Set([
    "--input",
    "--review",
    "--preview-manifest",
    "--preview-approval"
  ]);
  const values = {};
  const remaining = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!allowed.has(argument)) {
      remaining.push(argument);
      continue;
    }
    if (values[argument] || !args[index + 1] || args[index + 1].startsWith("--")) {
      throw new Error(USAGE);
    }
    values[argument] = args[index + 1];
    index += 1;
  }
  if ([...allowed].some((argument) => !values[argument])) {
    throw new Error(USAGE);
  }
  if (remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(USAGE);
  }

  return {
    inputPath: resolve(values["--input"]),
    reviewPath: resolve(values["--review"]),
    manifestPath: resolve(values["--preview-manifest"]),
    approvalPath: resolve(values["--preview-approval"]),
    draftPath: resolve(remaining[0])
  };
}

async function main() {
  const paths = parseArguments(process.argv.slice(2));
  const result = await promoteApprovedPreview({ rootDir: process.cwd(), ...paths });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
