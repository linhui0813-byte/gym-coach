# Exercise-only preview verification

TDD Guardian: PASS
Scope: Remove the session builder and equipment-control row from the experimental exercise workspace.
Evidence: 217 unit tests and 395 integration tests passed; the production build passed. After Hui requested a retry, desktop and 390px Ego Browser checks passed in the original preview space.
Changes: Exercise workspace, navigation, responsive card layout, unit tests, and current spike documentation.
Next: Hui tries the refreshed exercise-only preview.

## Completed behavior

The session builder, My workouts navigation, Add to workout buttons, saved-workout UI, import/export controls, and floating session link have been removed. The equipment selector and its Clear filters row are gone. The original video notebook, individual exercise images, source notes, broad muscle filters, and text search remain. The exercise grid fills the page with three desktop columns, two intermediate-width columns, and one phone column. Old #workouts links redirect to #exercises.

The browser no longer imports the plan module or accesses workout storage. The existing plan model remains dormant with its tests. A real-localStorage unit test confirms existing saved bytes remain untouched after mounting and filtering the library.

## Test-first and deterministic verification

The new four-case exercise-only suite initially produced two expected failures against the broader workspace: the builder was still present, and the workouts view had no exercise search. All four passed after implementation. The nine tests for the explicitly removed planner UI were retired; tests for the retained plan model remain.

The configured Guardian unit and integration lanes passed with 217 and 395 tests respectively. Combined coverage is an approximate weighted summary: lines/statements 90.94%, functions 97.43%, branches 85.96%. All configured thresholds passed and the gate state was recorded. Both enforcement switches remain off. The push/e2e lane was not run because no push was requested.

The production JavaScript bundle contains the new exercise-library heading and none of the removed builder/control labels or the workout storage key. No published routine, media registry, routine schema, dependency manifest, accepted ADR, or public deployment was changed.

## Browser state

The existing local server on 127.0.0.1:4179 serves the rebuilt static application. The initial claim of preview space 38 was stopped because Hui controlled it. After Hui explicitly requested `retry`, `takeOverTaskSpace(38)` resumed the same preview and the rebuilt page was reloaded. No alternative browser or replacement space was used.

At 1440 x 1000 CSS pixels, the library showed 83 entries with zero builder, equipment controls, workout navigation, or orphaned actions. Chest plus Back produced 27 entries, and searching `fly` produced five. The browser's fill wrapper lost its detached DOM reference after the search control re-rendered; observation confirmed the correct query/result and retained focus. Normal keyboard input then cleared the query successfully without code changes.

At 390 x 844 CSS pixels, Back plus keyboard search `row` produced six entries. The library, original 12-routine catalog, and routine detail had no horizontal overflow. Desktop catalog/detail also rendered without overflow. Old #workouts navigation resolved to #exercises. The inspected console event batch contained zero runtime exceptions or error-level console/log events.

Updated screenshots are `/tmp/gym-coach-simplified-desktop.png` and `/tmp/gym-coach-simplified-mobile.png`. The server and the original preview remain available for Hui, with control handed back after verification.
