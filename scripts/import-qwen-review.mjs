#!/usr/bin/env node

import { resolve } from "node:path";
import { acceptQwenReview } from "./lib/content-pipeline.mjs";

const USAGE =
  "USAGE: npm run review:accept -- --input private-inputs/<file> data/drafts/<video-id>--<routine-id>.json";

async function readStandardInput() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) input += chunk;
  return input;
}

function parseArguments(args) {
  const inputIndex = args.indexOf("--input");
  if (
    inputIndex === -1 ||
    !args[inputIndex + 1] ||
    args.filter((arg) => arg === "--input").length !== 1
  ) {
    throw new Error(USAGE);
  }

  const remaining = args.filter(
    (_, index) => index !== inputIndex && index !== inputIndex + 1
  );
  if (remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(USAGE);
  }
  return { inputPath: resolve(args[inputIndex + 1]), draftPath: resolve(remaining[0]) };
}

async function main() {
  const paths = parseArguments(process.argv.slice(2));
  const result = await acceptQwenReview({
    rootDir: process.cwd(),
    ...paths,
    wrapperText: await readStandardInput(),
    reviewedAt: process.env.GYM_COACH_REVIEWED_AT ?? new Date().toISOString()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
