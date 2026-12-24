# Stage a batch of Android exercise additions

Use this path for **one or more new standalone exercises**, not corrections,
withdrawals or first publication. It extends the last published signed v1
`resources.txt`, **not** the bundled registry export. For example, stage 20
against 100; after that 120-row release is public and verified, stage the
next addition against those 120. Each batch increments the catalog revision
once. Neither the website nor the APK seed changes.

## Before staging

Ship must independently confirm the current public predecessor and its signer,
review the **complete** selection against the approved records, and check
reserved IDs, movement equivalents, pending duplicates, exclusions and source
evidence. Keep the required independent drawing review, Ron then Hui for private
art, and Hui's exact preview approval for each selected display and PNG. An
approval is not permission to sign, host or publish. Stop on any uncertainty.

Use a trusted checkout with current sources, registry and blacklist, the
[pinned Node environment](README.md#one-time-setup), installed dependencies and
Git with `--no-lazy-fetch`. Keep private inputs, approvals, keys, scratch and
outputs outside the checkout. Use regular files, UTF-8 JSON without duplicate
keys, and lowercase hexadecimal hashes. Do not include private evidence in
any display or staging file.

* `PREVIOUS`: exact bytes of the verified public signed envelope, including
  the signature line and final LF. No `--first` or empty catalog.
* `SELECTION`: separate manager-controlled JSON (up to 1 MiB), exactly this
  shape, with one object per approved addition. Each commit may differ.

  ```json
  {
    "predecessorSha256": "<SHA-256 of all PREVIOUS bytes>",
    "additions": [
      {
        "id": "<reserved spike- UUID>",
        "entrySha256": "<SHA-256 of the complete approved display>",
        "pngSha256": "<SHA-256 of the approved PNG bytes>",
        "commit": "<40 hex digits of the retained asset commit>"
      }
    ]
  }
  ```

* `SELECTION_SHA256`: **independently trusted** SHA-256 of the exact selection
  file bytes, including any whitespace. The manager must bind and protect this
  value separately after the private gates. Never derive expected approvals
  from incoming files or take a replacement digest from their supplier. The
  tool cannot detect someone replacing both the selection and its trust pin.
* `CANDIDATES`: JSON array (up to 8 MiB), one display per selected ID in any
  order. Each has only `id` (lowercase `spike-` UUID), `name`, `equipment`,
  `muscles` (ordered labels), `classification` and `image`. Classification has
  `sourceName` equal to `name`, `group` and `subgroup` (a matching child or
  `null`) from the [taxonomy](../src/illustration-taxonomy.mjs). Image has
  `sha256` and `src` equal to `/media/illustrations/<id>/v1-<first 12 hash digits>.png`.
  `entrySha256` covers this **entire object**, including non-wire fields:
  compact UTF-8 JSON with recursively sorted object keys, array order preserved,
  no trailing newline, as in `checkDisplayPin`.
* `PNG_DIR`: exactly one `<id>.png` per selected ID and nothing else. Each
  must match the approved bytes and a locally available regular Git blob at
  `content/illustration-assets/<id>/v1-<first 12 hash digits>.png` in its
  pinned commit. PNG structure and checksums are not visual review or a full
  image decoder.

## Dry run and signing

From the repository root:

```sh
sh android/stage-catalog-batch.sh "$PREVIOUS" --dry-run \
  "$SELECTION" "$SELECTION_SHA256" "$CANDIDATES" "$PNG_DIR"
```

This reads the local Git objects, checks the selection, display and image
bindings, and prints only `version`, `count` and `payloadSha256` on success.
It checks the exact envelope pin, signature **format** and canonical baseline
round trip, **not** signature authenticity or every client wire constraint.
It does not need signing credentials, write a catalog or contact a server.

For separately authorized staging, use JDK 21 and the three existing
[external signer variables](README.md#local-release-preparation). Set `TMPDIR`
to private writable scratch on the **same filesystem** as the two fresh output
paths, with hard links supported. Use the same Node/ICU environment throughout.

```sh
sh android/stage-catalog-batch.sh "$PREVIOUS" "$NEW" \
  "$SELECTION" "$SELECTION_SHA256" "$CANDIDATES" "$PNG_DIR"
sh android/stage-catalog-batch.sh "$PREVIOUS" "$REPEAT" \
  "$SELECTION" "$SELECTION_SHA256" "$CANDIDATES" "$PNG_DIR"
cmp "$NEW" "$REPEAT"
tail -n +2 "$NEW" | shasum -a 256
```

Stop on any error or mismatch with the dry-run payload digest. FeedTool
verifies the same predecessor snapshot and exact body, signs the successor
and verifies it before a complete local file becomes visible. Nothing is
overwritten. A retry requires a fresh destination. Check all prior row fields
except rank, the new rows against the approved records and English A–Z ranks.
Rows stay ID-sorted. The [wire limits](README.md#wire-and-storage-contract)
apply: at most 1,000 total rows, 1 MiB signed, 16 MiB per PNG and revision
at most 2,147,483,647. The tool does not split an oversized batch.

The offline command does **not** prove public freshness, private approval,
continued retention of prior artwork or remote availability. Ship must verify
public URL bytes and retention, preserve all referenced commits, and recheck
that the current public predecessor still matches **immediately before** any
separately authorized promotion. If it changed, stop and revalidate the entire
selection against the new predecessor with a fresh manager pin. Never promote
a stale fork. This tooling change itself has nothing to publish.

Run `node_modules/.bin/vitest run --config android/vitest.config.mjs` and
`sh android/test/run.sh` for host verification. The batch tests use synthetic
pixels, disposable signing and local commits, not release credentials or a device.
