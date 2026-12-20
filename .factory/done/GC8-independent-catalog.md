---
branch: factory/GC8-independent-catalog
round: 1
---
# Lightweight Android APK and independent catalog updates

## factory · 2026-12-19 21:58

Hui requested independent review of this existing implementation. Review the two requirements together against `android/spike`. The automatic check policy below supersedes any earlier timing policy. This is not approval to ship, publish a catalog, release an APK, deploy the website or decide an ADR.

- Separate the approved exercise illustrations from the application. Preserve the registry, all approval and exclusion rules, and existing APK signing and verification. Compatible exercise additions, edits, retirements and artwork changes must work without an APK release. APK updates stay user-initiated.
- Authenticate a deterministic versioned manifest before trusting it. Bind stable exercise and asset IDs, SHA-256, byte length and immutable locations. Use persistent app-private storage. Compare verified local bytes, deduplicate, check storage, stage and verify downloads, activate atomically, then delete only unreferenced files. Never infer deletion from an error. Preserve the working offline library through failure, termination, low storage, cancellation and retry. Repair missing or damaged files.
- Keep the local catalog immediately usable. Check eligibility asynchronously on cold launch and foreground return only. Persist a rolling deadline from completion: 24 hours on success including no change, 30 minutes after each failure or timeout. Early openings do not postpone it; offline skips do not touch it. No overlapping requests, polling or scheduled wakes. Apply compatible verified updates automatically without disrupting the user. Keep progress, size, cancel and retry accessible.
- Preserve names, IDs, order, selections, both drafts and saved workouts. Use placeholders for removed illustrations and keep retired exercises in place as unavailable. Test optional bridge export, retained 0.0.5 APK import and direct upgrades with neither source. No uninstall or data clearing.
- Acceptance: 98 distinct images minus 3, replace 2, add 5 → reuse 93, download 7, safely reclaim 5, finish with 100. Identical manifests and healthy code-only upgrades require zero illustration bytes. Test interrupted and repeated cycles, offline use, exact time boundaries, concurrent entry and persisted deadlines across restarts. Report actual measurements and limits.

## factory · plan · 2026-12-19 21:58

**Behaviour** — Show the seed or installed catalog immediately. Offer initial setup or recovery when local images are missing. Keep the two-tab design and existing manual APK workflow. Check for compatible catalog changes on eligible entries. Preserve browsing, draft and workout identity independently of the art.

**Design** — Generate signed static snapshots from the approved registry. Distinguish schema, catalog revision and APK version. Store verified image bytes by hash with an atomic active manifest and post-activation collection. Coordinate foreground checks with one in-flight operation and a persistent deadline. Keep workout and draft snapshots separate from the catalog.

**Scope** — Android code, generator, local staging, tests, migration and release guidance, measurement report and ADR draft. No registry edits, new infrastructure, binary patches, production signing, publication or integration.

**Decisions** — Pin artwork to immutable Git commits, keep signed catalog delivery separate from the app feed, and retain an optional bridge and archive-import path. Upgrading Android replaces the old APK, so a skipped bridge without an archive needs first-time downloads. Keep ADR 0033 as an unindexed draft while all three proposal slots are occupied; only Hui decides ADRs.

**Checking** — Review trust and rollback handling, partial downloads, recovery, deduplication, reference cleanup, draft persistence, migration, app-update isolation and UX. Verify Monday 08:00 success → Tuesday 08:00 eligibility, 08:00 failure → 08:30 retry, and 08:00 offline → 08:05 online, including just-before and exact boundaries. Reproduce with `android/README.md` and `android/catalog-verification.md` and run the repository checks.

## factory · 2026-12-19 21:58

Queued the completed local implementation for Ron's independent review. `factory/GC8-independent-catalog` at `7776ece3c48dad0ae12d3de23c6a65397606e3dd` is one commit on `android/spike` at `c2fbc08d951313cea7b2f3dd340ef0e317bccc88`. The 40-file diff matches the tested patch byte for byte. No production branch, content feed, tag or APK release changed.

On this commit: `npm test` passed (483 unit, 412 integration, 1 skipped); `npm run build` passed. `sh android/test/run.sh` passed, including 18 Coach cases, 10 saved-workout cases, 595 updater checks, signed updates and repair, drafts, interrupted operations, A/B/C, separate JVMs and 32 competing openings. All 3 Android catalog tests passed after supplying temporary JDK 21; the first attempt lacked javac. Restored locked npm dependencies offline. Temporary install-jdk 1.1.0 and checksum-verified Corretto 21 only; no permanent installs.

Prior local verification on the identical patch, not repeated during queueing: disposable-key APK pair, Android 15 emulator, migration, 152,160,186-byte baseline vs 99,068-byte lightweight test APK, and seven real PNG payloads totaling 10,810,675 bytes, 93 reused, 5 removed, 100 available, replay zero. See the report for fixtures and limitations. Live catalog delivery, a production-signed upgrade, physical OPPO QA and the ADR decision remain outstanding.

Build cleanup verified: no open worktree handles, no tracked or untracked changes. Removed generated site, media, catalog, test outputs, temporary JDK, logs and isolated test homes. Kept only ignored node_modules for retesting. Original work and evidence are preserved separately. Verify and record both build and review cleanup per `.factory/AGENTS.md` before Ready.

## factory · review · 2026-12-19 22:36
head: 7776ece3c48dad0ae12d3de23c6a65397606e3dd
verdict: pass
notes:
- No P0 or P1 findings. A signed catalog is verified before activation. Failed, cancelled and partial transfers keep the previous snapshot. Identical and code-only updates download no illustration bytes. The measured delta reuses 93, downloads 7, reclaims 5 and finishes with 100. Retired IDs stay in both drafts and saved workouts.
- Checks passed: 18 Coach cases, 10 saved-workout cases, 595 updater checks, signed catalog, deadline, repair and migration checks, and 3 Android catalog tests (All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6). npm run build passed. npm test passed 483 unit tests; integration passed 411 and skipped 1. One unchanged website build-artifact test timed out at 5 seconds here and on origin/android/spike, so it is not caused by this branch. No APK was built, published or installed. Phone, live catalog delivery, production signing and OPPO checks were not run.
- Build cleanup verified: no task processes and no tracked or untracked changes; only ignored node_modules retained. Review cleanup removed the comparison checkout, generated site, catalog, media, deployment metadata and test output. Kept ignored node_modules for retesting. The temporary JDK is removed with the review temporary directory. No shared caches, existing files or releases removed.

## factory · 2026-12-20 08:06
Merged reviewed head 7776ece3c48dad0ae12d3de23c6a65397606e3dd into android/spike at f343aeeb735fc341cea8fa3313fb6ee386c73b35 and verified it on origin. No Factory tag, no linked issues or pull requests, and no branch deletion.

On the merge: Android JVM checks (18 Coach, 10 saved-workout, 595 updater, catalog, drafts, deadlines and recovery), 3 Android catalog tests and 3 Android integration tests passed. npm test passed (483 unit, 412 integration, 1 skipped); npm run build passed. APK release checks are separate.
