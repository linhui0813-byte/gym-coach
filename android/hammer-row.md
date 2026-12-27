# Hammer Strength Row on Android

This [one-card projection](decisions/0037-hammer-row.draft.md) extends the
published v1 catalog at revision 2. The input must be the current signed
snapshot with 98 cards. Stop if another catalog has been published. Revalidate
the cumulative changes and baseline before preparing a successor. A stale but
correctly signed file cannot tell an offline operator that a newer file exists.

## Inputs held by the manager

Keep the signed predecessor, display JSON, approved PNG and independent pin
outside the checkout. Verify the reserved standalone exercise ID and the exact
reviewed drawing against Hui's approval. Drawing approval conveys no authority
to sign, host, publish or build an APK.

The entry has exactly six fields.

| Field | Required value |
| --- | --- |
| `id` | The reserved lowercase `spike-` UUID |
| `name` | Hammer Strength Row |
| `equipment` | Plate-Loaded Chest-Supported Row Machine |
| `muscles` | Middle trapezius, Rhomboids, Posterior deltoids, Latissimus dorsi, Biceps brachii, as five strings in that order |
| `classification` | Only `sourceName` equal to the name, `group` of `back` and `subgroup` of `upper-middle-back` |
| `image` | Only the lowercase PNG `sha256` and `src` from `illustrationImagePath(id, sha256)` |

Use the manager's independently verified SHA-256 of the **whole entry**.
The digest covers compact UTF-8 JSON with object keys sorted recursively,
array order preserved and no trailing newline. The pin file contains the
lowercase digest with an optional final LF or CRLF. Never calculate the
expected pin from a staging candidate.

## Unsigned comparison

From the repository root, supply external file paths and the intended higher
revision and full lowercase asset commit. The following reads inputs twice
and prints only counts, revisions and body hashes. It makes no Git, network,
signing or output-file calls.

```sh
node --input-type=module - "$PREVIOUS" "$ENTRY" "$PNG" "$PIN_FILE" "$VERSION" "$ASSET_COMMIT" <<'JS'
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { projectHammerRow } from "./android/hammer-row.mjs";
const [previous, file, image, pin, version, commit] = process.argv.slice(2);
async function compare() {
  return projectHammerRow(process.cwd(), {
    previousSigned: await readFile(previous),
    entry: JSON.parse(await readFile(file, "utf8")),
    entrySha256: (await readFile(pin, "utf8")).replace(/\r?\n$/, ""),
    png: await readFile(image), version: Number(version), commit
  });
}
const result = await compare();
assert.deepEqual(await compare(), result);
for (const body of [result.previousPayload, result.payload]) {
  const [, , revision, , count] = body.split("\n");
  console.log(revision, count, createHash("sha256").update(body).digest("hex"));
}
JS
```

Expect 98 then 99 cards. The dry run pins the exact bytes after the first LF
including the last LF. It validates the public registry, source routines,
exclusions and images, then reconstructs revision 2 with the bilateral
45-degree leg press binding. All prior row fields except rank must survive,
including Chest-supported plate-loaded row. Check the new ID, full labels
and drawing against the approved inputs on both passes. The signature line
gets a format check only. Neither the signer nor Git availability is proven.

## Separately authorized staging

Only an authorized release operator with the existing external signer setup,
JDK 21 and locally retained asset commit may run this step. Use a fresh
external output path. No bootstrap is supported.

```sh
sh android/stage-hammer-row.sh "$PREVIOUS" "$NEW" "$ENTRY" "$PNG" "$PIN_FILE" "$VERSION" "$ASSET_COMMIT"
```

The script checks the new PNG at its canonical Git tree path and reads the
actual blob without lazy fetching. FeedTool verifies the prior signature and
compares the same body before signing. It creates one local file. Check the
signed body against the dry run and verify hosted bytes separately before
any authorized publication. Keep the APK seed, routines and approved registry unchanged.

## Verification

Run `./node_modules/.bin/vitest run --config android/vitest.config.mjs` and
`sh android/test/run.sh` on the host. The new tests use synthetic pixels,
a disposable Git repository and ephemeral signatures. They check ordering,
failed transfer, offline recovery, retry, opt-in setup, saved workouts and
both drafts. PNG structure and checksums cannot establish visual accuracy.

A separately authorized device check should confirm one Hammer Strength Row
in All and Back in English A–Z order, both image sizes, separate grips,
chest on the pad and elbows back and out. Check the existing paired row,
bilateral leg press, first-run prompt, offline restart and saved selections.
