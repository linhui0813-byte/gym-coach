# Gym Coach for Android

Use JDK 21, Node 22, the repository’s installed npm dependencies and Android SDK 35 with Build Tools 35.0.0. Set `ANDROID_HOME` and an absolute, writable `TMPDIR` outside the checkout. Run from the repository root.

## Offline checks

```sh
sh android/test/run.sh
node_modules/.bin/vitest run --config android/vitest.config.mjs
sh android/test/pair.sh
```

The JVM checks exercise library navigation, cross-region selection and the saved order in temporary workout files. The catalog check feeds the exported IDs and primary groups into the Java state and compares every chip and ordered result with the web library. Entries without a recognized primary group belong only to All.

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

On a narrow phone, check these steps offline with a test workout.

1. Start on All. Scroll the chip row through Glutes and back. Check that only the active chip is highlighted and each list stays in A–Z order.
2. Select exercises in different regions, then scroll partway through a filtered list. Open Preview. Check the total, selection order and illustrations, including the hidden choices. Enlarge an image and dismiss it with Back.
3. With enough rows to scroll, drag a grip to each end and hold it near the edge. Drop, then try canceling another drag. Check that a swipe away from the grip scrolls normally. With TalkBack, check the named move and deselect controls, disabled first and last moves, and the new position after each move.
4. Deselect a hidden choice. Try Close and Android Back on separate visits. Check the previous region, scroll position, selection numbers and unchanged My Workouts. Rotate while browsing, in Preview and while entering a name. Cancel naming and reopen Preview.
5. Save from Preview, relaunch and check the order in My Workouts. Start another selection and remove the final item in Preview. Check that the library returns with zero selected and both actions disabled.

## Update verification

Install the first trusted release alongside GC1. The new app ID is `io.github.linhui0813byte.gymcoach`. GC1 keeps its own data. Save a workout, check both tabs offline, then check for a newer release. Verify installed version, changes and size. Exercise denied permission, interrupted download, cancellation and installer refusal. Retry and confirm installation in Android. Reopen and verify the new version and saved workout without uninstalling. Leaving the app during a transfer cancels it. After activity recreation, check again if prompted.
