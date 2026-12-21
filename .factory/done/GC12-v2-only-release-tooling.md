---
branch: factory/GC12-v2-only-release-tooling
round: 1
---
# Retire the legacy Android APK and update feed

## factory · 2026-12-20 21:19

Hui chose GC11 v2 only. Build 8 is the first v2-only release. Users on 0.0.7 and earlier update in place manually once; do not maintain a second APK or feed. Supersedes GC11’s old-client compatibility requirement.

Make the repository’s normal staging command, offline rebuild, tests and Android release guide agree: generate one signed Gym-Coach-N.apk and signed update-v2.txt for android-v0.0.N. Keep resources.txt private to APK staging and the independent catalog flow unchanged. Preserve the deployed v2 URLs, flexible and repeatable names, increasing build codes, signer and integrity checks, installer consent and workout storage. Remove obsolete compatibility variants, production v1 output and client-side fallback. Do not change published releases.

Continue the existing signed build-8 history without resetting it. Its seed.txt is the signed build-7 v1 feed (read-only historical input only), head.txt equals 8/update-v2.txt, and 8/ contains just Gym-Coach-8.apk, update-v2.txt and resources.txt. Verify the full history, lock and atomic advance. Support initialization from a trusted current v2 release, not rollback to an old seed. Cover 8 → 9 and skipped upgrades, equal/decreasing codes, repeated names, corrupted and missing history, concurrency and retry. Preserve the offline test APK contract and independent artwork import. Prove with disposable fixtures; no real release history, production credentials, publishing or phone installation during build or review. Android only on android/spike.

## factory · plan · 2026-12-21 01:03

**Behaviour** — Running the ordinary staging command against the existing signed build-8 history verifies the history and stages 9, even when the display name repeats. Each `android-v0.0.N` has one signed `Gym-Coach-N.apk` and `update-v2.txt`; `resources.txt` stays private. On a genuinely new history initialize only from a trusted current signed v2 release (at least 8). Refuse missing, stale, inconsistent or corrupt input. Users on 0.0.7 or earlier manually install the same-signer APK once without uninstalling. From 8 onward only higher codes, including skipped builds, offer an update. Android confirmation remains required.

**Design** — Keep v1 verification solely in host tooling, restricted to the signed build-7 seed of a history already containing verified v2 build 8. Never write or use v1 as a new head. Check the immutable seed, exact signed v2 head, contiguous directories and exact three files per build under the exclusive staging lock. Verify feed, APK identity, flags, signer, size, hash, exact name and embedded signed catalog including revision continuity. Stage privately, atomically rename the verified directory and replace the signed head; ordinary errors should not consume a code, and inconsistent or interrupted state must fail closed. Do not steal locks or silently repair a gap.

**Scope** — Android release tooling, client update format, offline fixtures, tests and guide only. Preserve URLs, signing and download checks, consent, saves, independent catalog staging and artwork import. No changes to published releases, site, real history, credentials or devices.

**Decisions** — Use signed codes, never labels or caller environment, for ordering. The operator confirms freshness before initialization: an offline signature alone cannot establish which published release is latest. Retain the fixed test-only rebuild filename and exclusive handoff. Keep artwork bridge packaging independent from updater compatibility.

**Checking** — Start with a failing regression. Use disposable keys to reproduce the existing 7-seed/8-head layout without a production v1 writer, then prove 8 → 9, skipped updates, equal/lower rejection, repeated labels, current v2 initialization, history corruption, contention and retry. Check the standalone pair, clean offline rebuild, Android JVM, catalog and tooling tests, `npm test` and `npm run build`. Separately authorized phone testing should verify the manual in-place transition, skipped upgrades, installer consent and saved workout order.

## factory · 2026-12-21 01:18

Built `42b9ce5` from `android/spike` (`ba86e3a`). The staging command now advances the existing signed build-8 history without resetting it. Only the host verifier reads the historical build-7 v1 seed. New histories require a trusted current v2 feed. Staging checks every release, rejects competing writers and rolls back the new directory if the head rename fails. One signed APK and one signed v2 feed are public release candidates; the signed catalog seed is private. Removed the compatibility variant and client v1 parser. The Android guide and working decision draft explain the manual in-place step for 0.0.7 and earlier. No website, installer, storage or independent catalog behavior changed.

The first regression reproduced `Wrong feed` with a disposable build-8 history. The coding sandbox denied loopback servers, browser launches and Git index writes. The manager committed the checked changes and verified the same tree in clean local copies with external network access denied and loopback allowed. `npm test && npm run build` passed: 483 unit and 412 integration tests passed, one integration test skipped. All 35 tooling tests, JVM suite (including 612 updater checks), 3 Android catalog tests, standalone `sh android/test/pair.sh` and clean `sh android/rebuild.sh` passed. Disposable builds 8–11 covered direct and skipped upgrades, equal and lower codes, repeated names, signed history corruption and gaps, competing writers, rollback, retry, wrong signers, offline artwork import and independent catalog staging. No full coverage gate, phone check, live update, production signing, real history access or publication. Before release, check the manual update and skipped upgrade on a phone with a disposable workout, including Android confirmation and saved order.

Build cleanup verified: no task processes or open worktree files remained. The cached SDK was incomplete. Restored the pinned SDK in private scratch via temporary `sdkmanager` 0.7.2, using proxied package downloads and checked Android archive metadata. Removed that environment including its Python dependencies, SDK, downloads, private npm cache copy, temporary homes, test copies, logs, generated outputs, disposable keys and histories. No persistent installs or dependency changes. Kept the worktree's ignored `node_modules/`, existing shared caches and the verified disposable-signer build 10 APK at `android/build/GC12-42b9ce5/Gym-Coach-TEST-ONLY-0.0.2.apk` (SHA-256 `481fd690b0dcc43e60754fe5fc42fb069a6f65b7836201ec23e8e667f473c318`). Do not distribute it or use it to upgrade a real installation.

## factory · review · 2026-12-21 02:01
head: 42b9ce506978382587ca69f1f87408e5a0b7f3bb
verdict: pass
notes:
- No P0 or P1 findings. One commit on `android/spike` at `ba86e3a`. The branch merges cleanly; reviewed head is `42b9ce5`.
- Staging writes one signed `Gym-Coach-N.apk` and `update-v2.txt`. The client no longer parses a v1 feed or offers the old filename. Host verification still accepts only the signed build-7 v1 seed for the existing history, and a new history only from a signed v2 feed at code 8 or higher. A failed head rename rolls the new directory back when it can. Only a higher code is offered, and Android confirmation remains required.
- Checks passed: `sh android/test/run.sh` (612 updater checks), 3 Android catalog tests, `sh android/test/pair.sh` (builds 8–11, direct and skipped upgrades, signer continuity, damaged history, lock contention and retry), `npm test` (483 unit passed; 412 integration passed, 1 skipped) and `npm run build`. No phone, TalkBack, production-signer, live-update or publication check.
- Build cleanup verified: the build worktree is clean at `42b9ce5`, with no task processes. The retained disposable-signer APK matches the build report, SHA-256 `481fd690b0dcc43e60754fe5fc42fb069a6f65b7836201ec23e8e667f473c318`, 103228 bytes. Do not distribute it or use it to upgrade a real installation.
- Review cleanup verified: removed generated site output, test results and private temporary files. Kept ignored `node_modules` for retesting. The branch contains no disposable files.

## factory · 2026-12-21 08:06

Merged into `android/spike` at `f01a6baa4bc1f3f8716f23f7d82375c95f9ea00d` and verified on origin. Android JVM, catalog and signed pair checks passed; the batch also passed 35 tooling tests, `npm test` (483 unit and 412 integration passed, 1 skipped) and `npm run build`. No Factory tag, linked issues or PRs. Branch retained.
