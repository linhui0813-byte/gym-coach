# Select cards, name a workout, and find it in My Workouts

TDD Guardian: PASS
Scope: Card selection, naming dialog, browser-local named workouts, and My Workouts navigation.
Evidence: 224 unit tests and 395 integration tests passed; build and content validation passed; desktop and 390px Ego Browser QA passed.
Changes: Workspace rendering/events, navigation, card/dialog/saved-workout styles, storage error copy, tests, and current spike documentation.
Next: Hui tries the updated local preview; no Git shipping or deployment is authorized.

## Delivered behavior

Each card has a labelled native checkbox and a selected appearance. Clicking its photo/title/body also toggles it; source notes and links act independently. Selection order is retained across search and muscle-group filters, navigation, and reload. A compact Save workout bar opens a native naming dialog. Cancel and Escape preserve the selection and return focus. Empty names fail visibly; editing clears the stale validation message.

A successful storage write creates a new named snapshot, resets the selection, and opens My Workouts at the top of the page with its heading focused. New workouts open expanded; saved workouts can be expanded again after reload. The list retains each original source entry and its images/links. Older saved references and private target values are preserved, with placeholders for unavailable movements. Failed saves retain the dialog/selection and report an error instead of success. Invalid saved storage is not overwritten.

The side builder, equipment selector, target editor, checklist, and import/export controls remain absent. Workouts use the existing version-1 browser format. Published routines, media, schema, dependencies, approval gates, and accepted ADRs remain unchanged. The wider draft ADR is still unaccepted and this remains a branch-only experiment.

## Test-first evidence

Seven new card-flow tests failed before implementation, then passed with the real DOM, storage model, and browser-storage round trips. They cover whole-card/checkbox selection, selection across filters and remount, exact selected order, naming, cancel/Escape, old records, literal names, unavailable references, write failure, and malformed storage. jsdom lacks native dialog methods, so only that platform boundary is shimmed in unit tests and independently exercised in Ego Browser.

Browser testing exposed a stale empty-name error after typing a valid name. Its regression assertion failed before the input handler fix and passed afterward. Existing exercise-browser tests were updated to retain their scope without treating the newly requested My Workouts view as a removed route.

## Final gates

| Lane | Result | Tests | Duration |
|---|---|---|---|
| unit | PASS | 224 passed, 0 failed | 1.823 seconds |
| integration | PASS | 395 passed, 0 failed | 39.024 seconds |

Combined coverage is an approximate weighted summary, not a per-line union: lines/statements 91.11% (90% threshold), functions 97.51% (90%), branches 86.17% (85%). The Guardian gate state was recorded; both enforcement switches remain off. The push/e2e lane was not run because no push was requested. `npm run build`, `npm run content:validate`, and `git diff --check` passed. Content policy remains `unconfirmed`; this is not a content-launch claim.

## Browser verification

Used the existing Ego Browser task space 38 and the static production build at 127.0.0.1:4179. Before testing, the existing application storage value was privately backed up. No other origin, profile storage, cookies, or credentials were read or cleared.

* Desktop: 1440 x 1000 CSS pixels. Selected a chest and a back exercise, filtered to Back and searched row: six visible results, zero visible selected cards, and two selections correctly retained in the save bar.
* Verified whole-card selection, native checkbox Space toggling, independent source notes, and the existing demonstration timestamp link.
* The native dialog focused the name input, trapped keyboard focus, rejected an empty name, cleared its error while typing, and preserved selection after both Escape and Cancel.
* Phone: 390 x 844 CSS pixels. The naming dialog fit the viewport, and saving opened My Workouts with the two exact source references in selection order. The heading received focus and scroll position was zero.
* Saved snapshot persisted across a full reload and its collapsed list could be expanded again. Checked saved-workout images decoded and rendered at desktop and phone sizes.
* Original 12-routine catalog and detail rendered at both widths without horizontal overflow. The inspected console batch contained zero runtime exceptions or error-level console/log events.
* One image-readiness wait initially included descendants of collapsed saved workouts. Inspection showed the expanded workout's images already loaded; restricting the check to expanded details completed successfully. No product change or browser replacement was needed.
* Existing named records were compared unchanged. The exact original storage bytes were restored after removing the temporary QA effects, then the page was fully reloaded to restore the matching in-memory state. The temporary backup file was deleted after parity verification.
* The same preview and server remain open for Hui, with normal desktop sizing and browser control handed back.

Screenshots:

* `/tmp/gym-coach-card-selection-desktop.png`
* `/tmp/gym-coach-card-selection-dialog-desktop.png`
* `/tmp/gym-coach-card-selection-dialog-mobile.png`
* `/tmp/gym-coach-card-selection-saved-desktop.png`
* `/tmp/gym-coach-card-selection-saved-mobile.png`
