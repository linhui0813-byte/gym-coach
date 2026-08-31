#!/usr/bin/env node

import { resolve } from "node:path";
import { acceptCuratorReview } from "./lib/curator-pipeline.mjs";

const USAGE =
  "USAGE: npm run curator:review:accept -- --spec private-inputs/<video-id>--<curator-spec>.json data/drafts/<video-id>--<routine-id>.json";

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

function parseArguments(args) {
  const specificationIndex = args.indexOf("--spec");
  if (
    specificationIndex === -1 ||
    !args[specificationIndex + 1] ||
    args.filter((arg) => arg === "--spec").length !== 1
  ) {
    throw new Error(USAGE);
  }
  const remaining = args.filter(
    (_, index) => index !== specificationIndex && index !== specificationIndex + 1
  );
  if (remaining.length !== 1 || remaining[0].startsWith("--")) throw new Error(USAGE);
  return {
    specificationPath: resolve(args[specificationIndex + 1]),
    draftPath: resolve(remaining[0])
  };
}

async function main() {
  const result = await acceptCuratorReview({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2)),
    wrapperText: await readStandardInput(),
    reviewedAt: process.env.GYM_COACH_REVIEWED_AT ?? new Date().toISOString()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
