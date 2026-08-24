#!/usr/bin/env node

import { captureExerciseMediaCandidates } from "./lib/exercise-media-capture.mjs";
import { parseCaptureArguments } from "./lib/exercise-media-capture-cli.mjs";
import { captureYouTubePlayerFrame } from "./lib/exercise-media-player.mjs";

async function main() {
  const options = parseCaptureArguments(process.argv.slice(2));
  const result = await captureExerciseMediaCandidates({
    rootDir: process.cwd(),
    ...options,
    captureFrame: captureYouTubePlayerFrame
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
