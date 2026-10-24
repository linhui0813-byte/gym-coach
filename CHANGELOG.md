# Changelog

## 2.2.0 — unreleased

* Add Delete to collapsed and expanded saved-workout cards, with a named confirmation and Cancel action.
* Remove confirmed online workouts across connected devices while keeping browser-only import originals.
* Support browser-only deletion, retry failed online deletion, preserve unfinished selections, and invalidate confirmations when accounts change.
* Permit only Google-authenticated owners to delete their own cloud snapshots; updates and cross-account access remain denied. Production activation is pending approval.

## 2.1.0 — 2026-10-24

* Add Google sign-in and private named workout snapshots through Firebase Auth and Firestore.
* Show server-confirmed workouts across signed-in clients, with separate account views and recoverable per-account selections.
* Preview existing browser-local workouts before importing; retries skip existing records and preserve local originals.
* Keep guest saving available and show connection, save, cancellation, and retry states explicitly.
* Add real Auth/Firestore emulator tests and bind public Firebase configuration into preview approval hashes.
* Configure the dedicated Spark project, Taiwan Firestore database, private ownership rules and Google provider.

## 2.0.0 — 2026-10-23

* Browse 83 source-attributed exercise entries by broad muscle group and search.
* Select exercise cards across filters, name the selection in a dialog, and save it under My Workouts.
* Reopen named workouts after reload using browser-local storage, with original exercise images, notes, and source links.
* Preserve the video notebook and the existing source-review and publication boundaries.
* Require a version number for every upgrade and keep application manifest versions synchronized.
