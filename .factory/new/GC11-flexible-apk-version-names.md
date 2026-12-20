---
branch: factory/GC11-flexible-apk-version-names
round: 1
---
# Flexible APK version names

## factory · 2026-12-20 00:00

Hui wants to choose or reuse a version name without a required format. Update the Android updater and release tooling so only the automatically increasing version code determines which build is newer. Show the verified name and build number so repeated names are clear.

Keep the existing GitHub update path working for older installations, including users who skip a transition release. Preserve signed metadata, APK identity and integrity checks, user-initiated installation with Android confirmation, and saved workouts.

Add automated coverage for flexible and repeated names, direct and skipped upgrades from 0.0.5, rejection of equal or lower codes, and failed verification. Document the release procedure. Test locally only; no publishing or production signing during build or review.

## factory · plan · 2026-12-20 01:04

**Behaviour** — Hui supplies a nonblank display name and notes to one local release command. A verified previous release determines the next build number, starting after 0.0.5 for the current history. Names may repeat, go backwards, or contain spaces, punctuation and Unicode. The updater shows the installed and authenticated available names and build numbers, offering only a strictly higher code. No verification, no installation. Downloads and the Android installer still require the user's action. Keep the old latest path usable on every release, not just a transition build.

**Design** — Stage two testable variants of the same release under one code and signer. The normal APK uses the chosen Android versionName and signed metadata binding that name to its code and exact bytes. A compatibility APK retains the mandatory 0.0.N manifest name, old filename, tag and signed v1 update.txt contract checked by 0.0.5. It contains the same current app and chosen label so the next check uses the new feed; legacy notes identify the build. Keep all paths code-based. Both variants verify the app ID, code, expected manifest name, signer, flags, size and hash. Use one locked staging history, verify prior metadata and fail closed on corrupt, inconsistent or missing history. Publish a complete local set only after verification; failed or concurrent attempts cannot silently roll back or overwrite a previous build.

**Scope** — Android updater, local release tooling, tests and release instructions only. Keep the package and workout storage unchanged. No website changes, migration, live GitHub update tests, device installation, production keys, release or publishing.

**Decisions** — The 0.0.5 client checks the literal manifest name, so a single arbitrarily named APK cannot work for it. Supply a compatible asset on every latest release, independently of skipped builds. Use a separate signed feed for flexible names; never fall back on verification failure. Keep arbitrary labels out of URLs and paths. Require explicit safe initialization or a verified existing feed, not a silently reset counter.

**Checking** — Start with failing Android tests. Exercise real disposable-key APKs, 0.0.5 straight to the first and a later release, same-label upgrades, differing labels, equal/lower codes, authentication and archive failures, history and retry behavior. Run JVM, Android catalog, packaging, npm test and npm run build. On a phone later check displayed labels, consent, cancellation and preservation of a disposable workout across both upgrade routes.

## factory · 2026-12-20 01:24

Built and pushed `cafe332` from `android/spike` (`c2fbc08`, also tagged android-v0.0.5). The updater compares only build numbers and displays the installed and verified available labels with their build numbers. The release command accepts a UTF-8 name file and notes, verifies a signed build 5 seed on first use, then increments a locked, checked history automatically. Each build stages both signed feeds and both APKs under the same code. The 0.0.5 path still uses its required tag, filename and manifest name; both variants contain the same current updater. See `android/README.md` for the four assets, backup and interrupted-stage procedure. No workout storage or website changes.

Tests: first reproduced rejection of the new signed metadata by the old parser. The coder sandbox blocked local listeners; the manager reran `npm test && npm run build` on the same patch successfully: 483 unit and 409 integration tests passed, one skipped, build passed. Android JVM checks passed (615 updater checks plus flexible names, 18 coach and 10 saved-workout cases), as did all 3 Android catalog tests. The local pair test verified six disposable-signer APKs across builds 6–8, including direct and skipped 0.0.5 compatibility, repeated and decreasing names, rollback, failures, retry and signer checks. No unpinned installs; restored locked dependencies offline. The separate full Guardian coverage gate was not completed. No phone or visual UI inspection, live update, production signing or publication. Still check both upgrade routes on a phone with a disposable workout, including cancellation, consent, label display and workout retention.

Build cleanup verified: task processes finished. Removed the private task folder, logs, temporary homes, probe files, throwaway signing and pair-test fixtures, generated web outputs, Wrangler metadata, coverage and test results. The fresh worktree had no prior outputs. Only ignored `node_modules/` remains for retesting. Kept the worktree, shared caches and existing tools. No distributable APK or device evidence was produced; no outstanding temporary paths were observed.
## factory · review · 2026-12-20 11:53
head: 5cc5c0cc3222193da9c01cdca939f188ab0a1797
verdict: pass
notes:
- Merged `android/spike` (`f343aee`) into the branch and resolved six conflicts in the release scripts, pair test, staged check, feed tool and signer helper. Both flexible names and the independent catalog remain.
- `npm test` passed: 483 unit tests and 412 integration tests, one skipped. `npm run build` passed. Android JVM checks passed, including 615 updater checks, flexible names, catalog integrity and draft survival. The disposable-key pair test staged builds 6–8 on both feeds, regenerated the catalog without the SDK, and reused the bridge artwork offline. No installs. No phone, production signer, live update or publication.
- Build cleanup was recorded by the build run. Review cleanup: task processes finished. Removed the review worktree's disposable outputs, logs and temporary homes. Kept ignored `node_modules/` for retesting, shared caches and existing tools. No distributable APK or device evidence was produced.

## factory · 2026-12-20 11:59
Back to review. Merge conflict in android/test/pair.sh on android/spike at b142b5f1740bcd9e66ced8e0b22d802721fde835. Merge the updated base and preserve both the offline rebuild's --keep-test-apk contract and the flexible version tests. Retest both the offline rebuild and the standalone pair command.

## factory · review · 2026-12-20 14:04
head: f95fc25b8e0370ece1d3eea22a98370743d78fe1
verdict: fix
fix:
- [P1] android/tools/FeedTool.java:78: staging can only initialize from a signed build 5 seed and then assigns 6; the published latest release is android-v0.0.7, so the next release code must advance beyond the last trusted published build instead of restarting at 5.
notes:
- [P2] android/README.md:139: catalog staging still says an APK release publishes only the APK and update.txt; a current client then requests update-v2.txt, which the release procedure says must also be attached.
- [P2] android/build.sh:8: bare mktemp -d ignores the configured TMPDIR on macOS, so build scratch can land on the system volume instead of the scratch directory the base scripts required.
- [P3] android/README.md:99: the optional bridge rehearsal command no longer matches build.sh, which now requires the internal name file and variant arguments.
- Merged android/spike (b142b5f) and resolved android/test/pair.sh. Both flexible-name checks and the offline rebuild --keep-test-apk hard-link contract remain. Pushed f95fc25.
- sh android/test/pair.sh passed. sh android/test/pair.sh --keep-test-apk created an exclusive hard link, refused a collision, and the kept APK was removed. node --test android/test/rebuild.test.mjs passed with GC_NPM_CACHE (8/8). node --test android/test/toolchain.test.mjs passed (27/27). sh android/test/run.sh passed. Android catalog vitest passed (3). npm test passed: 483 unit and 412 integration, one skipped. npm run build passed. No installs. No phone, production signer, live update or publication.
- Build cleanup was recorded by the build run. Review cleanup: task processes finished. Removed the review worktree's generated dist, temporary homes, pair scratch and logs. Removed the review node_modules link. Kept the build worktree's ignored node_modules, shared caches and existing tools. No distributable APK or device evidence was produced.
