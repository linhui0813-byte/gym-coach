# Back to preview

### WI-preview: Reopen a saved workout in the selection preview

Add Back to preview beside Delete. Replace the active selection with an independent copy of the latest saved workout, preserving its name, order and personal fields. Open the editable preview on the Exercises library route. Preserve saved snapshots; saving uses the existing new-workout flow. Support local and signed-in drafts, unavailable exercises, storage failures, busy operations and stale account-bound controls. Use existing persistence and navigation interfaces; no backend or schema change.

## Test matrix

Law: reopening replaces selection exactly and editing the copy never mutates the original snapshot (S5).

All cases use unit lane, assertion levels 1-4 (rendered preview, persisted state and account state). Real workspace, model, storage and sync controller; only native jsdom dialog methods and network adapter are substituted. Existing Firebase workout-store and google-auth-sync suites cover the real persistence boundary; Ego Browser covers native modal/navigation behavior.

| Case | Category | Spec level | Expected result |
| --- | --- | --- | --- |
| Reopen over unrelated selection, then remove/reorder/add/save | success/state | S5 | Exact copy and name; original remains byte-equivalent; edited save is independent |
| Repeat reopen and remount | determinism | S5 | Exact replacement, no duplicate exercises, draft survives remount |
| Single unavailable exercise | boundary | S2 | Kept as unavailable and removable |
| Saved workout changed/deleted since rendering | guard/state | S3 | Use latest contents, reject deleted target |
| Local storage write failure | failure | S3 | Previous draft retained and error visible |
| Google account draft and guest draft | state | S5 | Replace only current account draft; original and guest state preserved |
| Detached button after account switch | guard | S3 | No prior account data copied |
| Pending reorder/save | guard | S3 | Button disabled and stale click has no effect |

## Matrix challenge before implementation

Do not settle for a navigation callback assertion: simulate its synchronous workspace.show to catch modal closure during routing. Use non-default personal values and reversed exercise order to catch lossy reconstruction. Re-read saved records on click to avoid stale contents. Exercise standalone illustration IDs and unavailable source IDs. Check replacement after reload and original snapshots after editing. Verify responsive actions do not overlap the name, grip, Delete or caret in Ego Browser.
