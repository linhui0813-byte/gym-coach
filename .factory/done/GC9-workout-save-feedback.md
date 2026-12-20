---
branch: factory/GC9-workout-save-feedback
round: 1
---
# My Workouts: confirm automatic saves with Undo and Retry

## factory · 2026-12-19 22:56

Hui wants to know when an exercise change has been saved without interrupting editing or adding a confirmation step. Keep automatic saving in native Android My Workouts.

- After a real change is successfully written to local storage, show **✓ Changes saved** with **Undo** just above the bottom navigation. Include reordering exercises by drag or up/down controls. Use the same feedback for saved workout reordering and any in-place exercise additions or removals that autosave. Never report a save during a drag, on cancellation, on a no-op, or for a draft edit.
- Show one non-blocking message for about 2 seconds, respecting Android accessibility timeouts. Rapid changes update the same message and restart its timer. Keep the list usable and both tabs reachable. Make the message and actions accessible without losing the existing move announcement.
- **Undo** reverses only the latest successful edit, restoring its previous order or contents and persisting the result. An old action must never overwrite a newer edit or affect the wrong workout.
- If saving fails, show **Couldn't save changes** with **Retry** instead of success. Protect the last saved state. Retry the intended change safely, without duplicating it or overwriting later edits. Apply the same failure handling to Undo.

Check rapid edits, Undo, failed writes and Retry, cancellation, no-ops, persistence after reopening, and narrow screens. Preserve explicit Preview saving, protected drafts and the existing whole-workout delete confirmation. This is feedback for autosaved edits, not a new editing flow. Android only on `android/spike`; no website changes or APK release.

## factory · plan · 2026-12-19 23:06

**Behaviour** — Empty and first-run lists stay quiet. On a completed drag or button reorder, show one “✓ Changes saved” / Undo only after the write succeeds. Replace the message and restart the roughly two-second, accessibility-adjusted timeout on each new save. A failed edit or Undo keeps the saved version and offers “Couldn't save changes” / Retry. Cancellation, same-position drops, invalid actions and drafts do not trigger feedback.

**Design** — Coach owns a single short-lived action bound to the exact before/after snapshots. Retry a target state rather than reapplying a relative move. Check action identity, current context and the on-disk snapshot before any write. Publish changes only after atomic replacement. Supersede stale actions, including old timers and double taps; never match by display name. Preserve the current expansion safely. Keep drag and button paths together, retain move announcements and use a non-modal, wrapping bottom row with an accessible action.

**Scope** — Native My Workouts only. Both saved exercise and workout reordering autosave. There are no in-place saved add/remove controls on this base. Do not add any, change Preview, whole-workout confirmation, file format, website, updates or release process.

**Decisions** — This version’s tabs are at the top. Place feedback below the list, immediately above any bottom controls, without moving or overlaying navigation. Undo is one level, not a redo stack. A stale disk state must refresh rather than overwrite. Feedback is transient, not restored after reopening.

**Checking** — Start with failing Android model checks; cover fast successive edits, stale and repeated actions, duplicate names, drag cancellation and no-ops, failed moves/Undo and safe retries, reopened storage and protected drafts. Run repository tests/build and Android JVM/catalog checks. Check Android compilation where available. Verify narrow screens, large text, touch, timing, tabs and TalkBack on a device when available.

## factory · 2026-12-19 23:23

Moved to backlog: the coding sandbox denied creation of the Git worktree index lock on the initial attempt and the required retry. There is no code commit to push or review. The five tested Android changes remain staged locally on `factory/GC9-workout-save-feedback` at base `c2fbc08`, tree `5a3e5dd87ff9c537d63dd498237b097ce8179a9f`. Resume from that worktree once the coder can commit. No permissions changed.

The implementation adds transient save feedback, one-step Undo and safe Retry, including failed Undo. A failing test first reproduced redundant writes for identical workouts. On the staged tree, all Android JVM checks passed including six autosave cases, as did three Android catalog tests. Java sources compiled against Android API 35 with stand-in drawable IDs. The coder's sandbox restricted website integration tests; the manager reran `npm test && npm run build` successfully (483 unit, 409 integration passed, one skipped). No APK packaging, screen inspection, narrow-device, touch or TalkBack checks. No release.

Cleanup: removed disposable site, media, catalogs, coverage, deployment metadata and test results; only ignored locked npm dependencies retained for retesting alongside the staged source. Temporary install-jdk 1.1.0, checksum-verified Corretto 21 and SDK 35 compile inputs were isolated for this run. No permanent installs.

## factory · 2026-12-19 23:34

Resuming GC9 at Hui’s request. The staged five-file Android tree matches the saved test record. Retry through the build manager in this same worktree without changing sandbox or system permissions. The original plan still applies.

## factory · 2026-12-19 23:39

Build complete: `38543f6332b8a8f503fd64686bf1ffb841101d14` on `factory/GC9-workout-save-feedback` against `android/spike` (`c2fbc08`). The build manager committed the exact preserved tree from the existing linked worktree and verified it on the remote. No sandbox permissions were changed. The plan above still applies. One feedback row below My Workouts shows a successful reorder and Undo, or Retry after a failed save or failed Undo. New actions replace stale ones. Unchanged orders stay quiet. Preview saving and delete confirmation remain explicit.

Verification on the committed tree: `npm test && npm run build` passed (483 unit, 409 integration, 1 skipped). Android JVM checks passed (18 Coach, 10 saved workouts, 6 autosave and 595 updater checks). The Android catalog rerun initially lacked Java; all 3 passed with temporary install-jdk 1.1.0 and checksum-verified Corretto 21. No permanent installs. No APK build or release, device UI inspection, narrow-screen, touch or TalkBack verification in this retry.

Build cleanup: no remaining test processes. Isolated this run's generated site, media, catalogs, deployment metadata and test results for disposal with its private test tools and logs. The worktree is clean except for the pre-existing ignored npm dependencies, retained for fixes and retests. Review must verify both cleanups before Ready.

## factory · review · 2026-12-20 10:59
head: 38543f6332b8a8f503fd64686bf1ffb841101d14
verdict: pass
notes:
- No P0 or P1 findings. One commit on `android/spike` at `c2fbc08`. It merges cleanly with `origin/android/spike` at `f343aee`; this review is of the branch head, not a merge commit.
- A successful reorder shows one “✓ Changes saved” with Undo only after the write. A failed move or failed Undo keeps the saved snapshot and offers Retry. Stale, repeated and expired actions cannot overwrite a newer edit or the wrong workout. Draft edits, explicit Preview saving, cancellation, no-ops and delete confirmation stay unchanged.
- Checks passed: 18 Coach cases, 10 saved-workout cases, 6 autosave cases, 595 updater checks, and 3 Android catalog tests (All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6). `npm test` passed 483 unit tests; integration passed 409 and skipped 1. `npm run build` passed. No APK was built, published or installed. Phone, TalkBack, narrow-screen, touch and rotation checks were not run.
- Build cleanup verified: no task processes and no tracked or untracked changes; only ignored `node_modules` retained. Review cleanup removed the generated site, test results and temporary homes. Kept ignored `node_modules` for retesting. The branch contains no disposable files.

## factory · 2026-12-20 11:59
Back to review. On android/spike at f343aeeb735fc341cea8fa3313fb6ee386c73b35, `sh android/test/run.sh` failed: `android/test/ResourceTest.java:163: error: cannot find symbol` for `workouts.matches(original)`. GC9 replaces WorkoutStore.matches with sameContents; the catalog test on the base still calls matches. Merge the updated base and restore the check that the saved workout has not changed.

## factory · review · 2026-12-20 12:47
head: 94ad007160bed43fba40b77bafba0afeae6c83f8
verdict: pass
notes:
- No P0 or P1 findings. Merged android/spike at b142b5f into the branch. Restored the saved-workout check with WorkoutStore.sameContents and the original byte comparison. The shared JVM temp file retry collided with CatalogPolicyTest, so the GC9 snapshot is now saved-workout-retry.
- A successful reorder shows one “✓ Changes saved” with Undo only after the write. A failed move or failed Undo keeps the saved snapshot and offers Retry. Stale, repeated and expired actions cannot overwrite a newer edit or the wrong workout. Draft edits, explicit Preview saving, cancellation, no-ops and delete confirmation stay unchanged.
- sh android/test/run.sh passed: 18 Coach cases, 10 saved-workout cases, 6 autosave cases, 595 updater checks, the catalog resource test including the unchanged workout, and the later catalog policy and sync checks. npm test passed 483 unit tests; integration passed 412 and skipped 1. npm run build passed. No installs. No APK, phone, TalkBack, narrow-screen, touch or rotation checks.
- Build cleanup was recorded by the build run. Review cleanup: task processes finished. Removed generated site output, catalog, logs and disposable test files. Kept the ignored node_modules link for retesting. The branch has no disposable files.

## factory · 2026-12-20 20:33
Merged reviewed head `94ad007160bed43fba40b77bafba0afeae6c83f8` into `android/spike` at `f1afd2abe0c24e44827b64afe7b7bb7f97894b7d` and verified the merge on the remote. No linked issues or PRs to close. No Factory tag; branch retained.
Android JVM checks, including six autosave cases, and all three Android catalog tests passed on this merge.
The final batch passed npm test (483 unit and 412 integration passed, one integration skipped) and npm run build. No phone checks or publication by Factory.
