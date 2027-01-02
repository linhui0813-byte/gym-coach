# Gym Coach for Android

## Offline local test build

After the one-time setup below, run this from the root of a clean, writable checkout **without `node_modules`**. Network access can be disabled.

```sh
sh android/rebuild.sh
```

The last line gives the path to **Gym-Coach-TEST-ONLY-0.0.2.apk** in a new private directory under `TMPDIR`. Keep it local. Never distribute it or use it to upgrade a real installation. Each invocation creates a different disposable signer.

The command checks the installed tools and compares each applicable npm cache file with the SHA-512 digest in `package-lock.json`, including optional native packages for the running Node platform and CPU. It installs with `npm ci --offline` in private scratch, skips lifecycle scripts, audits and update checks, then checks every installed version. The checkout gets a temporary `node_modules` link. Existing directories and links are refused, including a concurrent run's link. Use a separate clean checkout if dependencies are already installed.

The rebuild runs the JVM and Android catalog tests, then verifies one APK and one signed v2 feed per test build with a temporary RSA key. It hands off only the verified build 10 APK (display name `0.0.1`) under the fixed filename above. The handoff refuses to replace an existing file. The command discards its temporary home, dependencies, keys and history, and leaves no new APK on failure. It needs no release variables, phone or publishing service.

### One-time setup

Select these installed tools before running the command. Respect the configured download proxy where required. Use a complete Git clone with `--no-lazy-fetch` support so the seed commit in `resources.json` is available. The rebuild never installs host tools or fetches missing packages.

| Input | Required setting |
| --- | --- |
| `PATH` | Node **22.20.0**, npm **10.9.3**, standard macOS shell utilities including `mktemp`, `shasum`, `zip` and `unzip` |
| `JAVA_HOME` | Absolute path to the JDK **21.0.13.1** home with `java`, `javac`, `jar` and `keytool`. The build prepends its `bin` directory to `PATH`. |
| `ANDROID_HOME` | Absolute SDK root with platform **35 revision 2** and Build Tools **35.0.0**, including their `source.properties`, JARs, `aapt2`, `d8`, `zipalign` and `apksigner` |
| `GC_NPM_CACHE` | Absolute path to the existing shared npm 10 cache containing `_cacache`, for example `export GC_NPM_CACHE="$HOME/.npm"` if that is your cache |
| `TMPDIR` | Absolute writable directory with space for an npm install, APKs and staging |

Keep the JDK, SDK, cache and scratch directories outside the checkout. Export the variables in the shell that runs the build. If a version or tool check fails, point the relevant variable at the complete pinned installation. If the cache is missing or damaged, check the cache path first.

**Only for authorized online cache preparation**, run the following from the repository root with the same Node architecture and lockfile. This uses the public registry URLs in the lockfile. The example is for the maintainer host. Elsewhere, use `npm ci` with your own approved network settings instead of the local proxy wrapper. It gives `npm ci` only temporary copies of the manifests so it cannot erase an existing install.

```sh
(
    set -eu
    : "${TMPDIR:?}" "${GC_NPM_CACHE:?}"
    prep=$(mktemp -d "$TMPDIR/gc-prep.XXXXXXXX")
    trap 'rm -rf "$prep"' EXIT
    cp package.json package-lock.json "$prep/"
    cd "$prep"
    ~/.local/bin/morph-download-via-proxy npm ci --cache "$GC_NPM_CACHE" \
        --registry=https://registry.npmjs.org/ --no-offline --include=dev --include=optional \
        --ignore-scripts --no-audit --no-fund --no-update-notifier
)
```

Repeat that step only when the lockfile, platform or cache requires it. Rerun the offline command to verify the actual bytes. An npm success message alone can miss a skipped optional dependency.

## Individual checks

The tooling tests use the pinned environment above. The standalone catalog and pair checks also need the repository dependencies installed and `$JAVA_HOME/bin` first on `PATH`.

```sh
node --test android/test/*.test.mjs
sh android/test/run.sh
node_modules/.bin/vitest run --config android/vitest.config.mjs
sh android/test/pair.sh
```

The JVM checks use temporary workout files. They cover Library navigation, region browsing, compact equipment labels, ordered selections across empty regions, Preview restoration, Preview-only saving, both saved orders, deletion, stale actions and failed writes. They also check copy and combine decisions, draft swaps across recreation, source preservation, and the drop calculation with clipped rows and a 1,000-movement workout. Actual touch dispatch, scrolling and accessibility need the phone checks below.

The catalog check compares the count and ordered IDs for All and every region with the approved seed, the Build 11 catalog digest and independent English sorting, then checks the same results after restoring a draft. Entries without a recognized primary group belong only to All. Equipment descriptions appear in rows and details and never narrow the list.

The pair test recreates a signed build 7 seed and a complete v2 build 8 using disposable keys. It stages builds 9 and 10, then initializes a separate history from build 10’s signed v2 feed and stages 11. It checks repeated and decreasing display names, direct and skipped upgrades, signed codes, signer continuity, damaged histories, lock contention and retry. It also tests artwork import from a bridge APK. Redirect tests use simulated HTTPS responses. The transfer tests need permission to listen on the loopback interface. Never distribute these builds or keys.

## One-time manual update from 0.0.7 or earlier

Save unfinished work first. From the current trusted Android release, download
`Gym-Coach-N.apk` for the higher build N. Open it and confirm **Update** in
Android. It must have the same package and signer as the installed app. If Android
cannot update in place, stop. **Do not uninstall or clear data.** Reopen My Workouts
and check the saved order. Build 8 is the first v2-only release. Once on 8 or
later, use **Check for Updates** even if you skip several builds. The old app’s
update check cannot perform the one-time transition.

## Independent catalog and offline artwork

For future approved standalone additions, [stage a cumulative catalog batch](catalog-batches.md)
from the latest signed public snapshot. A bundled export can lose Android-only changes.

The default release is **light**. It includes local exercise metadata and a signed
seed, not the PNGs. The Library appears without a network dependency. A worker reads
the previously verified private catalog and checks eligibility on cold launch and
return to the foreground (`onStart`). No timer, background service, wakeup, or
network listener runs while the app stays open. `ACCESS_NETWORK_STATE` checks for
an Android-validated Internet connection. An offline opening leaves the deadline
unchanged, even when already due. Successful checks including no-change set the
next deadline to completion + 24 hours. A failure including timeout or interrupted
transfer sets completion + 30 minutes. A provisional 30-minute deadline covers
process death during a request. The first eligible event at or after the deadline
wins; other events do not extend it. Deadlines use epoch milliseconds, not midnight.

Use `⋮ → Refresh Exercise Library` to check the signed online catalog now, even
inside either waiting period. It leaves a running check or transfer alone. The
result reports the revision received. A server cache may still return an older
copy, so “No changes” refers only to that check. Completed checks reset the same deadlines;
busy or offline taps do not. Changed images appear without restarting the app.

Initial setup offers a size, **Download**, **Import APK**, or **Later**. Once set
up, compatible catalog and image changes apply automatically in the foreground.
Tap the progress strip to cancel. Leaving the foreground stops transfers; the next
eligible opening retries failed automatic checks. `⋮ → Offline illustrations`
checks local integrity and offers missing files, not a forced remote catalog check.
`⋮ → Check for Updates` still checks the APK only, by explicit request.

### Upgrade from 0.0.5 or another embedded build

1. Save any important unfinished work in **the old app** first. Its session-only
   state cannot be recovered if Android discards it during replacement. New builds
   persist both draft slots separately. Do not uninstall, clear data or change keys.
2. After the in-place upgrade, if the previous APK is in Downloads,
   select **Import illustrations from APK**. No APK is run or installed by this
   control. Only the current signed manifest decides which paths, sizes and hashes
   may be imported. Partial matches reduce the remaining offer. An in-app updater
   cache is not a dependable source: it may already contain the replacement APK.
3. If no old file survives, use the one-time download. The installed APK cannot
   normally open its predecessor. Existing workouts remain readable with placeholders.
4. For an optional bridge rehearsal, follow [local release preparation](#local-release-preparation)
   with a disposable signer, matching signed v2 test seed and separate test history.
   Prefix the staging command with `GC_PACKAGING=bridge` for the first build only.

   ```sh
   GC_PACKAGING=bridge sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY" --init-from "$SEED"
   sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY"
   ```

   The bridge carries the approved PNGs and exports them locally on launch. Wait for
   offline readiness before installing a higher-code light APK. If skipped or
   interrupted, verified files still count and the normal setup remains available.
   The bridge needs room for both copies. It is not the default distribution.

### Catalog-only staging (no APK or Android SDK)

For routine additions use [cumulative batches](catalog-batches.md). The seed and
one-off examples below describe earlier migrations, not a way to replace a newer
live catalog. Phone and emulator checks in those examples are optional for
catalog-only releases. Keep automated, approval, signing and public byte checks.

Use the same external signer variables described below. No APK build number is needed.
Use a full Git checkout (Git with `--no-lazy-fetch`), JDK 21, Node 22 with the
pinned npm dependencies, and private scratch. Do not commit generated metadata,
keys, or evidence to the application branch. See the [ADR draft](decisions/0033-independent-catalog.draft.md).

1. Complete existing registry approval and exclusion checks. Do not manufacture an
   ID or approve content in a feed. Keep `content/exercise-blacklist.json` mandatory.
   Only approved visible entries are projected. For a deliberate image-only withdrawal,
   list approved IDs in optional `omitImages` in `android/resources.json`. This
   suppresses artwork, not the exercise. A retired exercise is absent from the
   projection. Its original ID stays in saved workouts and drafts, marked unavailable.
2. Keep `commit` pinned to the full, reachable Git commit containing the exact
   approved `content/illustration-assets/` files. Change it only as needed. Local
   generation checks the Git tree and registry hashes; it cannot prove remote
   availability. Increment `version` for **any** changed payload, including names,
   group, asset URL or order. Keep it fixed for identical inputs and code-only builds.
   Use the same Node/ICU environment for deterministic alphabetical display order.
3. Use `sh android/catalog-stage.sh "$PREVIOUS" "$NEW"` where `PREVIOUS` is the
   last published signed resources.txt and `NEW` is a fresh local filename. Only on
   bootstrap, use `sh android/catalog-stage.sh --first "$NEW"`. The tool validates
   the previous signer and revision, signs and self-verifies the new envelope. It
   does not publish. Regenerate into a second new path and compare before promotion.
4. After separate publication approval, verify every new URL and byte hash from
   public hosting first. Publish only the signed `resources.txt` at the root of
   `android-catalog` in `linhui0813-byte/gym-coach`, **not** on `main`
   or `factory_board`. Use a separate static branch, not a new Latest GitHub Release.
   Use the required Mac mini GitHub proxy helper on every GitHub operation. Verify
   `https://raw.githubusercontent.com/linhui0813-byte/gym-coach/android-catalog/resources.txt`
   against the staged bytes after propagation. Check an already installed app while
   eligible and again offline. Preserve referenced commits. Fix a bad revision by
   staging the corrected inputs at a **higher** version, never by rewinding the feed.
5. `stage.sh` keeps the APK's signed catalog seed (`resources.txt`) in the build
   directory for comparison. Keep the static feed at least as new as this seed.
   Keep this file private to staging. Never overwrite a newer independent catalog
   with it or attach it to an [APK release](#release-assets).

### One independent 45-degree leg press correction

The normal export and APK seed keep the reviewed single-leg source. The
[Android decision draft](decisions/0035-leg-press-display.draft.md) covers the
one opt-in display change. The manager must first verify the private review and
Hui's exact drawing preview against the standalone entry and replacement PNG.
Keep all three input files outside the checkout. Never derive the expected pin
from the candidate during staging.

* `ENTRY` is a JSON object with exactly `id`, `originalSourceName`, `displayName`,
  `equipment`, `group`, `subgroup`, `muscles` and `image`. The image has only
  `src` (the canonical illustration path) and `sha256` (the new PNG's SHA-256).
  The original tuple, name, Machine, legs / quadriceps and Quadriceps label must
  match the validated source card. Only the name and image change for display.
* `PNG` points to the exact approved bytes. `PIN_FILE` contains the independently
  verified lowercase SHA-256 of the whole entry, optionally followed by a newline.
  Hash compact UTF-8 JSON with keys sorted recursively, array order preserved
  and no trailing newline. The pin binds the input and conveys no signing authority.

For an offline dry run from the repository root, set those three file paths
and run the following. The dummy commit is only a URL placeholder. Both
returned strings are unsigned v1 bodies. This reads the public library and
explicit inputs without Git access, a signer, network access or file writes.

```sh
node --input-type=module - "$ENTRY" "$PNG" "$PIN_FILE" <<'JS'
import { readFile } from "node:fs/promises";
import { projectLegPress } from "./android/catalog.mjs";
const [entryFile, imageFile, pinFile] = process.argv.slice(2);
const { previousPayload, payload } = await projectLegPress(process.cwd(), {
  entry: JSON.parse(await readFile(entryFile, "utf8")),
  png: await readFile(imageFile),
  entrySha256: (await readFile(pinFile, "utf8")).trimEnd(),
  version: 2, commit: "a".repeat(40)
});
console.log([previousPayload, payload].map(body => {
  const [, , version, , count] = body.split("\n");
  return { version, count };
}));
JS
```

Only after separate hosting and staging authorization, use the retained full
asset commit and a higher catalog revision. Leave `android/resources.json`
unchanged. Supply the exact previous signed snapshot and a fresh output path.

```sh
sh android/catalog-stage.sh "$PREVIOUS" "$NEW" --leg-press \
  "$ENTRY" "$PNG" "$PIN_FILE" "$VERSION" "$ASSET_COMMIT"
```

This route rejects bootstrap. It checks the original Git pins and the replacement
blob at its canonical path, then verifies the previous signature and matches the
entire previous body to the normal export before signing. Other URLs stay fixed.
No automatic upload follows. The feed has no instructions field. Both image
sizes resolve the same ID and cached hash. Before any publication, verify the
hosted bytes separately and check an authorized compatible installation offline
after updating a populated cache. Confirm one A–Z entry in All and Legs, both
feet on the platform and both quadriceps highlighted at both sizes, saved order
and both drafts. First setup must still wait for opt-in.

### Stage both Back additions together (98 → 100)

Use this mode instead of chaining the two single-card commands. Confirm the
live signed predecessor is still the pinned revision 2; stop if it has changed.
Keep the [Hammer Strength Row](hammer-row.md) and [Scissor-Style Lat Pulldown](#one-independent-scissor-style-lat-pulldown-addition)
inputs external and independently verified as described for each card.

For an unsigned comparison, pass the signed file as a Buffer, and supply
`hammer` and `pulldown` each as `{ entry, png, entrySha256, commit }` (parsed
JSON, PNG Buffer, independent whole-entry digest, full lowercase Git commit).

```js
import { projectCombinedBack } from "./android/combined-back.mjs";
const { previousPayload, payload } = await projectCombinedBack(process.cwd(), {
  previousSigned, version: 3, hammer, pulldown
});
```

Expect identical bodies on repeat, all 98 old rows unchanged except rank
(including the bilateral leg press), and both new Back cards in A–Z order.
This comparison checks the body pin, not signatures or retained Git blobs.
Only with separate staging authorization, use a fresh output path and a
revision above 2. Staging verifies both blobs and authenticates the predecessor
with `FeedTool` before creating one signed file. It does not publish or build an APK.

```sh
sh android/catalog-stage.sh "$PREVIOUS" "$NEW" --combined-back "$VERSION" \
  "$ROW_ENTRY" "$ROW_PNG" "$ROW_PIN_FILE" "$ROW_COMMIT" \
  "$PULL_ENTRY" "$PULL_PNG" "$PULL_PIN_FILE" "$PULL_COMMIT"
```

### One independent Scissor-Style Lat Pulldown addition

Use the [Android-only addition](decisions/0036-scissor-pulldown.draft.md), not a
normal export. `PREVIOUS` must be the previously published **signed** v1 file,
revision 2 (98 rows). The tool pins SHA-256 of every byte after its first LF,
including the final LF. It checks the current validated library and mandatory
exclusions, allowing only the known bilateral leg press correction. A different
baseline requires a fresh review, not a new pin supplied on the command line.

Keep these inputs outside the checkout. The manager must independently verify
the reserved standalone ID and approved drawing before supplying the pin.

* `ENTRY`: one registry entry, not a registry or approval record. Exactly `id`
  (the reserved `spike-` UUID), `name` (`Scissor-Style Lat Pulldown`), `equipment`
  (`Machine`), `classification` (`sourceName` equal to `name`, `group` `back`,
  `subgroup` `lats`), `muscles` (`["Latissimus dorsi"]`) and `image` (`sha256`
  of `PNG`, `src` `/media/illustrations/<id>/v1-<first 12 hash digits>.png`).
* `PNG`: exact approved text-free image bytes. `PIN_FILE`: independently supplied
  lowercase SHA-256 of the **entire entry**, using compact recursively key-sorted
  UTF-8 JSON, arrays in order, no trailing LF. The pin file may end in one newline.
  Do not calculate the expected pin from the candidate at staging time.

Offline dry run from the repository root (unsigned bodies in memory; no Git,
signer, network or writes). The dummy commit only fills the new URL. This checks
the body pin, not the signature. Expect 98 → 99 rows, revision 2 → 3.

```sh
node --input-type=module - "$PREVIOUS" "$ENTRY" "$PNG" "$PIN_FILE" <<'JS'
import { readFile } from "node:fs/promises";
import { projectScissorPulldown } from "./android/scissor-pulldown.mjs";
const [previous, entry, png, pin] = process.argv.slice(2);
const { previousPayload, payload } = await projectScissorPulldown(process.cwd(), {
  previousSigned: await readFile(previous), entry: JSON.parse(await readFile(entry, "utf8")),
  png: await readFile(png), entrySha256: (await readFile(pin, "utf8")).replace(/\r?\n$/, ""),
  version: 3, commit: "a".repeat(40)
});
for (const body of [previousPayload, payload]) {
  const [, , version, , count] = body.split("\n");
  console.log({ version, count });
}
JS
```

Only after separate hosting and staging authorization, supply the full retained
asset commit, an increasing revision and a fresh output path. No bootstrap:

```sh
sh android/catalog-stage.sh "$PREVIOUS" "$NEW" --scissor-pulldown \
  "$ENTRY" "$PNG" "$PIN_FILE" "$VERSION" "$ASSET_COMMIT"
```

Staging checks the actual Git blob at the canonical path, then `FeedTool` verifies
the previous signature, exact body and revision progression. It does not publish,
change the APK seed or grant release authority. Before publication, separately
check hosted bytes and an authorized device: one new card in All and Back A–Z,
correct art at both sizes, unilateral machine and wide-grip cable cards intact,
bilateral leg press intact, setup opt-in, failed update and retry, offline restart,
saved order and both drafts. Synthetic JVM checks are not a device visual review.

### Wire and storage contract

`resources.txt` is UTF-8, LF-terminated, capped at 1 MiB. Line 1 is canonical
Base64 SHA256withRSA over **all remaining bytes**. The client verifies with the
installed signer's public key before decoding the payload. The header is
`gym-coach-illustrations-v1`, package, positive catalog revision, SHA-256 over
sorted IDs (each with LF), and row count, one field per line. Rows are ID-sorted,
tab-separated: ID, asset path, SHA-256, byte count, pinned HTTPS URL, 1-based
display position, primary group, Base64 UTF-8 name, equipment and individual muscle
labels. The four image fields `-`, `-`, `0`, `-` mean explicit absence. Limits:
1,000 exercises, 16 MiB per image. No redirects, alternate origins, cookies,
older revisions or different payloads at the same revision. APK signing, feed
verification, package checks and Android installer confirmation remain separate.

Only `noBackupFilesDir/illustrations-v1` holds the signed `active` snapshot,
verified `<sha256>.png` files, optional first-setup `offer`, deadline and scratch.
Allow space for new distinct bytes plus safety margin. Sync verified files before
same-directory atomic moves. Remove only unreferenced hash filenames after the
snapshot switch. On failure retain the old snapshot and reusable verified files;
retry discards an abandoned partial. Never edit `workouts.bin` or `drafts.bin` to
repair media. Do not delete the active snapshot to force an update.

### Additional checks

Use the disposable bridge fixture for build and review. The optional
`LEGACY_APK` input to the pair test is only for a separately authorized artwork
import check with a retained archive. It has no effect on the update format.
Run `npm run test:integration` for all catalog and repository integrity checks.
For a disposable API 35 emulator at 720×1600, 320 dpi, default text, set airplane
mode, open All at the top with artwork ready and no selection. Run
`sh android/test/offline-upgrade.sh emulator-N USER_ID NEXT_TEST_APK` with the next
same-test-signer build. This force-stops only the specified emulator's test app.
Never use these disposable-key APKs on a real user's phone. For rollout gates and
known gaps see [local verification](catalog-verification.md).

## Local release preparation

Use a dedicated, backed-up, long-lived RSA signer. Keep the PKCS12 file and password file outside the repository. Export these variables in the signing environment.

* `GC_KEYSTORE` points to the absolute PKCS12 path. Use alias `gymcoach` and the same password for the store and key.
* `GC_STORE_PASS_FILE` points to an absolute, protected file containing one password line.
* `GC_SIGNER_SHA256` is the trusted certificate’s lowercase SHA-256 digest, 64 hex digits without separators.

Set `NAME_FILE` to a UTF-8 file containing the exact display name and `NOTES` to a UTF-8 changes file. Both must be nonblank and contain no NUL. Spaces, punctuation, Unicode and line breaks are preserved, including any final newline. Omit the final newline if you don’t want it displayed. The entire signed v2 feed must fit the existing 16 KiB limit. Keep labels out of command text and filenames.

Use one protected, backed-up `HISTORY` outside the checkout. **Continue the current
verified history in place**. The ordinary command stages the next build.

```sh
sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY"
```

The next code is the signed head’s code plus one. The name can repeat or go
backwards. A caller’s `GC_VERSION_CODE` cannot select the next release. Staging
does not publish or install anything.

### Initialize only a genuinely new history

First confirm which Android release is current with the release operator. Use
a trusted local copy of that release’s signed `update-v2.txt` as `SEED`. Stop if
freshness is uncertain. An offline signature cannot identify the latest release.
The seed must be build 8 or higher. Use a new path with an existing parent.

```sh
sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY" --init-from "$SEED"
```

This verifies the v2 feed, stores it as both immutable seed and initial head,
then stages the next build. A build 10 seed leads to 11 without requiring earlier
directories. The seed feed alone carries no catalog revision. Check the current
signed independent catalog before staging. Never initialize over an existing
history or use an old feed to recover missing data.

### History and recovery

The existing `seed.txt` is the original signed build 7 v1 feed. Only the host
verifier reads it, and only with a complete verified v2 history beginning at 8.
Leave it unchanged. A v1 feed cannot initialize a history or serve as the head.
At build 8, `head.txt` equals `8/update-v2.txt` byte for byte.

Under the exclusive `.staging` lock, the tool checks the seed and signed v2 head,
then every consecutive directory after the seed through the head. Each must
contain exactly `Gym-Coach-N.apk`, `update-v2.txt` and `resources.txt`. It verifies
the feed signature, code, APK size and SHA-256, signer, package, flags, exact
manifest and embedded display names, and the embedded signed catalog against the
private copy. Catalog revisions must increase or repeat identical signed bytes.
The head must match the last directory's feed exactly, or the initial v2 seed
before the first successful advance.

The tool verifies the new build in private, atomically renames the complete
directory to `HISTORY/N`, then atomically replaces the head. A failed head rename
rolls the directory back if possible. After an ordinary failure with a consistent
history, retry the ordinary command, even after initialization. Back up the whole
history after each success.

A competing stage fails while the lock exists. Never steal the lock or fill gaps
by hand. After an interruption, confirm no stage is running and preserve the
state for investigation. A leftover lock, extra directory or mismatched head
blocks further staging. Recover a complete verified history and account for every
already staged or distributed code. Offline verification cannot detect replacement
of the whole history with an older, internally consistent backup.

### Release assets

For a separately authorized GitHub Release, use tag `android-v0.0.N` with the
decimal build code N. Attach only **`Gym-Coach-N.apk` and `update-v2.txt`** from
the same verified `HISTORY/N` before marking the release Latest. Leave prerelease
status off. Keep `resources.txt` private and leave published releases unchanged.

The client reads
`https://github.com/linhui0813-byte/gym-coach/releases/latest/download/update-v2.txt`
and downloads
`https://github.com/linhui0813-byte/gym-coach/releases/download/android-v0.0.N/Gym-Coach-N.apk`.
The signed `gym-coach-update-v2` payload binds the package, code, APK byte count,
SHA-256, canonical Base64 of the exact UTF-8 name, and notes. The client verifies
the signature before displaying an offer. Only a higher code can be installed,
and Android confirmation is required. See the [Android decision draft](decisions/0034-v2-only-updates.draft.md).

## Phone verification

Use a narrow phone (320–360 dp) offline with a disposable workout. Start with no draft set aside. Repeat with enlarged text and TalkBack.

1. Launch into Exercises Library on All. Check the swipeable muscle groups and edge fade, without a search bar, equipment filter or clear action. At normal text size, look for about four to six compact rows. Check long names and equipment labels for wrapping. With no selection, the list should extend to the bottom. Open ⋮ and dismiss it without checking. Reopen it and choose Check for Updates to verify the user-initiated offline response.
2. Scroll partway down. Tap a thumbnail and then the name on separate visits. Check the large illustration, original equipment description and highlighted muscles. Back should return to the same row and offset without selecting anything. Check that TalkBack distinguishes details from the named checkbox. Tap + and verify a blue check and checked state. Scroll away and back and check for recycled marks or thumbnails.
3. Scroll the region strip both ways. Check the edge cues, full labels and counts through Glutes, one blue selection and A–Z order. Compare each region and All with the catalog check. In Back, find both cable and dumbbell exercises. Select one of each and another exercise in Chest. Return to Back and rotate. Check the full list, counts, checkmarks and selection total. TalkBack should announce the region and count without offering an equipment filter.
4. With the bar showing, scroll the final row fully into view. Check that only the total and Preview workout → appear. Open Preview and check hidden choices in selection order. Enlarge an image and dismiss it with Back. Confirm Save workout appears only in Preview.
5. With enough rows to scroll, drag a grip to each end and hold it near the edge. Reverse while scrolling, drop, then try cancelling another drag. Check for one floating card, smooth movement past recycled rows and no jump to the top. Swipe away from the grip to scroll normally. With TalkBack, check the named move and deselect controls, disabled first and last moves, and the new position after each move.
6. Deselect a hidden choice. Try Close and Android Back on separate visits. Check the previous region, scroll position, checkmarks, edited order on reopening Preview and unchanged My Workouts. Rotate while browsing, in Preview and while entering a name. Cancel naming and reopen Preview.
7. Save from Preview, relaunch and check the displayed order in My Workouts.

### Preview Workout Undo

1. Select three exercises across two regions in a different order from the Library. Check that launch and additions are quiet. Uncheck the middle choice. Expect **Exercise removed** with **Undo** above the selection footer. Undo should restore its checkmark and count without leaving the filtered Library. Open Preview and check the exact original order.
2. Deselect the middle exercise in Preview and undo it. Check numbering, move controls and Save workout. Remove the last remaining exercise while its region is hidden. The filtered Library should return with **Exercise removed** and **Undo** still visible, even with the selection footer hidden. Neither Save nor Preview should be offered at zero. Undo should reopen Preview with that one exercise. Repeat by unchecking the last choice in the Library. Undo should stay in the Library.
3. Use the grip, Move up and Move down in turn. Expect **Order changed** with **Undo** after each completed move. Undo should restore the exact previous order once. Cancel a drag and drop on the original row separately. Neither should start a new message or restart the timer.
4. Make two edits a second apart. Only the second should undo, with about two seconds to act from that edit. Try adding a choice, changing regions, switching tabs or drafts, naming, rotating and backgrounding separately. Check the old action disappears. Relaunch after Undo and check the restored order and draft names without a returning action.
5. Repeat at 320–360 dp with enlarged text and TalkBack. Check wrapping, the named Undo button, the move position and action announcement, the longer accessibility timeout and the final scrollable row. With a second draft, check that Return to draft remains reachable below Undo.
6. Edit a copy and check that the saved source stays unchanged. Only explicit Save should create a new workout. Expect no draft **Changes saved** message, Clear button or **Preview cleared** message.
7. Start with A/B/C/D. Grab B off-center on the six dots. The full card should lift with a soft shadow and follow the grab point. Pass C and D, then reverse above D. Check that neighbors slide into place with one gap and no insertion line. Release for A/C/B/D and watch B settle without a shadow. Undo once for A/B/C/D. Repeat with a cancellation, a return to B and a release over Add exercises. Expect no change or new Undo. Repeat with animations disabled.

### My Workouts

Use disposable workouts offline. Start with an empty list, then save three workouts. Give two the same name with different first exercises. Make the middle workout long enough to scroll several screens.

1. At a narrow width (about 320–360 dp), try large text and a long name. Check counts and expand arrows, then enter Edit to check the grips, move controls, Rename and Delete for wrapping, clipping and overlap. Exit Edit to see Open in preview. Expand one workout and then another. Only the second stays open. Enlarge a movement’s illustration and check the equipment and muscle details.
2. Repeat the Preview lift, reversal, settle and Undo checks for both workouts and exercises in Edit. Drag a header in both directions across the long expanded workout, then drag the expanded header itself. Check that the workout stays together and open. Drag its first movement to the last and back, holding near the edge to scroll. Check the gap, numbering, sibling order and other workouts. Relaunch and check both saved orders.
3. Swipe outside a grip to scroll. At both levels try a short tap, a drop on the wrong type of row, a release outside the list and an interrupted drag. Rotate or background the app while scrolling at the edge. Check for unchanged order and no lingering shadow, gap or scrolling. Start a fresh drag.
4. With TalkBack, check that names and positions distinguish the two workouts. Use Move up and Move down at both levels. Check the disabled end controls, spoken results and new positions. Rotate with one workout open, then use Android Back to collapse it.
5. Tap Delete on the second namesake. Check its name and position. Try Cancel, Android Back and rotation separately. Confirm only on a fresh prompt, check the surviving namesake and relaunch. Delete through the last workout, relaunch, check the initial empty message, then save again.

### Automatic save feedback

1. Repeat the header and exercise moves above with both grips and buttons. After a successful move, check for one **✓ Changes saved** row with **Undo** below the list and above Return to draft when present. Check that the list scrolls and both top tabs still work. Expect silence on first run, during a drag and after a cancelled or same-position drop. The automatic save message belongs only to My Workouts.
2. Make two moves about a second apart. The row should stay visible for about two seconds after the second move. Undo should reverse only that move. Check the expanded namesake, rotate and relaunch. The order should persist and the action should be gone.
3. At 320–360 dp with enlarged text, check wrapping and tap targets. With TalkBack, listen for the new position, save result and action together. Check the extended time to act on Android 10 or later. On Android 8–9, touch exploration allows ten seconds.
4. The JVM cases in `SavedWorkoutsTest` block the temporary staging path to test **Couldn't save changes** and **Retry** for both moves and Undo. They also exercise repeated taps, expired actions, changed files and unreadable storage without touching phone data.

### Open in preview

Use a disposable saved workout with four distinct exercises in order A, C, B, D. Repeat with a long name, large text and TalkBack at 320–360 dp. Both drafts are stored privately across restarts. Only Save workout in Preview creates a saved record.

1. With no selection, tap Open in preview after reordering the saved exercises. Check that Preview opens directly in saved order. Check the prefilled name, cancel naming, edit the copy and press Android Back. Verify the saved workout is unchanged. Clear the selection.
2. Select B then A in the Library. Switch to a region that hides both and go straight to My Workouts without visiting Preview. Verify that Open in preview is pinned only for the expanded workout, and hidden in Edit. Check the incoming name, counts of two and four, and all three explanations. Scroll through the dialog and check wrapping, spoken order and tap targets.
3. Try Cancel, outside tap, Android Back and rotation on separate prompts. Check the expanded row, selection order, region and saved list after each. No choice should be applied. In Preview, enter a draft name and cancel naming.
4. Choose Open a copy. Reorder and deselect exercises, edit the copy’s name and cancel naming. Try Close and Back on separate visits. Rotate, then tap Return to draft. Verify B, A and the draft name. Tap again to recover the edited copy in order. Check that neither action added or edited a saved workout.
5. With both drafts present, try another open. Check that Open a copy is disabled and explains how to make room. Try Cancel, then Combine. Check that the other draft still returns intact. Switch back and save the copy explicitly. Check for one new workout and a visible Return to draft in My Workouts. Repeat by deselecting the last exercise instead of saving and check for Return to draft in the Library.
6. With B, A active, combine the saved workout. Check B, A, C, D and the current draft name. Combine again and check the unchanged order and count. Check that Back returns to the same region and the saved source still contains A, C, B, D.

## Update verification

When phone testing is separately authorized, use disposable workouts and the same trusted signer throughout. Manually update in place from 0.0.7 or earlier to 8, then try 8 → 9. In a separate run, skip from 8 to 10. Verify the exact installed and offered names and codes. A repeated name at a higher code must offer an update. Equal or lower codes must show both versions without an install action.

Check offline access to both tabs, changes and size, denied permission, interrupted transfers, cancellation, leaving the app and installer refusal. Checking alone must never download an APK. Select Update Now and confirm in Android to install. Reopen without uninstalling and verify the original workout and its saved order after each hop. Keep the package ID `io.github.linhui0813byte.gymcoach` and existing workout storage throughout.

## Staged delivery automation

The [protected Ship delivery candidate](delivery/README.md) is not activated.
It changes neither the updater contract nor the independent catalog procedure.
