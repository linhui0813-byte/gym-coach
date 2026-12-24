import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { formatResourceRows, verifyRetainedAsset } from "./catalog.mjs";
import { prepareHammerRow } from "./hammer-row.mjs";
import { pulldownAddition } from "./scissor-pulldown.mjs";

async function project(root, { previousSigned, version, hammer, pulldown }) {
  if (!hammer || !pulldown) throw new Error("Both Back additions are required");
  // One pinned revision 2 reconstruction, including the corrected leg press and paired row.
  const row = await prepareHammerRow(root, { ...hammer, previousSigned, version });
  const pull = pulldownAddition(row.library, row.cards, { ...pulldown, version });
  if (row.card.sourceKey === pull.card.sourceKey) throw new Error("Duplicate Back exercise ID");
  if (row.card.binding[1] === pull.card.binding[1]) throw new Error("Reused Back image");
  const payload = formatResourceRows([...row.cards, row.card, pull.card], version);
  return { previousPayload: row.previousPayload, payload, rowAsset: row.asset, pullAsset: pull.asset };
}

// Unsigned comparison only. FeedTool authenticates the predecessor during staging.
export async function projectCombinedBack(root, options) {
  const { previousPayload, payload } = await project(root, options);
  return { previousPayload, payload };
}

async function input(entry, png, pin, commit) {
  return { entry: JSON.parse(await readFile(entry, "utf8")), png: await readFile(png),
    entrySha256: (await readFile(pin, "utf8")).replace(/\r?\n$/, ""), commit };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [baseline, output, previous, version, ...args] = process.argv.slice(2);
  if (args.length !== 8 || !/^[1-9]\d*$/.test(version)) throw new Error("Bad combined Back staging arguments");
  const root = fileURLToPath(new URL("../", import.meta.url));
  const hammer = await input(...args.slice(0, 4));
  const pulldown = await input(...args.slice(4));
  const result = await project(root, { previousSigned: await readFile(previous), version: Number(version), hammer, pulldown });
  verifyRetainedAsset(root, hammer.commit, result.rowAsset, hammer.entry.name);
  verifyRetainedAsset(root, pulldown.commit, result.pullAsset, pulldown.entry.name);
  await writeFile(baseline, result.previousPayload, { flag: "wx" });
  await writeFile(output, result.payload, { flag: "wx" });
}
