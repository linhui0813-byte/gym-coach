# My Workouts: confirm automatic saves with Undo and Retry

## factory · 2026-12-19 22:56

Hui wants to know when an exercise change has been saved without interrupting editing or adding a confirmation step. Keep automatic saving in native Android My Workouts.

- After a real change is successfully written to local storage, show **✓ Changes saved** with **Undo** just above the bottom navigation. Include reordering exercises by drag or up/down controls. Use the same feedback for saved workout reordering and any in-place exercise additions or removals that autosave. Never report a save during a drag, on cancellation, on a no-op, or for a draft edit.
- Show one non-blocking message for about 2 seconds, respecting Android accessibility timeouts. Rapid changes update the same message and restart its timer. Keep the list usable and both tabs reachable. Make the message and actions accessible without losing the existing move announcement.
- **Undo** reverses only the latest successful edit, restoring its previous order or contents and persisting the result. An old action must never overwrite a newer edit or affect the wrong workout.
- If saving fails, show **Couldn't save changes** with **Retry** instead of success. Protect the last saved state. Retry the intended change safely, without duplicating it or overwriting later edits. Apply the same failure handling to Undo.

Check rapid edits, Undo, failed writes and Retry, cancellation, no-ops, persistence after reopening, and narrow screens. Preserve explicit Preview saving, protected drafts and the existing whole-workout delete confirmation. This is feedback for autosaved edits, not a new editing flow. Android only on `android/spike`; no website changes or APK release.
