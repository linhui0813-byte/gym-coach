#!/usr/bin/env node
import { continuePublication, inspectPublication } from "./lib/publication-resume.mjs";

const args = process.argv.slice(2);
try {
  const usage = "USAGE: npm run publication:resume -- --url <exact-youtube-url> [--continue --expect <snapshot-sha256>]";
  const values = {};
  for (let index = 0; index < args.length; index++) {
    const key = args[index];
    if (!["--url", "--continue", "--expect"].includes(key) || Object.hasOwn(values, key)) throw new Error(usage);
    if (key === "--continue") values[key] = true;
    else {
      const value = args[++index];
      if (!value || value.startsWith("--")) throw new Error(usage);
      values[key] = value;
    }
  }
  if (!values["--url"] || Boolean(values["--continue"]) !== Boolean(values["--expect"])) throw new Error(usage);
  const options = { url: values["--url"], expectedSnapshot: values["--expect"] };
  const result = await (values["--continue"] ? continuePublication(options) : inspectPublication(options));
  process.stdout.write(`${JSON.stringify(result)}\n`);
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
