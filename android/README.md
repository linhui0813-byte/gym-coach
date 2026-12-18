# Gym Coach for Android

Use JDK 21, Node 22, the repository’s installed npm dependencies and Android SDK 35 with Build Tools 35.0.0. Set `ANDROID_HOME` and an absolute, writable `TMPDIR` outside the checkout. Run from the repository root.

## Offline checks

```sh
sh android/test/run.sh
node_modules/.bin/vitest run --config android/vitest.config.mjs
sh android/test/pair.sh
```

The JVM checks use temporary workout files. They cover region browsing, compact equipment labels, ordered selections across empty regions, Preview restoration and saving, both saved orders, copying, deletion, stale actions and failed writes. They also exercise the drop calculation with clipped rows and a 1,000-movement workout. Actual touch dispatch, scrolling and accessibility need the phone checks below.

The catalog check compares the count and ordered IDs for All and every region with the bundled export and web library, then checks the same results after restoring a draft. Entries without a recognized primary group belong only to All. Equipment descriptions appear in rows and details and never narrow the list.

The pair test creates disposable RSA keys, builds two release APKs, checks their packaged contents and signed metadata, tests rejection cases and removes its scratch directory. Never distribute those builds or keys. Redirect tests use simulated HTTPS responses.

## Local release preparation

Use a dedicated, backed-up, long-lived RSA signer. Keep the PKCS12 file and password file outside the repository. Export these variables in the signing environment.

* `GC_KEYSTORE` points to the absolute PKCS12 path. Use alias `gymcoach` and the same password for the store and key.
* `GC_STORE_PASS_FILE` points to an absolute, protected file containing one password line.
* `GC_SIGNER_SHA256` is the trusted certificate’s lowercase SHA-256 digest, 64 hex digits without separators.
* `GC_VERSION_CODE` is a positive integer N greater than every previous release. The version name is `0.0.N`.

Set `OUTPUT`, `NOTES` and `STAGE` to the intended APK path, UTF-8 changes file and persistent local staging directory. Reuse that directory to enforce increasing versions against the previous signed metadata. A fresh directory has no release history.

```sh
sh android/build.sh --release "$OUTPUT"
sh android/stage.sh "$OUTPUT" "$NOTES" "$STAGE"
```

Neither command publishes. For a separately authorized public GitHub Release in `linhui0813-byte/gym-coach`, the tag must be `android-v0.0.N` and the two matching assets must be `Gym-Coach-0.0.N.apk` and `update.txt`. Mark it Latest, never a draft or prerelease. The app checks the latest release only on request and derives the APK URL from the signed version.

## Phone verification

Use a narrow phone (320–360 dp) offline with a disposable workout. Repeat with enlarged text and TalkBack.

1. Launch into Exercises Library on All. Check that Body region uses the full header width above the chips, with no gap, search bar, equipment button or clear action. At normal text size, look for about four to six compact rows. Check long names and equipment labels for wrapping. With no selection, the list should extend to the bottom. Open ⋮ and dismiss it without checking. Reopen it and choose Check for Updates to verify the user-initiated offline response.
2. Scroll partway down. Tap a thumbnail and then the name on separate visits. Check the large illustration, original equipment description and highlighted muscles. Back should return to the same row and offset without selecting anything. Check that TalkBack distinguishes details from the named checkbox. Tap + and verify a green check and checked state. Scroll away and back and check for recycled marks or thumbnails.
3. Scroll the region strip both ways. Check the edge cues, full labels and counts through Glutes, one dark green selection and A–Z order. Compare each region and All with the catalog check. In Back, find both cable and dumbbell exercises. Select one of each and another exercise in Chest. Return to Back and rotate. Check the full list, counts, checkmarks and selection total. TalkBack should announce the region and count without offering an equipment filter.
4. With the bar showing, scroll the final row fully into view. Check that only the total and Preview workout → appear. Open Preview and check hidden choices in selection order. Enlarge an image and dismiss it with Back. Confirm Save workout appears only in Preview.
5. With enough rows to scroll, drag a grip to each end and hold it near the edge. Drop, then try canceling another drag. Check that a swipe away from the grip scrolls normally. With TalkBack, check the named move and deselect controls, disabled first and last moves, and the new position after each move.
6. Deselect a hidden choice. Try Close and Android Back on separate visits. Check the previous region, scroll position, checkmarks, edited order on reopening Preview and unchanged My Workouts. Rotate while browsing, in Preview and while entering a name. Cancel naming and reopen Preview.
7. Save from Preview, relaunch and check the displayed order in My Workouts. Remove the last selection by checkbox and then in a separate draft by deselecting in Preview. Both should return to browsing with the entire bar hidden.

### My Workouts

Use disposable workouts offline. Start with an empty list, then save three workouts. Give two the same name with different first exercises. Make the middle workout long enough to scroll several screens.

1. At a narrow width (about 320–360 dp), try large text and a long name. Check the grip, count, expand arrow, move controls, Back to preview and red Delete for wrapping, clipping and overlap. Expand one workout and then another. Only the second stays open. Enlarge a movement’s illustration and check the equipment and muscle details.
2. Drag a header onto another header in both directions, including across the long expanded workout. The destination header should be outlined. Check that the expanded workout stays together and open. Drag its first movement to the last and back, holding near the edge to scroll. Check the insertion line, numbering, sibling order and other workouts. Relaunch and check both saved orders.
3. Swipe outside a grip to scroll. At both levels try a short tap, a drop on the wrong type of row, a release outside the list and an interrupted drag. Rotate or background the app while scrolling at the edge. Check for unchanged order and no lingering marker or scrolling. Start a fresh drag.
4. With TalkBack, check that names and positions distinguish the two workouts. Use Move up and Move down at both levels. Check the disabled end controls, spoken results and new positions. Rotate with one workout open, then use Android Back to collapse it.
5. Reorder a saved workout’s exercises. Try Back to preview from both collapsed and expanded headers. It replaces the Library draft. Check the order and the prefilled name in Save workout. Edit the copy, cancel naming, and try Close and Android Back on separate visits. Check that the original stays unchanged. Save the edited copy and check that it appears first as a separate workout.
6. Tap Delete on the second namesake. Check its name and position. Try Cancel, Android Back and rotation separately. Confirm only on a fresh prompt, check the surviving namesake and relaunch. Delete through the last workout, relaunch, check the initial empty message, then save again.

## Update verification

Install the first trusted release alongside GC1. The new app ID is `io.github.linhui0813byte.gymcoach`. GC1 keeps its own data. Save a workout, check both tabs offline, then check for a newer release. Verify installed version, changes and size. Exercise denied permission, interrupted download, cancellation and installer refusal. Retry and confirm installation in Android. Reopen and verify the new version and saved workout without uninstalling. Leaving the app during a transfer cancels it. After activity recreation, check again if prompted.
