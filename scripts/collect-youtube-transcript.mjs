#!/usr/bin/env node

import { collectYouTubeEvidence } from "./lib/youtube-collector.mjs";

function parseArguments(args) {
  let url = null;
  let replace = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--url" && !url && args[index + 1]) {
      url = args[index + 1];
      index += 1;
    } else if (argument === "--replace" && !replace) {
      replace = true;
    } else {
      throw new Error("USAGE: npm run youtube:collect -- --url <youtube-url> [--replace]");
    }
  }

  if (!url) throw new Error("USAGE: npm run youtube:collect -- --url <youtube-url> [--replace]");
  return { url, replace };
}

async function main() {
  const result = await collectYouTubeEvidence({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2))
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
