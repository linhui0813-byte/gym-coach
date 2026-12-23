---
branch: factory/GC14-two-leg-45-degree-leg-press
round: 1
---
# Replace the single-leg card with the standard 45-degree leg press

## factory · 2026-12-22 21:35

Hui wants the Android Exercises Library card “Single-leg 45-degree leg press” (the-smart-way-to-train-4-weeks-out-from-olympia-leg-day-lfxhmcofmqw:1:6) replaced by **45-degree leg press**, not a second card.

- Update the name and any instructions for both legs pressing together. Both the thumbnail and full-size illustration must show both feet on the platform of the same 45-degree machine, with both quadriceps highlighted.
- Use the independent catalog update for compatible installations, not an APK change. Check an update over a cached single-leg card: reopen offline and confirm one updated card, matching artwork in both views, and intact saved workouts and drafts.

Keep the original source routine and website unchanged. Follow the illustration review and Hui preview approval rules. No publication or release as part of this build.

## factory · 2026-12-22 22:17

Moved to `backlog/` before an implementation round. The only approved artwork for this ID is single-leg. The illustration workflow needs private duplicate checks, reference records and Grok review evidence under `private-inputs/`, which Factory cannot write. No reviewed two-leg PNG or approval of its exact drawing preview was supplied. The shared registry also rejects the new name for this source ID (`ILLUSTRATION_SOURCE_MISMATCH`). Relabeling the existing drawing or changing the source would be incorrect.

To resume: complete the private one-drawing workflow outside Factory, including review of both feet on the sled and both quadriceps highlighted, then obtain Hui's approval of the exact preview. Requeue with the approved Android-only display entry and image reference. Preserve the existing ID and source binding; use a higher independent catalog revision, not an APK. The current Android feed has no separate instructions field. Verify the real thumbnail and full-size view offline on a compatible installation before publication.

Checks on `android/spike` at `bd1f3e7`: `sh android/test/run.sh` passed. A disposable disk-backed test used the revision 1 payload, all 98 real cached images and test-only keys. A simulated same-ID rename with synthetic replacement bytes reused 97 images, fetched one and removed the old cache file. Offline reopen showed one renamed entry among 98, with the saved workout and both drafts byte-for-byte intact. This tests the update mechanism, not artwork or Android rendering. No device check or full npm test/build. No production inputs, website, routine, APK or feed changed; no code pushed or release made.

Cleanup verified: test processes ended, private probe files, cache copies, throwaway homes and logs removed. Retained the clean build worktree at the base commit for reuse. No installs.

## factory · 2026-12-23 09:12

workflow: exercise-drawing
drawing-state: artwork-accepted

Requeued as the drawing pilot. The exact two-leg drawing was visually checked by Ron and accepted by Hui. Recheck the private binding and reuse that artwork; no new research, redraw or repeated visual call for the unchanged version. This resolves the missing-art prerequisite only. It is not a Factory branch review or publication approval.

Next: the original same-ID, Android-only catalog integration and verification. Respect source validation; do not relabel the single-leg source or weaken the registry. Check both offline views and preserved data. Hold before any unauthorized upload or release. No website change, APK or catalog publication.

## factory · plan · 2026-12-23 10:38

**Behaviour.** Replace just the visible single-leg exercise with 45-degree leg press at its existing ID in the independent Android catalog. Show the bilateral image at both sizes, Legs / Quadriceps, A–Z in lists. Keep revision 1 on old or offline installations until a complete verified higher revision arrives; first setup remains opt-in. Missing, excluded, stale or inconsistent inputs must fail before signing, not silently relabel a card. Other entries, saved workout IDs/order and both drafts stay intact.

**Design.** Build on the normal validated, source-name-bound registry and mandatory blacklist. Apply one narrowly scoped Android-only display substitution *after* validation. Check the exact original source, approved display and new PNG binding, including the canonical path, immutable pin from a separate manager check, and the new name against exclusions and duplicates. Reuse the v1 payload writer and existing signing, revision, cache and atomic activation checks. Require a verified Git blob at its retained commit before real staging. Keep the offline projection testable without putting private artwork in Git.

**Scope.** Android catalog-only tooling, tests and operator instructions. No app changes, website, source routine, shared registry edits, approval changes, APK, real signing, upload or publication. No new instructions field exists on this feed.

**Decisions.** Use explicit, private inputs for this one correction, never autodiscover them or commit them. Preserve the standard APK/seed and normal export. Test the next independent revision against the current snapshot. Real asset hosting and feed publication require separate authority.

**Checking.** Start with failing fixture cases. Check wrong identity, exclusions, pin, changed bytes, version, determinism, A–Z and conserved IDs, and verify untouched export. Run Android catalog and JVM tests and npm test/build. Manager separately verifies exact private art, single download over the cached snapshot, offline readback with both drafts and saved data, thumbnail and full-size bindings. Distinguish actual Android UI checks from JVM tests.

## factory · 2026-12-23 10:38

Built and pushed `4f81418` on `android/spike` base `bd1f3e7` for independent code review. The opt-in catalog path verifies the existing source, exact display and image, asset commits and previous signed snapshot. Only this card changes, at its existing ID; other images retain their URLs. The original routine, registry, website, APK seed and published catalog are unchanged. No new installs. The manager committed the coder’s exact tested files because its sandbox could not write the linked Git index.

Rechecked the existing artwork acceptance privately. A private revision 2 dry run matched the published revision 1 body before substitution, preserved all 98 IDs and produced one 45-degree leg press in All and Legs. With test keys, a bad transfer kept revision 1. Retry reused 97 images, fetched one and removed the old image. A separate offline JVM restored the saved workout and both drafts byte-for-byte. The library row and detail load paths decoded the same approved PNG at different sizes using host test doubles, not Android rendering. No compatible device or emulator was available for a visual check; verify both views there before publication. No private art uploaded, production signing, feed publication, deployment or APK build. Asset hosting and publication require separate authority.

Checks: red then green; Android catalog 11 passed and `sh android/test/run.sh` passed. The coder sandbox blocked local listeners, so the manager reran the full checks on the commit: `npm test && npm run build` passed (483 unit, 412 integration, 1 Grok test skipped). No live Firebase, browser QA or device rollout. Needs independent review of this code head, not another drawing review.

Build cleanup verified: task processes ended; removed private test copies, scratch builds, test keys, cache fixtures, throwaway homes, probes and logs. Only reusable dependencies remain ignored in the clean build worktree. Kept the private originals and required evidence outside Git, and preserved shared caches. No APK created.

## factory · review · 2026-12-23 11:48
head: 4f81418f13f7d17e0a2dfee274080dfab18c668d
verdict: pass
notes:
- Reviewed `4f81418` against `android/spike` at `bd1f3e7`. The branch merges cleanly and changes no protected path. The normal export and APK seed still keep the single-leg source. The bilateral name and image are one opt-in catalog substitution after source validation, at the same ID.
- Android catalog tests passed (11), `sh android/test/run.sh` passed, and `npm test && npm run build` passed (483 unit, 412 integration, 1 skipped). No installs.
- Cleanup verified for both runs. The build worktree was clean aside from reusable dependencies. Review removed generated build, catalog and test output and the temporary dependency link. The branch has no disposable files. No new shared temporary files.
- This is not a device check. Both sizes use the same cached hash in code. Confirm both feet and both quadriceps on a compatible installation before publication. No upload, production signing, APK or catalog publication.

## factory · 2026-12-23 11:59

Merged the reviewed GC14 catalog tooling into `android/spike` at `80ea7bf7dcaeb9a2b42acb14ec94b87d6801ec62` and verified the remote. No tag, linked issues or PRs. Branch retained.

The accepted drawing binding was rechecked. The merged tree passed the Android catalog suite (11), JVM checks and `npm test && npm run build` (483 unit, 412 integration, 1 skipped). A separate full-library dry run used the live revision 1 body and the approved substitution. The leg press sorts second after back extension in the full library, rather than first as in the small fixture. The offline check at its actual position passed: 98 IDs retained, one image fetched, 97 reused, saved order and both drafts preserved.

This Ship covers the Android integration. The live catalog remains separate and requires the offline Android display check before publication. No APK or website change.
