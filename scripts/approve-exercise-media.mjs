#!/usr/bin/env node

import { readFile, realpath } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { approveExerciseMedia } from "./lib/content-pipeline.mjs";

function parseArguments(argv) {
  if (argv.length !== 2 || argv[0] !== "--request" || !argv[1]) {
    throw new Error(
      "EXERCISE_MEDIA_APPROVAL_USAGE: npm run media:approve -- --request <private-inputs/request.json>"
    );
  }
  return argv[1];
}

async function confinedRequestPath(rootDir, requestPath) {
  const privateInputs = await realpath(join(rootDir, "private-inputs"));
  const request = await realpath(resolve(rootDir, requestPath));
  if (!request.startsWith(`${privateInputs}${sep}`)) {
    throw new Error("EXERCISE_MEDIA_APPROVAL_REQUEST_PATH_INVALID: request must stay under private-inputs/");
  }
  return request;
}

async function main() {
  const rootDir = process.cwd();
  const requestArgument = parseArguments(process.argv.slice(2));
  const requestPath = await confinedRequestPath(rootDir, requestArgument);
  let request;
  try {
    request = JSON.parse(await readFile(requestPath, "utf8"));
  } catch {
    throw new Error("EXERCISE_MEDIA_APPROVAL_REQUEST_INVALID: expected one JSON document");
  }
  const result = await approveExerciseMedia({ rootDir, request });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
