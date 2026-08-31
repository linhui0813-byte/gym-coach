#!/usr/bin/env node

import { resolve } from "node:path";
import { replaceHuiSuppliedCandidates } from "./lib/hui-media-replacement.mjs";
import { parseHuiMediaReplacementArguments } from "./lib/hui-media-replacement-cli.mjs";

async function main() {
  const parsed = parseHuiMediaReplacementArguments(process.argv.slice(2));
  const result = await replaceHuiSuppliedCandidates({
    rootDir: process.cwd(),
    manifestPath: resolve(parsed.manifestPath),
    replacements: parsed.replacements.map((replacement) => ({
      ...replacement,
      sourcePath: resolve(replacement.sourcePath)
    })),
    authorizationRef: parsed.authorizationRef
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
