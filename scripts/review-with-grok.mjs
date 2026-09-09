import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { runGrokReview } from "./lib/grok-review.mjs";

try {
  const { values } = parseArgs({ options: {
    input: { type: "string" }, draft: { type: "string" }, repair: { type: "string" }
  } });
  if (values.repair ? values.input || values.draft : !values.input || !values.draft) {
    throw new Error("GROK_REVIEW_USAGE: --input <private-inputs/file> --draft <data/drafts/file>, or --repair <payload.json>");
  }
  const repair = values.repair ? JSON.parse(await readFile(values.repair, "utf8")) : null;
  const wrapper = await runGrokReview({ inputPath: values.input, draftPath: values.draft, repair });
  process.stdout.write(`${JSON.stringify(wrapper, null, 2)}\n`);
} catch (error) {
  // Provider stderr and arbitrary input bytes never reach the operator log.
  const message = /^GROK_REVIEW_[A-Z_]+/.exec(error.message)?.[0] ?? "GROK_REVIEW_FAILED";
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
