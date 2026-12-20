---
branch: factory/GC10-local-android-rebuild
round: 1
---
# Reliable local Android rebuilds and Mac recovery

## factory · 2026-12-19 23:05

Hui wants to rebuild and test Gym Coach on the Mac mini, and recover on a replacement Mac without relying on undocumented setup or files left by earlier builds. Extend the existing Android scripts on `android/spike` rather than introducing a second build system.

- Provide one documented command to check the environment, run the Android tests, build a non-debuggable test-signed APK from a clean checkout and verify it. Keep outputs isolated from existing work and release files.
- Pin and verify the JDK, Node/npm, locked dependencies, Android SDK platform and Build Tools versions. Check required inputs, writable paths and tools before building. Explain what is missing or incompatible and how to fix it without silently changing the host.
- Separate initial setup and cache preparation from a strictly offline rebuild. Document the required local inputs, verify cached dependencies and fail clearly on a missing or corrupt input instead of falling back to a download. Use the configured local proxy for any authorized setup downloads. Keep caches and generated artifacts out of Git.
- Document a replacement-Mac restore, including secure, separate encrypted backup and recovery of the existing signing identity and release history. Verify the trusted certificate, package identity and increasing version code before an upgrade; never silently replace a missing signer or reset release history. Keep real keys, passwords and tokens out of the checkout, logs, cache and artifacts. Do not access, copy or change production credentials for this work.

Acceptance: rehearse recovery in a fresh isolated environment using only the documented inputs. After setup, repeat with a clean checkout and network access disabled. Verify two successive test releases with the same disposable signer and a higher version code. Show that missing tools, bad cache entries and wrong signers fail safely. Record what was actually tested and distinguish a simulated restore from a real replacement Mac or phone check. Local tooling only; no website changes, shipping, publishing, device installation or production signing.

## factory · 2026-12-19 23:12

Hui revised the scope before build: “Actually, we don't need the recovery.That would take a lot of storage space for us.I think this is too redundant about the safety.”

**GC10 is now local Android rebuilds only.** This supersedes the recovery part of the original title, request and acceptance criteria. Do not implement, document or require replacement-Mac recovery, restore rehearsals, backup bundles, snapshots, or signing-key and release-history backup/restore procedures. Do not create duplicate toolchains or caches for recovery. Leave existing files, backups, signing keys, release history and normal signing checks untouched.

Revised acceptance: on the current Mac mini after initial setup, use one documented command from a clean checkout to check pinned tools and inputs, run the Android tests, build and verify a non-debuggable test-signed APK offline using the existing local tools and shared dependency caches. Show clear failures for missing or incompatible tools and missing or corrupt cached inputs without a silent download. Retain the local disposable-signer upgrade and wrong-signer checks. No recovery environment or archives are needed to pass review. All original non-recovery boundaries still apply, including no access to production credentials and no shipping or publishing.

## factory · plan · 2026-12-20 00:05

**Behaviour** — From a clean checkout one Android-only command checks the toolchain and local inputs, validates and installs locked packages offline, runs the JVM and Android catalog tests, and verifies two non-debuggable test APKs. Return the higher-code APK only on success. Missing or mismatched tools, unusable destinations, missing or corrupt inputs and signing errors must stop with an actionable message, never a download or replacement of existing files.

**Design** — Reuse the existing build, staging, manifest, signature and pair checks. The wrapper owns preflight and isolated paths, not release state. Pin Node 22.20.0, npm 10.9.3, JDK 21.0.13.1, Android platform 35 revision 2 and Build Tools 35.0.0. Use the shared npm cache and the lockfile's integrity data for applicable local packages, including optional native dependencies. Never let an existing install mask a cache error or let npm ci erase someone's dependencies. Each invocation owns its scratch files, test keys and feed. Keep secrets out of logs and results; preserve earlier outputs, clean up after failure and isolate concurrent runs.

**Scope** — Android local tooling, tests and instructions only. Follow Hui's revised scope: no recovery or backup work, duplicate toolchains, production credentials, changes to normal release signing, release history, website, device, publishing or deployment.

**Decisions** — Separate explicit one-time proxied preparation from the offline path. Use installed tools, the existing shared cache, no dependency lifecycle scripts or network fallback, and the local test pair with one random short-lived signer, codes 1 and 2 and an independent wrong key. Retain one clearly marked test-only APK in a fresh location outside the checkout. Do not distribute it.

**Checking** — Prove the preflight failures first, including wrong versions, missing binaries, unsafe paths and missing/corrupt cache bytes. Exercise an offline clean build under network denial, the pair's signer, rollback and rejection checks, APK contents, identity, version and flags, then npm test and npm run build. Verify output isolation and cleanup. No phone or production upgrade test.

## factory · 2026-12-20 00:30

Built and pushed b74ef7e34ec97c1a64cb59d7228e3cf405e8b58d from android/spike at c2fbc08. Local rebuilds only, per the revised request. From a clean checkout without node_modules, follow android/README.md and run `sh android/rebuild.sh`. The wrapper verifies tool versions and cached package hashes before an isolated offline install, then checks installed versions. It refuses existing dependencies and exposes its own install through a temporary link. The existing Android tests and release-variant pair checks produce a verified code 2 TEST ONLY APK. No normal release signing or staging changes.

The Mac's cached JDK lacked lib/jvm.cfg. Installed checksum-verified Amazon Corretto 21.0.13.1 (build 2) for this user via install-jdk 1.1.0, with proxied metadata and package download. No system settings or dependency pins changed. Reused the installed SDK (currently in macOS temporary storage, so check ANDROID_HOME before future runs), Node 22.20.0, npm 10.9.3 and the existing shared npm cache. No additional SDK or cache copy. Online cache preparation was not needed or tested.

Test-first failures covered a discarded APK, missing and corrupt inputs and the Mac's bare mktemp ignoring TMPDIR. Explicit directory templates now keep work under the chosen result directory even after a failed install or test. The coder sandbox denied the Git index and localhost tests. The manager committed the checked seven Android files and verified the identical Git tree with a fresh checkout of the index under macOS network denial (connection probe: EPERM). All 35 tooling tests passed, including bad versions, missing tools, corrupt and missing optional package bytes, existing links and failure cleanup. Verified 895 locked packages; passed 18 Coach, 10 saved-workout, 595 updater and 3 catalog checks. Both APKs passed signature, alignment, package, non-debuggable manifest and 98 approved asset checks. The same disposable signer advanced code 1 to 2; repeated and lower codes, wrong signers and damaged APKs were rejected. Only the verified code 2 APK remained in the output directory, 152156090 bytes, SHA-256 1449ecede651adb97bcbf5aeec3ad397378b05091c72ddee778d0ff16d7261f5. No dependency link remained. `npm test && npm run build` passed outside the coding sandbox (483 unit and 409 integration passed, one skipped). No Android Guardian receipt lane or coverage measurement. No device check, production credential access, publishing or release.

Build cleanup verified: no remaining task processes or open worktree handles. Removed the private temporary directory, isolated checkout and homes, logs, generated website, catalogs and media, deployment metadata and test results. Kept ignored node_modules and three local test-only APKs under android/build/GC10-b74ef7e for review (the unprefixed file is the clean offline result). Preserved shared caches and installed tools. No tracked or untracked changes. Verify both build and review cleanup before Ready, and preserve the test APKs outside the worktree before any eventual ship cleanup.

## factory · review · 2026-12-20 11:27
head: b74ef7e34ec97c1a64cb59d7228e3cf405e8b58d
verdict: pass
notes:
- No P0 or P1 findings. One commit on `android/spike` at `c2fbc08`. A textual merge with `origin/android/spike` at `f343aee` is clean; this review is of the branch head, not a merge commit. `android/README.md` and `android/test/pair.sh` also changed on spike, so the ship run should retest the merged result.
- From a clean checkout, `sh android/rebuild.sh` checked the pinned tools, verified 895 locked packages, installed offline, and ran the Android JVM and catalog tests. It left one non-debuggable, non-testOnly code 2 TEST ONLY APK and removed its temporary link and keys. Tooling tests covered missing and corrupt cache bytes, a wrong Node launcher, missing tools, an existing `node_modules` link, and a bad `TMPDIR`. No phone, TalkBack, or production-signer check.
- Checks passed: 35 tooling tests; 18 Coach, 10 saved-workout, and 595 updater checks; 3 Android catalog tests. `npm test` passed 483 unit tests; integration passed 409 and skipped 1. `npm run build` passed. Review APK SHA-256 `76d816591953c58db5116d6db6981b3cc307ededb275f7e287982fded3e2a62b`, 152156090 bytes.
- Build cleanup verified: no task processes and no tracked or untracked changes. Ignored `node_modules` and three test APKs under `android/build/GC10-b74ef7e` remain. Review cleanup removed generated site output, test results, and the private temporary directory after retaining the review APK outside it. Kept ignored `node_modules` for retesting. The branch contains no disposable files.

## factory · 2026-12-20 11:59
Merged into android/spike at b142b5f1740bcd9e66ced8e0b22d802721fde835 and verified on origin. Local rebuilds only, per the revised scope. All 35 tooling tests, the offline rebuild with external connections denied (loopback allowed), JVM, catalog and disposable-key pair checks, npm test (483 unit and 412 integration passed, 1 skipped) and npm run build passed. No linked issues or PRs. No Factory tag; the branch was retained.
