---
branch: factory/GC18-combined-catalog
round: 1
---
# Stage both approved Back exercises in one catalog update

## factory · 2026-12-24 10:16

Catalog only — no APK. Hui asked to fix the publishing blocker for the already integrated GC16 and GC17. Generate one cumulative Android catalog from the pinned live revision 2, preserving all 98 exercises and the bilateral leg press correction. Add Hammer Strength Row and Scissor-Style Lat Pulldown exactly once, with both approved images and correct A–Z order. Reject partial, stale or conflicting input. Keep existing approvals, source verification, retained assets and signer checks intact. Prove the upgrade and failure cases with automated tests.

This is staging tooling, not a new drawing or a repeat Ship of GC16/GC17. Keep private inputs out of Git. No app changes, web changes, installation or publication during build or review. For the separate scheduled catalog pass only, recheck the two original approvals, device checks and live predecessor before publication. Never classify this as an APK change.

## factory · plan · 2026-12-24 10:17

**Behaviour** — From the exact published revision 2 and two verified additions, produce one higher catalog revision. Reject missing, conflicting or stale inputs without a partial catalog or overwrite.

**Design** — Reconstruct one pinned predecessor. Reuse the individual validators and check cross-card collisions before one final sort. Require both retained blobs and the existing FeedTool for authenticated staging.

**Scope** — Android catalog only, no APK, seed, website, app code, new drawing or approval changes.

**Decisions** — One explicit combined mode with two independent sets of entries, pins, images and commit references. Keep individual commands for their original cases, not sequential publication.

**Checking** — Test the actual staging command first, then compare all prior fields except rank, the two additions, ID set, sort and output on repeat. Check collisions, missing or changed inputs, predecessor and retained-file failures and overwrite rejection. Keep device gates for publication.

## factory · 2026-12-24 10:28

Catalog only — no APK. Built `15f80e6310d8c90a7ed0570509f13a738ae3ef20` from `android/spike` at `df9670f`. Added `--combined-back`, the unsigned projection, operator notes and regression tests. The old CLI rejected the combined case; the new one passed with a disposable signer. Android catalog 29 passed, JVM tests passed, npm test 483 unit and 412 integration passed, one existing skip, build passed. A verification archive lacked Git history; unchanged checks passed in a full local Git checkout. No new dependencies.

The manager rechecked both existing approvals and verified two identical unsigned dry runs against the live revision 2. All 98 entries matched apart from rank, both approved additions appeared once in Back and All, and revision 3 contained 100 unique IDs. Placeholder URL commits for dry runs only; no production signing, hosting or publication. No connected device, so visual and offline device checks remain outstanding.

For the scheduled catalog pass, treat this as one cumulative GC16 + GC17 deliverable, not an app release. Do not repeat their merges. Recheck both original private gates and the exact predecessor, device checks, hosting and signatures under the existing release procedure. Do not publish either single-card snapshot as a substitute. No APK.

Build cleanup verified: disposable fixtures, test credentials, verification checkouts, scratch homes, caches and logs removed; no running task processes or outside files found. Only reusable node_modules retained in the clean build worktree. No private evidence in Git.

## factory · review · 2026-12-24 11:04
head: 15f80e6310d8c90a7ed0570509f13a738ae3ef20
verdict: pass
notes:
- Catalog-only staging on `android/spike`. No app, website, APK, or publication change. One pinned revision 2 body produces both approved Back cards, preserves the other 98 rows except rank, and rejects partial, stale, conflicting, or unsigned input. Retained-blob and FeedTool signer checks remain on the staging command.
- Android catalog tests passed (29, including combined projection and signed staging). JVM checks passed. Android catalog integration tests passed. `npm run build` passed.
- The combined `npm test` run exited 1 because unrelated website capture and preview tests timed out under load. They do not import this change. The non-timeout build-artifact failure passed on rerun, and the illustration publication check passed in isolation. Not a defect in this branch.
- APK toolchain preflight and the pair check were not run: the Android SDK is not installed. This item does not change APK packaging. No APK was built, published, or installed.
- Cleanup: the build report already verified its cleanup. Review found no tracked disposable files and no remaining task processes. Generated review outputs and temporary homes were removed; `node_modules` was retained for retesting. No private evidence was added to Git.

## factory · 2026-12-24 13:50

Merged the reviewed GC18 catalog tooling into `android/spike` at `2bc1046be9ee8b73f37f5f5ea19a476c97bd5e1f` and verified the remote. No tag or linked issues or PRs. Branch retained. GC16 and GC17 were not re-merged.

On the merged commit, all 29 Android catalog tests, the JVM suite and all three Android integration tests passed. Repository checks passed: 483 unit and 412 integration tests, one existing skip, and the build. Both approvals and the signed revision 2 predecessor were rechecked. The unsigned comparison preserved all 98 entries except rank and added the two Back cards once each. Signed catalog publication is separate from Factory. No APK; device and emulator tests skipped under the catalog-only policy.
