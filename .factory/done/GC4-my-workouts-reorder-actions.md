---
branch: factory/GC4-my-workouts-reorder-actions
round: 1
---
# My Workouts: reorder workouts and exercises, Back to preview and Delete

## factory · 2026-12-17 21:15

Hui requested these changes in the native Android **My Workouts** tab. Match the existing website’s behavior (`src/workout-workspace.js`, reference only) and the layout shown in the screenshots, adapted for a narrow phone. Target `android/spike` only. Keep the two tabs and offline storage; no website changes.

- **Reorder workouts.** Give every saved workout a visible drag handle on the left of its header. Drag the whole workout up or down without changing its contents. Keep the name, exercise count and expand/collapse control.
- **Reorder exercises.** Inside an expanded workout, give every movement its own handle. Drag it to another position within that workout only. Update the numbering immediately. Do not move the parent workout or affect other workouts.
- **Back to preview.** Show this button on each workout header, even when collapsed. Open the existing Exercises Library Preview with an editable copy of that workout’s name and exercises in their current order. As on the web, editing or closing the preview leaves the saved original intact; saving the copy creates a new workout.
- **Delete.** Show a distinct red Delete button beside Back to preview. Ask for confirmation naming the workout. Cancel changes nothing; confirmation removes only that workout. Show the existing empty state after deleting the last one.

Persist both orders and confirmed deletions across restarts. Keep dragging distinct from scrolling, expanding and tapping actions; provide accessible move up/down alternatives. Check both reorder levels after reload, cancelled drags, preview after reordering, and delete/cancel on the correct workout. Verify controls fit on a phone without overlapping or clipping.

## factory · plan · 2026-12-17 21:27

**Behaviour** — In My Workouts, show the existing empty state on first use or after the last deletion. Each saved workout has a left grip, name, count, expand/collapse control, Back to preview and a red Delete button. Expand inline to see numbered movements with their own grips. Drag a header to move the whole workout or a movement to reorder only that workout. Provide named up/down controls at both levels. A valid drop updates the order and numbering; cancel, invalid targets and ordinary scrolling do not edit it. Back to preview opens a copy with the current order and name; Save adds a new workout. Delete names the target and requires confirmation. Errors leave the persisted original intact and explain the problem.

**Design** — Coach owns the saved snapshot, expanded workout and independent draft; the list maps visible rows to the right parent and movement. Capture the specific source and bind actions to the current snapshot, not a possibly recycled row or non-unique name. Use one validated change path for both grips and buttons. Recheck storage before committing a change, reject stale targets and do not publish uncommitted edits. Keep the existing atomic storage and readable empty state. Clear drag state on cancel, navigation and lifecycle changes.

**Scope** — Native Android My Workouts, Preview handoff, local state, tests and phone checks only. Keep the two tabs, existing workout data, offline use, exercise details, illustrations and updater. No migration, site changes, new dependencies or release.

**Decisions** — Expand one workout inline at a time, keeping it open through moves. Use separate wrapping action rows where space is tight. Preserve unknown exercise IDs in saved data; do not silently create a partial copy. Match the web copy-to-draft behavior without linking the original to the draft. A canceled confirmation never deletes anything.

**Checking** — Start with failing Android tests. Cover moves in both directions, invalid and canceled drops, cross-workout isolation, duplicate names, save-copy and close, deletion through empty and reload, stale and failed writes. Run Android JVM, catalog and disposable-key pair tests, npm test and npm run build. Check narrow screens, scrolling, gesture cancellation, TalkBack, rotation and Android Back separately on a device.

## factory · 2026-12-17 21:57

Built bcc5e4223673ff66dbca0d6cc5340c1704ad5979 from android/spike at 3fab23b1db25733f9abc7bdc3ae353da42918800.

My Workouts now expands one workout inline and supports grip dragging and named Move up/down buttons for workouts and their movements. A movement can only be dropped within its own workout. Both orders persist. Back to preview replaces the current Library draft with an independent copy in saved order, with the name prefilled at Save. Saving creates a new workout. A red Delete button asks for confirmation by name and position, including for duplicate names. The existing storage format now reads a valid zero-workout snapshot. Stale changes and unreadable files are not overwritten.

Tests first: reproduced the empty snapshot and collapse failures, then verified the fixes. Android checks passed: 13 Coach and 6 saved workout cases, 595 updater checks, 3 catalog tests, two release-mode APKs signed with disposable test keys only. Includes canceled and invalid drops, long lists, duplicate names, save-copy, delete through empty, save again, reload and write failures. The coding sandbox blocked local servers and Git metadata writes. The manager committed the changes and reran the required checks outside that sandbox: npm test (483 unit and 409 integration passed, 1 skipped), npm run build and all Android checks passed on the pushed tree. Restored pinned packages; no new dependencies or tools. No website changes, release, deployment or phone install.

No visual or phone tests. Check the narrow layout with large text, actual drags, scrolling and cancellation, TalkBack, Android Back and rotation on a device per android/README.md.

Build cleanup verified: no task processes holding the workspace. Removed generated site, catalog and media outputs, test results, throwaway test homes and test scratch. Retained the build worktree, ignored node_modules and local TDD receipt for retesting. Shared caches, existing tools and releases untouched. No final cleanup before verified Ship.

## factory · review · 2026-12-17 22:15
head: bcc5e4223673ff66dbca0d6cc5340c1704ad5979
verdict: pass
notes:
- Reviewed bcc5e42 against origin/android/spike at 3fab23b1db25733f9abc7bdc3ae353da42918800. Android-only; no website, never-path, or main changes. Merges cleanly. The build worktree was idle and was not edited.
- Checks passed: npm test (483 unit, 409 integration, 1 skipped) and npm run build. Android: run.sh (13 Coach, 6 saved workout, 595 updater), catalog tests (3; All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6), and pair.sh with disposable TEST keys only. No APK installed or published.
- Build cleanup verified: the build worktree is at this head and keeps only ignored dependencies and its local TDD receipt. No task processes. Review cleanup verified: generated site output, catalog output, media output, wrangler files and test results were removed. Ignored review dependencies remain for retesting. The branch was not edited.
- Not checked on a phone: narrow layout, real drag gestures, scrolling and cancellation, TalkBack, rotation and Android Back.

## factory · 2026-12-17 22:46

Merged bcc5e4223673ff66dbca0d6cc5340c1704ad5979 into android/spike at aaed612d41b79b7913c7467cdcc5d42136dd9123 and pushed. No linked issues or PRs to close. Branch retained; no tag, APK publication or install.

Android checks passed on the merge (13 Coach, 6 saved workout, 595 updater, 3 catalog tests and paired builds with disposable keys). After timeouts and a build timing warning on the first run, the unchanged tree passed npm test (483 unit, 409 integration, 1 skipped) and npm run build. Phone checks remain open.
