# Exercise library 2.0.0

Branch: `spike/exercise-workout-builder`.

## Scope

Browse individual source demonstrations using seven broad primary groups, combine groups, and search. Select cards, click **Save workout**, name the selection in a dialog, and find it under **My Workouts**. The side builder and equipment selector remain removed. Cards retain their source demonstrations and notes.

The original video notebook stays at the root URL and `#videos`. Open `#exercises` for the library or `#workouts` for named workouts. The header connects all three views. The default landing route remains the video notebook.

## Run locally

Run `npm run dev`, open the reported local address, and select **Exercises**. For a built preview, run `npm run build` and serve `dist/client/` using a static HTTP server.

## Data and operation

* The existing catalog supplies exercise identity, exact name, aliases, source authority, cues, original targets, demonstration links, and approved images.
* `src/exercise-classifications.json` supplies separate editorial browsing labels. Entries bind routine ID, block order, exercise order, and the exact published name. The file lives within the renderer input directory so isolated preview copies and existing input hashes include it automatically.
* The initial audit covers 83 source entries: Chest 14, Back 13, Shoulders 18, Arms 27, Core 1, Legs 10. No entry is assigned primarily to Glutes in this first classification. This does not describe secondary muscle involvement. Three entries leave equipment unspecified.
* Unknown or stale mappings appear as Unclassified. Demonstrations with similar names stay separate. Source routines and approved image bytes are unchanged.
* Each exercise card has a labelled checkbox and can also be selected by clicking its image, title, or body. Source-note controls and links remain independent.
* Selections persist across filters and reloads. A compact action bar shows the selected count and opens the naming dialog. Cancelling or pressing Escape keeps the selection.
* A valid name and a successful browser-storage write create a new named workout, reset the selection, and open My Workouts. A failed save leaves the dialog and selection available and reports the error.
* My Workouts displays expandable named selections with the original source entries in selection order. Missing references remain visible as unavailable movements.
* Storage continues to use the existing version-1 `gym-coach.workouts.v1` format, preserving older named records and their personal values. New selected entries have blank personal targets. Loading damaged storage does not overwrite its bytes. Workouts stay in this browser; there is no automatic device synchronization.
* The exercise view has no side builder, equipment selector, per-exercise target editor, checklist, or import/export controls.

## Architecture status

Hui approved the working card-selection flow as version 2.0.0 and requested merging its branch. That implemented choice is recorded retrospectively in [accepted ADR 0028](../docs/decisions/0028-build-personal-workouts-from-source-exercises.md). The three previously pending ADRs retain their statuses. Local commit and merge are authorized; pushing `main` and public deployment still require the repository's separate confirmation.

## Verification

Earlier receipts record the initial broader spike and its simplification. The current flow is tracked in `.codex/tdd-guardian/plan-20261023-card-selection.md` and the [card-selection verification receipt](../.codex/tdd-guardian/verification-20261023-card-selection.md).

Deferred: target editing, checklists, import/export, equipment filtering, canonical movement grouping, secondary muscle filters, favorites, weight history, automatic programming, accounts/sync, new content, source review, and media capture.
