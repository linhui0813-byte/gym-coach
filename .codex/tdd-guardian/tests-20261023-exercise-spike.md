# Test Matrix: Exercise library and personal workout spike

## WI-1: Exercise derivation and filtering

### Case: Preserve separate source demonstrations and approved fields
- **Category**: success, determinism
- **Lane**: unit
- **Input**: Two published routines with identically named exercises and known source images/cues.
- **Expected output**: Distinct entry IDs; exact source fields and original objects unchanged.
- **Observable side effect**: None.
- **Assertion strategy**: Level 1 deep output equality and original-object equality.
- **Mock boundary**: None — real source objects and derivation.
- **Paired integration test**: Not needed.

### Case: Reject stale classifications and filter across selected groups
- **Category**: guard, boundary, success
- **Lane**: unit
- **Input**: Matching, absent, stale-name, and invalid mapping records; chest/back filters plus text/equipment.
- **Expected output**: Only exact valid mapping is applied; unknowns remain browsable; selected groups use OR and other filters use AND.
- **Observable side effect**: None.
- **Assertion strategy**: Level 1 exact IDs and classifications.
- **Mock boundary**: None.
- **Paired integration test**: Not needed.

## WI-2: Personal plan lifecycle and transfer

### Case: Edit a plan without modifying source content
- **Category**: state, boundary
- **Lane**: unit
- **Input**: Known source references; add duplicates, move at edges, edit targets, remove, reset progress.
- **Expected output**: Valid ordered unique items; blank initial personal targets; explicit target validation; immutable inputs.
- **Observable side effect**: None.
- **Assertion strategy**: Level 1 exact plan values.
- **Mock boundary**: None.
- **Paired integration test**: Not needed.

### Case: Persist plans and reject damaged transfers atomically
- **Category**: success, guard, failure
- **Lane**: unit/jsdom
- **Input**: Real localStorage; valid export, malformed JSON, wrong versions, out-of-range targets, stale refs, failed storage operations.
- **Expected output**: Reloaded plans equal saved plans; invalid import fails before mutation; storage failure returns an actionable message.
- **Observable side effect**: Read back real storage and compare before/after invalid input.
- **Assertion strategy**: Levels 1 and 2; storage failure uses a throwing storage adapter only for the unavailable-browser-storage boundary.
- **Mock boundary**: None for round trips; throwing storage adapter for browser availability failure.
- **Paired integration test**: WI-3 real browser save/reload/export/import QA.

## WI-3: Workspace interactions

### Case: Build, name, save, reopen, and run a mixed session
- **Category**: success, state
- **Lane**: unit/jsdom
- **Input**: Real workspace DOM, fixtures, localStorage, clicks, changes and form submission.
- **Expected output**: Filtered cards, ordered chosen items, user labels, named saved workout, restored targets and progress.
- **Observable side effect**: Rendered DOM and stored JSON.
- **Assertion strategy**: Levels 1 and 2.
- **Mock boundary**: None — real DOM, model, renderer, and storage.
- **Paired integration test**: Not needed.

### Case: Missing media, unsafe text, invalid import, and unavailable storage
- **Category**: failure, guard, boundary
- **Lane**: unit/jsdom
- **Input**: Absent media/cues, literal markup names, malformed imported file, storage failure.
- **Expected output**: Useful placeholders, text-safe output, visible errors, current plan preserved.
- **Observable side effect**: DOM and unchanged saved state.
- **Assertion strategy**: Levels 1 and 2.
- **Mock boundary**: Browser storage failure adapter only.
- **Paired integration test**: Real-browser save/reload and import QA.

### Case: Real build and responsive user journey
- **Category**: success, state
- **Lane**: integration plus Ego Browser manual QA
- **Input**: Production build with current source records at desktop and 390 CSS pixels.
- **Expected output**: Catalog/detail and complete planner flow work, source assets load, no overflow or app console errors.
- **Observable side effect**: Production artifacts, screenshots and QA receipt.
- **Assertion strategy**: Level 3 real build; rendered state and screenshots in Ego Browser.
- **Mock boundary**: None.
- **Paired integration test**: Not needed.
