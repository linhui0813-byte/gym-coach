---
branch: factory/GC3-library-region-preview
round: 1
---
# Exercises Library: Body region filter and Preview

## factory · 2026-12-17 18:28

Hui requested both features in the native Android Exercises Library. Use the existing web library as the visual and behavioral reference, adapted to a phone. Keep the two tabs and offline use. Target `android/spike` only; no website changes.

**Body region.** Above the exercise cards, show a single-select row of chips under “Body region”: All (default), Back, Chest, Shoulders, Arms, Legs, Core, Glutes. Highlight the active chip. Show the count for each region from the bundled library using the same classification as the web library, not hard-coded screenshot counts. Keep every chip reachable on a narrow screen. Switching regions filters the cards only; All restores the full list. Never clear or reorder selected exercises when filtering.

**Preview.** Add Preview beside Save workout in the selection bar. Show the total selected across all regions. Open a “Selected exercises” view with the count, names and illustrations in selection order, including choices hidden by the current filter. Allow enlarging an illustration, dragging a grip to reorder (with accessible move up/down alternatives), and Deselect on each row. Keep counts, order and library selection in sync. Close or Android Back returns to the filtered library with edits intact, without saving. Save workout from Preview uses the existing naming and save flow, preserving the displayed order in My Workouts. No preview or save of an empty selection, including after removing the last item.

Check region counts and filtering, cross-region selection, preview reorder and deselection, close and reopen, last-item removal, and saved workout order after reload. Reference behavior: `src/illustration-library.js` and `src/workout-workspace.js` (read-only).

## factory · plan · 2026-12-17 18:56

**Behaviour** — Open the offline library on All. Show scrollable Body region chips with counts computed from bundled primary groups. Filter the A–Z cards, not the draft. Keep selections across regions and show the full count beside Preview and Save workout. Preview shows the ordered selection with expandable pictures, grip dragging, accessible move controls and Deselect. Close or Back restores the filtered library and position without saving; removing the last item returns there with both actions disabled. Save uses the existing name dialog and writes the displayed order. Cancellation or a failed write keeps the draft. Distinguish an empty region from an unavailable catalog; keep existing workouts readable.

**Scope** — Android UI, local state and tests only. Keep two tabs, existing assets, update path and workout format. No website or content changes, extra dependencies, release, or data migration.

**Decisions** — Use the web library’s primary classification, not the highlighted muscles. Keep unclassified entries in All only. Use one ordered selection by stable exercise ID; editing Preview changes that selection immediately without changing browsing order. Keep the active region and draft on activity recreation.

**Checking** — Test chip membership, counts and ordering against the packaged catalog and web groups, cross-region edits, reorder boundaries, close/reopen, last removal and saved order after reload. Run the Android state, catalog and disposable-key APK pair checks plus repository tests and build. Check narrow-screen reach, gesture and accessibility behavior, enlargement, Back and rotation on a phone separately.

## factory · 2026-12-17 19:19

Built 463b536cc7c5319f306b2d99b37a00f3ab2ca7c2 from android/spike at 9faa5ad. Body region filters the bundled library without changing selections. Preview supports enlargement, drag reordering with edge scrolling, named Move up/down controls and Deselect. Back and Close retain edits and return to the filter. Saving preserves the displayed order. No change to website source, workout storage, release settings or dependencies.

Tests first: exercised filtering, selection editing, empty states, restoration and saving through a reload. Android checks passed: 11 workout/library cases, 595 updater checks, 3 catalog tests and two release-mode builds using disposable test keys only. Android and web chip counts and ordered IDs agree: All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6. The sandbox restricted local servers and browser tests; the unchanged repository checks passed outside it: npm test (483 unit and 409 integration passed, 1 skipped) and npm run build. Used existing tools and restored pinned packages; no new installs.

No device install or visual check. Narrow screens, actual drag gestures, TalkBack, rotation and Android Back still need phone checks per android/README.md. No production signing, release or deployment.

Build cleanup verified: task processes finished. Removed disposable test homes, test logs, generated website assets, reports and scratch files. Only ignored node_modules remains for retests; kept the build worktree, existing tools, evidence and shared caches. No final cleanup before verified Ship.

## factory · review · 2026-12-17 19:36
head: 463b536cc7c5319f306b2d99b37a00f3ab2ca7c2
verdict: pass
notes:
- [P3] android/src/CoachActivity.java:191: tapping another region chip while the name dialog is open does not change the region, but resets the library scroll and redraws the list.
- Reviewed 463b536 against origin/android/spike at 9faa5ad. Android-only; no website, never-path, or main changes. Merges cleanly.
- Checks passed: npm test (483 unit, 409 integration, 1 skipped) and npm run build. Android: run.sh (11 workout/library, 595 updater), catalog tests (3; All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6), and pair.sh with disposable TEST keys only. No APK installed or published.
- Build cleanup verified: the build worktree is at this head and keeps only ignored dependencies. Review cleanup verified: generated site output, catalog output, wrangler files and test results were removed. Ignored review dependencies remain for retesting. The branch was not edited.
- Not checked on a phone: narrow-screen chip reach, real drag gestures, TalkBack, rotation and Android Back.

## factory · 2026-12-17 19:50
Merged reviewed head 463b536cc7c5319f306b2d99b37a00f3ab2ca7c2 into android/spike at 3fab23b1db25733f9abc7bdc3ae353da42918800. Verified the push on GitHub. No linked issues or pull requests to close. Branch retained. No tag, signed release for distribution, website deployment or phone install in this ship.

The merged tree matches the reviewed code. Passed: 11 Android workout/library cases, 595 updater checks, 3 catalog tests (all 98 exercises and all eight filters match), two disposable-key APK builds and update checks, npm test (483 unit, 409 integration passed, 1 skipped) and npm run build. No new tools or dependencies. The P3 scroll note and phone checks from review remain open.
