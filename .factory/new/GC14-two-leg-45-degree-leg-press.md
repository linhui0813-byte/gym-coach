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
