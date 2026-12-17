# My Workouts: reorder workouts and exercises, Back to preview and Delete

## factory · 2026-12-17 21:15

Hui requested these changes in the native Android **My Workouts** tab. Match the existing website’s behavior (`src/workout-workspace.js`, reference only) and the layout shown in the screenshots, adapted for a narrow phone. Target `android/spike` only. Keep the two tabs and offline storage; no website changes.

- **Reorder workouts.** Give every saved workout a visible drag handle on the left of its header. Drag the whole workout up or down without changing its contents. Keep the name, exercise count and expand/collapse control.
- **Reorder exercises.** Inside an expanded workout, give every movement its own handle. Drag it to another position within that workout only. Update the numbering immediately. Do not move the parent workout or affect other workouts.
- **Back to preview.** Show this button on each workout header, even when collapsed. Open the existing Exercises Library Preview with an editable copy of that workout’s name and exercises in their current order. As on the web, editing or closing the preview leaves the saved original intact; saving the copy creates a new workout.
- **Delete.** Show a distinct red Delete button beside Back to preview. Ask for confirmation naming the workout. Cancel changes nothing; confirmation removes only that workout. Show the existing empty state after deleting the last one.

Persist both orders and confirmed deletions across restarts. Keep dragging distinct from scrolling, expanding and tapping actions; provide accessible move up/down alternatives. Check both reorder levels after reload, cancelled drags, preview after reordering, and delete/cancel on the correct workout. Verify controls fit on a phone without overlapping or clipping.
