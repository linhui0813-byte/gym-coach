# TDD Plan: Select exercise cards and save a named workout

## WI-1: Card selection, naming dialog, and My Workouts

Acceptance criteria:
- [x] Clicking a card or its labelled checkbox toggles selection; source notes/links remain independent. Selected cards are visibly marked and keyboard selectable.
- [x] Selection persists across muscle/search filters. A compact Save workout action shows the selected count; there is no side panel or equipment selector.
- [x] Save workout opens a native naming dialog. Cancel/Escape keeps the selection. Empty names fail visibly without saving.
- [x] A successful save persists a new named workout with the selected exercise identities/order, closes the dialog, and opens My Workouts. Selection resets after successful saving only.
- [x] My Workouts lists and expands named workouts, retaining source images/links and handling unavailable exercise references.
- [x] Browser reload restores saved workouts; existing version-1 saved data is preserved. Storage errors do not report success, erase prior bytes, or discard the current selection.
- [x] Desktop/390px Ego Browser checks verify selection, cancellation, saving, reload, original catalog/detail, console state, and the naming dialog. Return the refreshed preview to Hui.

## Test matrix

### Case: Select through cards and checkboxes, then filter
- Category: success/state/boundary; lane: unit/jsdom.
- Input: two source entries with distinct broad groups, card clicks, checkbox changes, and text/group filters.
- Expected: each entry toggles exactly once, selected IDs remain ordered and unique, count stays correct when a selected card is filtered out.
- Observable effect: checkbox/card state and draft storage.
- Assertion: levels 1 and 2; real DOM, model, and storage. No mocks.

### Case: Name, cancel, validate, and persist
- Category: state/guard/failure; lane: unit/jsdom.
- Input: a selected pair, naming form, empty/valid names, cancellation, existing saved state, denied storage.
- Expected: cancel/invalid names retain the selection, a valid save appears after remount, and failed persistence leaves the dialog/selection and existing saved data intact.
- Observable effect: real stored JSON and rendered My Workouts content.
- Assertion: levels 1 and 2. A throwing storage adapter represents unavailable browser storage; paired with real-storage round trips and Ego Browser save/reload QA.

### Case: Read saved workouts without changing source evidence
- Category: success/guard; lane: unit/jsdom and existing integration lanes.
- Input: new and older saved references, source cues/images, literal markup names.
- Expected: ordered source-attributed exercise entries; unavailable references show a placeholder; original records and old saved targets remain unchanged.
- Assertion: levels 1–3; no internal mocks.

## Boundaries

Keep static runtime, existing version-1 browser storage, source records, media, and review gates. No backend, sync, equipment filter, side builder, source content edit, Git shipping, or deployment. The existing broader ADR draft remains unaccepted; this is a branch-only UI experiment.
