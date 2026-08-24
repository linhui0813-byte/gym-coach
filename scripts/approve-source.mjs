#!/usr/bin/env node

import { approveSource } from "./lib/content-pipeline.mjs";
import { parseSourceApprovalArguments } from "./lib/source-approval-cli.mjs";

async function main() {
  const result = await approveSource({
    rootDir: process.cwd(),
    ...parseSourceApprovalArguments(process.argv.slice(2))
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
