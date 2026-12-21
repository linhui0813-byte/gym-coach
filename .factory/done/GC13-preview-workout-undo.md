---
branch: factory/GC13-preview-workout-undo
round: 1
---
# Undo removals and reordering in Preview Workout

## factory · 2026-12-20 21:56

Hui wants the same Undo interaction as My Workouts (GC9) for two edits to the Android Preview Workout draft:

- **Exercise removed · Undo** after removing or deselecting an exercise, even the last one. Keep Undo available when Preview becomes empty and restore the exercise at its original position.
- **Order changed · Undo** after a reorder. Undo restores the previous order.

Keep saving explicit. No “Changes saved” message, Clear button or “Preview cleared” message. Undo must not overwrite later edits or change a saved workout. Cover both actions and the last-exercise case in tests.

## factory · plan · 2026-12-21 02:02

**Behaviour** — Removing an exercise in Preview or unchecking it in the Library shows “Exercise removed” with Undo. Undo puts it back in the same position. Keep the existing last-removal return to the filtered Library but leave Undo visible there, independent of the empty selection footer. Undo a last Preview removal back into Preview; a Library deselection stays in the Library. A completed drag or button move shows “Order changed” with Undo to restore the previous order. First run, additions, cancelled or invalid moves and explicit Save do not show draft success messages.

**Design** — Coach owns one short-lived, single-use draft action, bound to the actual edit, never a saved-workout write. Capture the previous ordered selection and originating view. Replace or invalidate on later edits, draft replacement, navigation, naming, save and pause. Ignore stale taps and timeouts even if the same order recurs. Preserve names, the other draft and saved records. Use the existing draft backup and error handling after Undo. Reuse the GC9 feedback bar, timeout, and accessibility behavior without changing saved Undo/Retry. Refresh the right adapter and controls after Undo, including the last-item transition.

**Scope** — Android draft behavior, UI, regression tests and phone checklist only. No new Clear action, “Preview cleared” or draft “Changes saved” message. No changes to storage formats, website, catalog, release tooling or publishing.

**Decisions** — Offer only Undo for the latest effective edit, not a stack or redo. Preserve the existing last-item navigation and keep Save unavailable at zero. The feedback is transient; persist only the resulting draft, not the action.

**Checking** — Begin with a failing Android test. Verify exact order for removals, both last-item paths and moves, no-ops, replacement, repeated/stale clicks and expiry, draft recovery and saved-workout isolation. Run the Android JVM and catalog suites, check Android UI compilation when possible, and run npm test and npm run build. On a phone check the empty-selection bar, drag, buttons, timing, narrow layout, TalkBack and explicit Save.

## factory · 2026-12-21 02:17

Built and pushed `5d94133` from `android/spike` at `ba86e3a`. Preview removals and Library deselections show **Exercise removed · Undo**. Undo restores the exercise in its original position, including the last exercise when the selection footer disappears. Reordering shows **Order changed · Undo**. The shared bar uses the My Workouts timeout and accessibility settings. Only the latest edit can be undone. Navigating away, naming, saving or pausing dismisses it. Undo backs up the updated draft, not a saved workout. Saving remains explicit.

Four regression checks failed before implementation and passed afterward. The coding sandbox blocked local test servers, Chrome and the Git index. The manager verified the five file hashes, committed those edits and reran the checks with loopback enabled and external network access denied. A source archive lacked the pinned Git catalog tree, so final verification used an isolated checkout of the commit with local Git history. `sh android/test/run.sh` passed (22 Coach, 10 saved workout, 6 autosave and 615 updater checks, plus draft, resource and sync checks). All 3 Android catalog tests passed. Android Java sources compiled against the verified API 35 revision 2 jar using temporary drawable IDs, not a packaged APK. `npm test && npm run build` passed: 483 unit and 412 integration tests passed, 1 integration test skipped. No full coverage gate, APK build, device UI inspection, TalkBack or touch checks. Check Undo after the last removal, rapid moves, narrow layout and explicit Save on a phone.

Build cleanup verified. No remaining task processes or open task files. Removed the private temporary directory, including test copies, fixture files, logs, throwaway homes, generated site output and the temporary Android platform archive and compile files. Retained only ignored `node_modules/` in the clean worktree for retesting. Used the pinned npm packages offline and fetched the pinned platform through the proxy. No unpinned installs or dependency changes. No release or deployment.

## factory · review · 2026-12-21 02:40
head: 5d9413312fcf828589eadfc6e9c9e38f5b9c8e5d
verdict: pass
notes:
- Review cleanup verified. Removed the review run's private temporary files, including the downloaded platform source, throwaway npm cache, generated site output, and test scratch. Retained only ignored node_modules/ in the review worktree for retesting. No unpinned installs. No disposable files on the branch.
- Android UI sources were not compiled: this machine has no Android SDK platform 35. Phone checks for the empty-selection bar, drag, narrow layout, TalkBack, and explicit Save were not run.

## factory · 2026-12-21 08:06

Merged into `android/spike` at `bd1f3e7fbb3bb34ae43774e5e2dbf0a3c3134bd5` and verified on origin. Android JVM, catalog and signed pair checks passed; the batch also passed 35 tooling tests, `npm test` (483 unit and 412 integration passed, 1 skipped) and `npm run build`. No Factory tag, linked issues or PRs. Branch retained.
