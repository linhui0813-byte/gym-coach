# Delete saved workouts — 2.2.0

Hui requested a Delete button for saved workouts and approved its demo and deployment on 2026-10-24. Accepted security change: [ADR 0030](../docs/decisions/0030-allow-owner-confirmed-workout-deletion.md). Use project-local TDD Guardian; both enforcement switches stay off.

### WI-1: Owner-only cloud deletion

Write failing real Firebase emulator tests, then add server-acknowledged deletion of one validated ID. Allow authenticated Google owners to delete only their own snapshots. Keep updates, cross-account access, non-Google access and every unrelated path denied. Prove independent-client removal, idempotent retry and preservation of other snapshots.

### WI-2: Sync deletion state

Write controller tests before implementation. Keep the saved card until server acknowledgement, show a deleting state, retain it on failure/timeout, allow retry, reject overlapping operations, and ignore results after an account change. Preserve unfinished selections and legacy local originals.

### WI-3: Confirmation and local deletion

Add a visible Delete button to collapsed and expanded workout cards. Confirmation names the exact workout and explains whether it removes the online or browser-only copy. Cancel/Escape keep the workout. Disable duplicate submissions while deleting, display failures without claiming success, close stale confirmations on account changes, and restore focus. Local deletion rereads current storage and preserves unrelated workouts and the current selection.

### WI-4: Verification and handoff

Run narrow red/green tests, all commit lanes, build/content validation, and Ego Browser desktop/390px QA against isolated emulators. Verify cancel, confirmed deletion, reload, independent-client sync and failure presentation; capture screenshots and inspect errors. Keep production rules/data untouched until deployment approval. Commit the reviewed upgrade on its feature branch, with matching 2.2.0 manifest versions and changelog. Ask Hui for the final deployment decision; record ADR acceptance only when Hui gives it.

Out of scope: undo/trash, editing workouts, deleting source exercises, automatic removal of local import originals, and changing other accounts' data. Hui already confirmed 2.1.0 works on both phone and PC.
