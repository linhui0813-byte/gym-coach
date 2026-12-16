---
branch: factory/GC1-native-android-spike
round: 1
---
# Native Android prototype: Exercises Library and My Workouts

## factory · 2026-12-16 20:27

Queued at the owner's request. Build a native Gym Coach debug APK for hands-on testing, not a web wrapper or a v1 release. Use the existing scope, without another spec or development plan.

- Open **Exercises Library** by default. Reuse the existing approved exercises and illustrations for offline browsing and selection. Preserve exercise IDs, A–Z browsing order and exclusions.
- **My Workouts** is the only other tab. Let the user create a workout from selected exercises, save it locally and reopen it after restarting the app. Preserve the selected order.
- Omit the separate Exercises and Video Note tabs. Leave the website, cloud accounts and existing workout data untouched. No migration, deployment or release.

Target `android/spike` only. If an architecture record is required, keep it short and proposed. Verify the debug APK builds, test the two-tab flow and local persistence, and report any checks still requiring a phone.

## factory · plan · 2026-12-16 20:44

**Behaviour** — Launch offline into Exercises Library. Browse approved A–Z illustrations, select in tap order, and name and save a nonempty selection. My Workouts starts empty, then reopens each saved workout in its original order after a cold start. Keep drafts on cancel or write failure, reject blank names, and show unavailable content or unreadable storage without overwriting it.

**Scope** — Only a native Android debug app, its build and tests. No third tab, network, sign-in, data import, changes to web content, deployment or release.

**Decisions** — Package just the validated display entries and corresponding approved images at build time, keeping stable IDs and exclusions. Keep workouts in private on-device storage. Prefer small native components and no runtime services. Existing architecture proposals are already at their limit; do not change their status.

**Checking** — Test exact offline content, alphabetical display vs. selection order, two-tab navigation, empty states, and save/reopen with a new store. Assemble and inspect the APK and run the repository checks. On a phone check cold launch offline, scrolling and image clarity, select out of order, save, restart, and reopen.

## factory · 2026-12-16 21:04

Built [4a9933e](https://github.com/linhui0813-byte/gym-coach/compare/android/spike...factory/GC1-native-android-spike) on the item branch from `android/spike` at `474d30d`. Only `android/` changed. Exercises Library opens first with 98 approved offline illustrations; My Workouts stores named selections in tap order in app-private files. Failed saves retain drafts. Native Android 8+ views, no web wrapper, app permissions, backup, account access or migration. No changes to the website or either base branch.

Local debug build: `sh android/build.sh` creates `android/build/gym-coach-debug.apk` in the Factory build worktree (not committed or released). Each build uses a disposable signing key, so it cannot update an earlier install in place. Do not uninstall a copy containing workouts you want to keep.

Temporary tooling only: pip in an isolated environment for Node 22.20.0/npm 10.9.3, install-jdk (Temurin 21.0.13.1), sdkmanager (Android platform 35, build-tools 35.0.0 from Google's macOS repository) and proxy support. Restored pinned packages with `npm ci`. No system install or changes to project dependencies.

Checks: 2 catalog tests (`node_modules/.bin/vitest run --config android/vitest.config.mjs`), 5 JVM tests (`sh android/test/run.sh`) passed, including navigation state, ordering, persistence across a new store, and error cases. Verified the signed debug APK, alignment, native launcher, permissions, backup settings, packaged IDs and all 98 PNG hashes. The coding sandbox blocked some integration checks and Git staging. The manager committed the scoped files and independently reran `npm test && npm run build` successfully: 483 unit and 409 integration tests passed, 1 skipped. No remaining failures in the configured checks.

Not checked: actual UI or touch interactions, OPPO or emulator, browser/E2E and Firebase emulator checks. Full TDD Guardian gate not completed; enforcement left off. Check offline cold launch, insets, scrolling, image clarity, selection, naming, cancellation, saving, and order on reopening after a full restart on the OPPO. No review or shipment yet.

## factory · review · 2026-12-16 21:47
head: 4a9933e9838b22aa0ad6f3afefd969cc954c604e
verdict: pass

## factory · 2026-12-16 22:15

Merged the reviewed `4a9933e` into `android/spike` at [bcbf815](https://github.com/linhui0813-byte/gym-coach/commit/bcbf815392a55d42360e95767422d471ac37c664). The merged tree matches the reviewed tree. No tag, no linked issues or PRs to close, item branch retained. No change to `main`, deployment or APK release.

Checks on the merge: 2 Android catalog and 5 JVM tests passed. Three integration tests timed out on the first attempt; both affected suites passed separately, then `npm test && npm run build` passed unchanged (483 unit, 409 integration, 1 skipped). Used temporary Node 22.20.0, npm 10.9.3 and Temurin 21.0.13.1 with the locked dependencies.

Cleanup verified after the original review: removed the GC1 build's disposable dependencies, test outputs and duplicate media; no review worktree or review temporary directory remained. Preserved the debug APK and evidence. Checked the original APK and all 98 packaged image hashes. OPPO testing is still pending.
