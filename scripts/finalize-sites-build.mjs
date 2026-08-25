#!/usr/bin/env node

import { copyFile, rm } from "node:fs/promises";

await copyFile("dist/server/index.mjs", "dist/server/index.js");
await Promise.all([
  rm("dist/.DS_Store", { force: true }),
  rm("dist/client/.DS_Store", { force: true })
]);
