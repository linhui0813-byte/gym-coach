---
branch: factory/GC2-debug-updates
round: 1
---
# Signed Android releases and in-app GitHub updates

## factory · 2026-12-16 22:46

At Hui’s request, add a top-right Check for Updates action so testing can continue between debug builds. Show the version and changes, offer Update Now, download and verify the APK, and ask Android to confirm installation. Preserve saved workouts across future updates. Keep the two tabs and offline use. GC1 used a one-off key: leave any installation and its data intact. No website or main changes, deployment, distribution, phone installation, or migration in this build.

## factory · plan · 2026-12-16 23:23

**Behaviour** — Use the top-right Check for Updates action to show the installed version, signed changes and size. Update Now fetches a newer release on demand and asks Android for installation confirmation. Remain useful offline, handle cancellation, permission and network errors, and preserve local workouts.

**Scope** — Hui superseded the original debug request: signed non-debuggable Android releases from this repository’s public GitHub Releases. The item and branch keep their original identifiers for continuity. No private feed, website changes, deployment, migration or publish step in this build.

**Decisions** — Use a new stable app ID alongside the one-off GC1 package and a dedicated long-lived release signer managed outside the repository. Use the public GitHub Releases download URLs directly, without API keys, cookies or the REST API. Check signed metadata and constrain redirects, then verify size, digest, package, version and signer before Android receives the file. Separate local staging from release publication.

**Checking** — Run Android tests with two disposable-key release builds, including redirect, rollback, signature and corruption cases, plus repository tests. Confirm on-device permission, cancellation, install and persistence separately.

## factory · 2026-12-16 23:23

Built 0a7c7f9 against android/spike. Hui changed the request to signed release APKs, not a debug build. Added manual GitHub release checks, verified downloads and Android installer handoff, plus local build and staging commands in android/README.md. No distribution or device installation in the build. No web changes. GC1 remains a different app; no migration.

Checks: failing identity case first, 5 workout tests, 595 updater checks, 2 catalog tests; two release-mode APKs with a disposable test signer and 98 packaged image checks each. Tested bad signatures, redirects, digest/size errors and rollback. The sandbox blocked local integration servers; manager reran npm test (483 unit and 409 integration passed, one skipped) and npm run build successfully. Rechecked the APK pair. No device or live update check yet. Still check the UI, permission denial, cancellation, install and preserved workouts on a phone.

Used temporary JDK 21 and Android SDK 35 with Build Tools 35.0.0, existing Node 22 and restored pinned npm dependencies. No project dependency change. Build cleanup verified: removed disposable scratch files, logs, generated web assets and test reports; retained evidence and useful tooling separately. Only ignored node_modules remains in the build worktree. Review cleanup and an independent pass are still required before Ready.

## factory · review · 2026-12-17 00:08
head: 0a7c7f9789b37b6f16c732905537a5726921b3ee
verdict: pass
notes:
- Repository checks passed: npm test (483 unit, 409 integration, 1 skipped) and npm run build. Android checks passed: run.sh (5 workout, 595 updater), catalog tests (2), and pair.sh with disposable TEST keys only (two non-debuggable release APKs, signer continuity, staging, rollback and failure cases). No phone install.
- Build cleanup verified: the build worktree is at this head and keeps only its ignored dependencies for retesting. No disposable logs, APKs or scratch files remain there.
- Review cleanup verified: generated build output, catalog output, test reports and the temporary dependency link were removed. The branch was not edited.

## factory · 2026-12-17 00:30

Merged the reviewed head 0a7c7f9789b37b6f16c732905537a5726921b3ee into android/spike at 9faa5ad3bf2205cb7c80590488f3643d71ca7ee9. The merged tree matches the reviewed tree. No linked issues or PRs to close. Branch retained. No Factory tag; the separately approved Android release uses android-v0.0.1.

Merged checks: npm test (483 unit and 409 integration passed, 1 skipped) and npm run build passed with standard settings after transient test timeouts under load. Android: 5 workout tests, 595 updater checks, 2 catalog tests and the disposable-key release pair passed. Verified the non-debuggable 0.0.1 release signer, APK and signed feed; all 107 non-RSA archive entries matched a fresh merged build byte for byte. Device permission, cancellation, install and saved-workout continuity still require phone testing.
