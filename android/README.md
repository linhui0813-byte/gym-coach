# Gym Coach for Android

## Offline local test build

After the one-time setup below, run this from the root of a clean, writable checkout **without `node_modules`**. Network access can be disabled.

```sh
sh android/rebuild.sh
```

The last line gives the path to **Gym-Coach-TEST-ONLY-0.0.2.apk** in a new private directory under `TMPDIR`. Keep it local. Never distribute it or use it to upgrade a real installation. Each invocation creates a different disposable signer.

The command checks the installed tools and compares each applicable npm cache file with the SHA-512 digest in `package-lock.json`, including optional native packages for the running Node platform and CPU. It installs with `npm ci --offline` in private scratch, skips lifecycle scripts, audits and update checks, then checks every installed version. The checkout gets a temporary `node_modules` link. Existing directories and links are refused, including a concurrent run's link. Use a separate clean checkout if dependencies are already installed.

It runs the JVM and Android catalog tests, then builds and verifies both variants of builds 8–11 with the same temporary RSA key. Each APK must have the expected package ID, version, approved assets, alignment and signature, with neither `debuggable` nor `testOnly` set. The pair test checks both signed update feeds, rejects repeated and lower codes, a different signer and a damaged APK, then returns the verified normal APK for build 10 (version name `0.0.1`) under the fixed filename above. The command discards its temporary home, dependencies, keys and feed, and leaves no APK on failure. It needs no release variables, phone or publishing service.

### One-time setup

Select these installed tools before running the command. Use the configured local download proxy for any separately authorized setup downloads. The rebuild never installs host tools or fetches missing packages.

| Input | Required setting |
| --- | --- |
| `PATH` | Node **22.20.0**, npm **10.9.3**, standard macOS shell utilities including `mktemp`, `shasum`, `zip` and `unzip` |
| `JAVA_HOME` | Absolute path to the JDK **21.0.13.1** home with `java`, `javac`, `jar` and `keytool`. The build prepends its `bin` directory to `PATH`. |
| `ANDROID_HOME` | Absolute SDK root with platform **35 revision 2** and Build Tools **35.0.0**, including their `source.properties`, JARs, `aapt2`, `d8`, `zipalign` and `apksigner` |
| `GC_NPM_CACHE` | Absolute path to the existing shared npm 10 cache containing `_cacache`, for example `export GC_NPM_CACHE="$HOME/.npm"` if that is your cache |
| `TMPDIR` | Absolute writable directory with space for an npm install, APKs and staging |

Keep the JDK, SDK, cache and scratch directories outside the checkout. Export the variables in the shell that runs the build. If a version or tool check fails, point the relevant variable at the complete pinned installation. If the cache is missing or damaged, check the cache path first.

**Only for authorized online cache preparation**, run the following from the repository root with the same Node architecture and lockfile. This uses the public registry URLs in the lockfile and the configured proxy. It gives `npm ci` only temporary copies of the manifests so it cannot erase an existing install.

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

The catalog check compares the count and ordered IDs for All and every region with the bundled export and web library, then checks the same results after restoring a draft. Entries without a recognized primary group belong only to All. Equipment descriptions appear in rows and details and never narrow the list.

The pair test creates disposable RSA keys and stages builds 8–10 from a signed build 7 fixture. A separate history starts from build 10’s signed v1 feed and stages build 11. The test checks both update contracts, including the exact manifest name required by 0.0.5, repeated and decreasing names, stale seeds, damaged history, competing stages, retries and failed verification. It removes its scratch directory. Never distribute those builds or keys. Redirect tests use simulated HTTPS responses.

## Independent catalog and offline artwork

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
2. Prefer a direct matching-signer upgrade. If the previous APK is in Downloads,
   select **Import illustrations from APK**. No APK is run or installed by this
   control. Only the current signed manifest decides which paths, sizes and hashes
   may be imported. Partial matches reduce the remaining offer. An in-app updater
   cache is not a dependable source: it may already contain the replacement APK.
3. If no old file survives, use the one-time download. The installed APK cannot
   normally open its predecessor. Existing workouts remain readable with placeholders.
4. For an optional bridge rehearsal, follow [local release preparation](#local-release-preparation)
   with a disposable signer, matching signed test seed and separate test history.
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
   `android-catalog` in `linhui0813-byte/gym-coach`, **not** on `main`, `android/spike`
   or `factory_board`. Use a separate static branch, not a new Latest GitHub Release.
   Use the required Mac mini GitHub proxy helper on every GitHub operation. Verify
   `https://raw.githubusercontent.com/linhui0813-byte/gym-coach/android-catalog/resources.txt`
   against the staged bytes after propagation. Check an already installed app while
   eligible and again offline. Preserve referenced commits. Fix a bad revision by
   staging the corrected inputs at a **higher** version, never by rewinding the feed.
5. `stage.sh` keeps the APK's signed catalog seed (`resources.txt`) in the build
   directory for comparison. Keep the static feed at least as new as this seed.
   Never overwrite a newer independent catalog with it. Attach both APKs,
   `update.txt` and `update-v2.txt` to each [APK release](#release-assets).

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

Use `LEGACY_APK=/absolute/path/to/Gym-Coach-0.0.5.apk sh android/test/pair.sh` to
include the actual 0.0.5 archive. Without that variable the bridge is the archive
fixture. Run both `tests/integration/android-*.test.js` with the integration config.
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

Set `NAME_FILE` to a UTF-8 file containing the exact display name and `NOTES` to a UTF-8 changes file. Both must be nonblank and contain no NUL. Spaces, punctuation, Unicode and line breaks are preserved, including any final newline. Omit the final newline if you don’t want it displayed. Both signed feeds must fit the existing 16 KiB limit. Keep labels out of command text and filenames.

Use one protected, backed-up local directory `HISTORY` outside the checkout. For the **first build only**, confirm the latest published Android release and set `SEED` to a trusted local copy of its signed v1 `update.txt`. The known minimum is `android-v0.0.7`. If a later release exists, use its feed. The offline signature check authenticates the file but cannot tell whether a newer release exists. The history path must be new and its parent must exist.

```sh
sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY" --init-from "$SEED"
```

The command verifies the seed against the pinned signer, rejects codes below 7 and stages the next build. A build 7 seed produces build 8. A later seed needs no earlier release directories. For **every subsequent build**, reuse the same history.

```sh
sh android/stage.sh "$NAME_FILE" "$NOTES" "$HISTORY"
```

Staging selects the next integer automatically, even if the name repeats or goes backwards. The internal builder receives that number from staging. Neither command publishes or installs anything.

### History and recovery

Staging keeps the original signed v1 feed in `seed.txt`. The signed `head.txt` starts as an identical copy and advances after each successful build. Under the exclusive `.staging` lock, staging rechecks both signatures and requires exactly one directory for every build after the seed through the head. The head must match the latest directory’s `update.txt` byte for byte, or the seed if no build has completed. Gaps and extra entries block staging.

Staging verifies both signed feeds, APK bytes, signer, package, flags, build numbers, names and signed catalog for each build. It verifies the four new release assets and `resources.txt` in private, renames the complete directory to `HISTORY/N` on the same filesystem, then atomically replaces the head with that build’s signed v1 feed. Keep every build intact. Back up the whole history after each success.

If a build fails before the rename, fix the cause and retry the ordinary command, including when the initial seed has already been written. A concurrent attempt fails while the lock exists. If interrupted, first confirm no stage is running. Preserve the directory for investigation. A leftover lock or a mismatch between head and directories blocks further staging. Recover the last complete verified history, accounting for any already staged or distributed build before resuming. Never reinitialize to work around a missing or damaged history. Offline checks cannot detect replacing the entire history with an older consistent backup.

### Release assets

For a separately authorized GitHub Release in `linhui0813-byte/gym-coach`, use tag `android-v0.0.N` and the four files from **one** verified `HISTORY/N` directory. Replace N with the decimal build number. Attach all four before marking the release Latest. Keep it out of prerelease status.

| Client | Latest signed feed | APK under the tag | Android versionName |
| --- | --- | --- | --- |
| Current | `update-v2.txt` | `Gym-Coach-N.apk` | Exact chosen name |
| 0.0.5 | `update.txt` | `Gym-Coach-0.0.N.apk` | `0.0.N` |

Build 5 checks the literal manifest name, so every Latest release needs the compatibility pair even when users skip builds. Its signed notes identify the build and chosen name. Both APKs carry the current updater and the same signed display-name asset. Once either is installed, future checks use only v2. The v2 payload adds the canonical Base64 of the exact UTF-8 name between the SHA-256 digest and notes, under the `gym-coach-update-v2` header. Both feeds bind the app ID, code, length and digest of their own APK. The updater verifies the signature before displaying the available build, compares only codes and stops on verification failure.

## Phone verification

Use a narrow phone (320–360 dp) offline with a disposable workout. Start with no draft set aside. Repeat with enlarged text and TalkBack.

1. Launch into Exercises Library on All. Check that Body region uses the full header width above the chips, with no gap, search bar, equipment button or clear action. At normal text size, look for about four to six compact rows. Check long names and equipment labels for wrapping. With no selection, the list should extend to the bottom. Open ⋮ and dismiss it without checking. Reopen it and choose Check for Updates to verify the user-initiated offline response.
2. Scroll partway down. Tap a thumbnail and then the name on separate visits. Check the large illustration, original equipment description and highlighted muscles. Back should return to the same row and offset without selecting anything. Check that TalkBack distinguishes details from the named checkbox. Tap + and verify a green check and checked state. Scroll away and back and check for recycled marks or thumbnails.
3. Scroll the region strip both ways. Check the edge cues, full labels and counts through Glutes, one dark green selection and A–Z order. Compare each region and All with the catalog check. In Back, find both cable and dumbbell exercises. Select one of each and another exercise in Chest. Return to Back and rotate. Check the full list, counts, checkmarks and selection total. TalkBack should announce the region and count without offering an equipment filter.
4. With the bar showing, scroll the final row fully into view. Check that only the total and Preview workout → appear. Open Preview and check hidden choices in selection order. Enlarge an image and dismiss it with Back. Confirm Save workout appears only in Preview.
5. With enough rows to scroll, drag a grip to each end and hold it near the edge. Drop, then try canceling another drag. Check that a swipe away from the grip scrolls normally. With TalkBack, check the named move and deselect controls, disabled first and last moves, and the new position after each move.
6. Deselect a hidden choice. Try Close and Android Back on separate visits. Check the previous region, scroll position, checkmarks, edited order on reopening Preview and unchanged My Workouts. Rotate while browsing, in Preview and while entering a name. Cancel naming and reopen Preview.
7. Save from Preview, relaunch and check the displayed order in My Workouts.

### Preview Workout Undo

1. Select three exercises across two regions in a different order from the Library. Check that launch and additions are quiet. Uncheck the middle choice. Expect **Exercise removed** with **Undo** above the selection footer. Undo should restore its checkmark and count without leaving the filtered Library. Open Preview and check the exact original order.
2. Deselect the middle exercise in Preview and undo it. Check numbering, move controls and Save workout. Remove the last remaining exercise while its region is hidden. The filtered Library should return with **Exercise removed** and **Undo** still visible, even with the selection footer hidden. Neither Save nor Preview should be offered at zero. Undo should reopen Preview with that one exercise. Repeat by unchecking the last choice in the Library. Undo should stay in the Library.
3. Use the grip, Move up and Move down in turn. Expect **Order changed** with **Undo** after each completed move. Undo should restore the exact previous order once. Cancel a drag and drop on the original row separately. Neither should start a new message or restart the timer.
4. Make two edits a second apart. Only the second should undo, with about two seconds to act from that edit. Try adding a choice, changing regions, switching tabs or drafts, naming, rotating and backgrounding separately. Check the old action disappears. Relaunch after Undo and check the restored order and draft names without a returning action.
5. Repeat at 320–360 dp with enlarged text and TalkBack. Check wrapping, the named Undo button, the move position and action announcement, the longer accessibility timeout and the final scrollable row. With a second draft, check that Return to draft remains reachable below Undo.
6. Edit a copy and check that the saved source stays unchanged. Only explicit Save should create a new workout. Expect no draft **Changes saved** message, Clear button or **Preview cleared** message.

### My Workouts

Use disposable workouts offline. Start with an empty list, then save three workouts. Give two the same name with different first exercises. Make the middle workout long enough to scroll several screens.

1. At a narrow width (about 320–360 dp), try large text and a long name. Check the grip, count, expand arrow, move controls, Back to preview and red Delete for wrapping, clipping and overlap. Expand one workout and then another. Only the second stays open. Enlarge a movement’s illustration and check the equipment and muscle details.
2. Drag a header onto another header in both directions, including across the long expanded workout. The destination header should be outlined. Check that the expanded workout stays together and open. Drag its first movement to the last and back, holding near the edge to scroll. Check the insertion line, numbering, sibling order and other workouts. Relaunch and check both saved orders.
3. Swipe outside a grip to scroll. At both levels try a short tap, a drop on the wrong type of row, a release outside the list and an interrupted drag. Rotate or background the app while scrolling at the edge. Check for unchanged order and no lingering marker or scrolling. Start a fresh drag.
4. With TalkBack, check that names and positions distinguish the two workouts. Use Move up and Move down at both levels. Check the disabled end controls, spoken results and new positions. Rotate with one workout open, then use Android Back to collapse it.
5. Tap Delete on the second namesake. Check its name and position. Try Cancel, Android Back and rotation separately. Confirm only on a fresh prompt, check the surviving namesake and relaunch. Delete through the last workout, relaunch, check the initial empty message, then save again.

### Automatic save feedback

1. Repeat the header and exercise moves above with both grips and buttons. After a successful move, check for one **✓ Changes saved** row with **Undo** below the list and above Return to draft when present. Check that the list scrolls and both top tabs still work. Expect silence on first run, during a drag and after a cancelled or same-position drop. The automatic save message belongs only to My Workouts.
2. Make two moves about a second apart. The row should stay visible for about two seconds after the second move. Undo should reverse only that move. Check the expanded namesake, rotate and relaunch. The order should persist and the action should be gone.
3. At 320–360 dp with enlarged text, check wrapping and tap targets. With TalkBack, listen for the new position, save result and action together. Check the extended time to act on Android 10 or later. On Android 8–9, touch exploration allows ten seconds.
4. The JVM cases in `SavedWorkoutsTest` block the temporary staging path to test **Couldn't save changes** and **Retry** for both moves and Undo. They also exercise repeated taps, expired actions, changed files and unreadable storage without touching phone data.

### Back to preview

Use a disposable saved workout with four distinct exercises in order A, C, B, D. Repeat with a long name, large text and TalkBack at 320–360 dp. Both drafts are stored privately across restarts. Only Save workout in Preview creates a saved record.

1. With no selection, tap Back to preview after reordering the saved exercises. Check that Preview opens directly in saved order. Check the prefilled name, cancel naming, edit the copy and press Android Back. Verify the saved workout is unchanged. Clear the selection.
2. Select B then A in the Library. Switch to a region that hides both and go straight to My Workouts without visiting Preview. Try Back to preview on collapsed and expanded headers. Check the incoming name, counts of two and four, and all three explanations. Scroll through the dialog and check wrapping, spoken order and tap targets.
3. Try Cancel, outside tap, Android Back and rotation on separate prompts. Check the expanded row, selection order, region and saved list after each. No choice should be applied. In Preview, enter a draft name and cancel naming.
4. Choose Open a copy. Reorder and deselect exercises, edit the copy’s name and cancel naming. Try Close and Back on separate visits. Rotate, then tap Return to draft. Verify B, A and the draft name. Tap again to recover the edited copy in order. Check that neither action added or edited a saved workout.
5. With both drafts present, try another open. Check that Open a copy is disabled and explains how to make room. Try Cancel, then Combine. Check that the other draft still returns intact. Switch back and save the copy explicitly. Check for one new workout and a visible Return to draft in My Workouts. Repeat by deselecting the last exercise instead of saving and check for Return to draft in the Library.
6. With B, A active, combine the saved workout. Check B, A, C, D and the current draft name. Combine again and check the unchanged order and count. Check that Back returns to the same region and the saved source still contains A, C, B, D.

## Update verification

When phone testing is separately authorized, use a disposable workout and the same trusted signer throughout. Exercise both 0.0.5 → 8 → 9 and 0.0.5 → 10 with skipped builds. Use the compatibility pair for the first hop from 0.0.5. Verify the chosen label and code in its notes, then verify the installed label and build on the next check. Confirm that a repeated name at a higher code offers an update, while equal or lower codes show both versions without an install action.

Check offline access to both tabs, changes and size, denied permission, interrupted transfers, cancellation, leaving the app and installer refusal. Checking alone must never download an APK. Select Update Now and confirm in Android to install. Reopen without uninstalling and verify the original workout and its saved order after each hop. Keep the package ID `io.github.linhui0813byte.gymcoach` and existing workout storage throughout.
