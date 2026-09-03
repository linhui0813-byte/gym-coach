#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { acceptQwenReview } from "./lib/content-pipeline.mjs";

const USAGE =
  "USAGE: npm run review:accept -- --input private-inputs/<file> [--goal-correction /path/to/initial-cc-suite-wrapper.json | --semantic-correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json | --preview-amendment private-inputs/rejected-preview-evidence-amendments/<routine-id>/amendment.json | --leading-exercise-amendment private-inputs/rejected-preview-leading-exercise-amendments/<routine-id>/amendment.json] data/drafts/<video-id>--<routine-id>.json";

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

  const correctionIndex = args.indexOf("--semantic-correction");
  if (
    correctionIndex !== -1 &&
    (!args[correctionIndex + 1] ||
      args.filter((arg) => arg === "--semantic-correction").length !== 1)
  ) {
    throw new Error(USAGE);
  }
  const goalCorrectionIndex = args.indexOf("--goal-correction");
  if (
    goalCorrectionIndex !== -1 &&
    (!args[goalCorrectionIndex + 1] ||
      args.filter((arg) => arg === "--goal-correction").length !== 1)
  ) {
    throw new Error(USAGE);
  }
  const previewAmendmentIndex = args.indexOf("--preview-amendment");
  if (
    previewAmendmentIndex !== -1 &&
    (!args[previewAmendmentIndex + 1] ||
      args.filter((arg) => arg === "--preview-amendment").length !== 1)
  ) {
    throw new Error(USAGE);
  }
  const leadingExerciseAmendmentIndex = args.indexOf("--leading-exercise-amendment");
  if (
    leadingExerciseAmendmentIndex !== -1 &&
    (!args[leadingExerciseAmendmentIndex + 1] ||
      args.filter((arg) => arg === "--leading-exercise-amendment").length !== 1)
  ) {
    throw new Error(USAGE);
  }
  if ([
    correctionIndex,
    goalCorrectionIndex,
    previewAmendmentIndex,
    leadingExerciseAmendmentIndex
  ].filter(
    (index) => index !== -1
  ).length > 1) {
    throw new Error(USAGE);
  }
  const excluded = new Set([inputIndex, inputIndex + 1]);
  if (correctionIndex !== -1) {
    excluded.add(correctionIndex);
    excluded.add(correctionIndex + 1);
  }
  if (goalCorrectionIndex !== -1) {
    excluded.add(goalCorrectionIndex);
    excluded.add(goalCorrectionIndex + 1);
  }
  if (previewAmendmentIndex !== -1) {
    excluded.add(previewAmendmentIndex);
    excluded.add(previewAmendmentIndex + 1);
  }
  if (leadingExerciseAmendmentIndex !== -1) {
    excluded.add(leadingExerciseAmendmentIndex);
    excluded.add(leadingExerciseAmendmentIndex + 1);
  }
  const remaining = args.filter((_, index) => !excluded.has(index));
  if (remaining.length !== 1 || remaining[0].startsWith("--")) {
    throw new Error(USAGE);
  }
  return {
    inputPath: resolve(args[inputIndex + 1]),
    draftPath: resolve(remaining[0]),
    semanticCorrectionPath:
      correctionIndex === -1 ? null : resolve(args[correctionIndex + 1]),
    previewAmendmentPath:
      previewAmendmentIndex === -1 ? null : resolve(args[previewAmendmentIndex + 1]),
    leadingExerciseAmendmentPath:
      leadingExerciseAmendmentIndex === -1
        ? null
        : resolve(args[leadingExerciseAmendmentIndex + 1]),
    goalCorrectionPath:
      goalCorrectionIndex === -1 ? null : resolve(args[goalCorrectionIndex + 1])
  };
}

async function main() {
  const paths = parseArguments(process.argv.slice(2));
  const { goalCorrectionPath, ...reviewPaths } = paths;
  const result = await acceptQwenReview({
    rootDir: process.cwd(),
    ...reviewPaths,
    goalCorrectionWrapperText:
      goalCorrectionPath === null ? null : await readFile(goalCorrectionPath, "utf8"),
    wrapperText: await readStandardInput(),
    reviewedAt: process.env.GYM_COACH_REVIEWED_AT ?? new Date().toISOString()
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
