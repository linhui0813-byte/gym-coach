---
branch: factory/GC19-catalog-batches
round: 1
---
# Stage reusable batches of approved exercise additions

## factory · 2026-12-24 12:39

Hui approved making catalog-only Ship reusable for future library growth. Stage one cumulative signed Android catalog from the latest verified signed public predecessor and the complete selected set of approved additions, without writing separate generators for each exercise or size. Preserve existing IDs, data and artwork, give a deterministic order and reject stale, partial, conflicting or unapproved substitutions. Prove a 100 → 120 update followed by another batch with automated tests. Keep independent review, exact artwork approval, signer and retained-asset checks. No device or emulator testing for catalog-only work.

Catalog tooling only, targeting android/spike. No new exercise, artwork, app, APK, website change, distribution, or repeat of GC18. Keep private evidence out of Git. This item alone has no content to publish. Use the reviewed path for future eligible batches only under separate Ship authority.


## factory · plan · 2026-12-24 12:41

**Behaviour** — Take a fresh signed predecessor plus a separately pinned complete selection of approved standalone additions. Stage a single next revision, preserving every prior field except A–Z rank. Reject empty, bootstrap, replayed, stale, excess, missing and conflicting inputs; never replace an existing output.

**Design** — A reusable catalog-only command consumes a manager-controlled selection bound to the exact verified public predecessor and each approved ID, display digest, PNG and retained asset commit. Use the signed rows rather than reconstructing from a bundled seed. Validate the whole selection, exclusions and retained files; reuse the existing formatter and FeedTool signer with the exact baseline. No partial batch or feed promotion. Ship rechecks public state just before promotion.

**Scope** — Android catalog tooling, tests and operator instructions only. Preserve all existing paths including GC18, private gate, independent review and distribution boundaries. No app or APK, new drawings, publication or device checks.

**Decisions** — Additive only, no implicit updates or removals. Trust only independent approval pins from the manager, never approvals supplied by an exercise. No new generators per batch. A tooling-only merge has nothing to publish.

**Checking** — Exercise the actual staging CLI with disposable signing and a local retained tree: 100 → 120 → another batch. Compare all IDs, prior fields and new rows against an independent expectation; require reproducible output regardless of input order. Check invalid signatures, stale predecessor, partial input, approval mismatch, conflicts, exclusions, bad assets, limits and retry. Run Android catalog/JVM and repository checks.

## factory · 2026-12-24 13:12

Catalog tooling only. Built `413b0d67b15552075fd26271579a57051b158bbb` on `android/spike` at `df9670f`. The reusable command stages one signed revision against the exact verified predecessor, with a separate manager pin over the entire approved selection, display hashes, images and retained commits. See `android/catalog-batches.md`. Dry-run is not authentication. For future Ship only after review and integration: recheck all private gates, remote bytes and current predecessor. No content, release or APK for this item by itself. Keep GC18's specific delivery separate.

Test-first with synthetic fixtures and a disposable signer: 100 → 120 → 121 conserved all prior fields except rank, checked expected new rows, deterministic signing, replays, invalid signatures, asset and approval mismatches, exclusions, incomplete batches and limits. Android catalog 35 passed; manager verified 38 passed on the clean prospective GC18 + GC19 tree without changing either branch. JVM checks passed. `npm test && npm run build`: 483 unit and 412 integration passed, one existing skip; build passed. Additional Android host tools: 33 passed; two offline APK prerequisites not met (Android SDK environment unavailable, including for the cache-backed rebuild case). No APK, device or emulator testing, live signing or publication. No new dependencies.

Build cleanup verified: no running test processes, disposable keys, repositories, generated outputs, test homes, coverage scratch and logs removed. Clean build tree with only reusable ignored node_modules retained. No outside files found.
