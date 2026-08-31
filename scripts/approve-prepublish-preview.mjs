#!/usr/bin/env node

import { resolve } from "node:path";
import { approvePrepublishPreview } from "./lib/prepublish-preview.mjs";

const USAGE =
  "USAGE: npm run prepublish:approve -- --manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --digest <sha256> --approval-ref <opaque-reference>";

function parseArguments(args) {
  const values = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!["--manifest", "--digest", "--approval-ref"].includes(argument) ||
      values[argument] || !args[index + 1] || args[index + 1].startsWith("--")) {
      throw new Error(USAGE);
    }
    values[argument] = args[index + 1];
    index += 1;
  }
  if (Object.keys(values).length !== 3) throw new Error(USAGE);
  return {
    manifestPath: resolve(values["--manifest"]),
    compositeDigest: values["--digest"],
    approvalRef: values["--approval-ref"]
  };
}

async function main() {
  const result = await approvePrepublishPreview({
    rootDir: process.cwd(),
    ...parseArguments(process.argv.slice(2)),
    approvedAt: process.env.GYM_COACH_APPROVED_AT ?? new Date().toISOString()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
