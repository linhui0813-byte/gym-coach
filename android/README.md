# Gym Coach for Android

Use JDK 21, Node 22, the repository’s installed npm dependencies and Android SDK 35 with Build Tools 35.0.0. Set `ANDROID_HOME` and an absolute, writable `TMPDIR` outside the checkout. Run from the repository root.

## Offline checks

```sh
sh android/test/run.sh
node_modules/.bin/vitest run --config android/vitest.config.mjs
sh android/test/pair.sh
```

The JVM checks use temporary workout files. They cover Library navigation, region browsing, compact equipment labels, ordered selections across empty regions, Preview restoration, Preview-only saving, both saved orders, deletion, stale actions and failed writes. They also check copy and combine decisions, draft swaps across recreation, source preservation, and the drop calculation with clipped rows and a 1,000-movement workout. Actual touch dispatch, scrolling and accessibility need the phone checks below.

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

Use a narrow phone (320–360 dp) offline with a disposable workout. Start with no draft set aside. Repeat with enlarged text and TalkBack.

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
5. Tap Delete on the second namesake. Check its name and position. Try Cancel, Android Back and rotation separately. Confirm only on a fresh prompt, check the surviving namesake and relaunch. Delete through the last workout, relaunch, check the initial empty message, then save again.

### Automatic save feedback

1. Repeat the header and exercise moves above with both grips and buttons. After a successful move, check for one **✓ Changes saved** row with **Undo** below the list and above Return to draft when present. Check that the list scrolls and both top tabs still work. Expect silence on first run, during a drag, after a cancelled or same-position drop, and when editing or saving a Preview draft.
2. Make two moves about a second apart. The row should stay visible for about two seconds after the second move. Undo should reverse only that move. Check the expanded namesake, rotate and relaunch. The order should persist and the action should be gone.
3. At 320–360 dp with enlarged text, check wrapping and tap targets. With TalkBack, listen for the new position, save result and action together. Check the extended time to act on Android 10 or later. On Android 8–9, touch exploration allows ten seconds.
4. The JVM cases in `SavedWorkoutsTest` block the temporary staging path to test **Couldn't save changes** and **Retry** for both moves and Undo. They also exercise repeated taps, expired actions, changed files and unreadable storage without touching phone data.

### Back to preview

Use a disposable saved workout with four distinct exercises in order A, C, B, D. Repeat with a long name, large text and TalkBack at 320–360 dp. Both drafts last for the session. Only Save workout in Preview creates a saved record.

1. With no selection, tap Back to preview after reordering the saved exercises. Check that Preview opens directly in saved order. Check the prefilled name, cancel naming, edit the copy and press Android Back. Verify the saved workout is unchanged. Clear the selection.
2. Select B then A in the Library. Switch to a region that hides both and go straight to My Workouts without visiting Preview. Try Back to preview on collapsed and expanded headers. Check the incoming name, counts of two and four, and all three explanations. Scroll through the dialog and check wrapping, spoken order and tap targets.
3. Try Cancel, outside tap, Android Back and rotation on separate prompts. Check the expanded row, selection order, region and saved list after each. No choice should be applied. In Preview, enter a draft name and cancel naming.
4. Choose Open a copy. Reorder and deselect exercises, edit the copy’s name and cancel naming. Try Close and Back on separate visits. Rotate, then tap Return to draft. Verify B, A and the draft name. Tap again to recover the edited copy in order. Check that neither action added or edited a saved workout.
5. With both drafts present, try another open. Check that Open a copy is disabled and explains how to make room. Try Cancel, then Combine. Check that the other draft still returns intact. Switch back and save the copy explicitly. Check for one new workout and a visible Return to draft in My Workouts. Repeat by deselecting the last exercise instead of saving and check for Return to draft in the Library.
6. With B, A active, combine the saved workout. Check B, A, C, D and the current draft name. Combine again and check the unchanged order and count. Check that Back returns to the same region and the saved source still contains A, C, B, D.

## Update verification

Install the first trusted release alongside GC1. The new app ID is `io.github.linhui0813byte.gymcoach`. GC1 keeps its own data. Save a workout, check both tabs offline, then check for a newer release. Verify installed version, changes and size. Exercise denied permission, interrupted download, cancellation and installer refusal. Retry and confirm installation in Android. Reopen and verify the new version and saved workout without uninstalling. Leaving the app during a transfer cancels it. After activity recreation, check again if prompted.
