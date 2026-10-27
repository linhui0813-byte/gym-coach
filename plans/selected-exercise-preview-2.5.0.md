# Selected exercise preview — 2.5.0

## Scope

Add a Preview action to the exercise selection bar and a native modal showing
the complete selection in its current order, including exercises hidden by
search or filters. Each row shows its existing image, name and source context,
with a Deselect action. Changes apply immediately to the existing draft.
This is a local interface change within the existing workout contract.

### WI-1: Preview and deselect selected exercises

Acceptance criteria:

* Preview is disabled for an empty selection and while account operations run.
* Previewing or closing never changes the draft or saved workouts.
* Deselect removes exactly the named exercise, preserves remaining order and
  item values, updates visible cards and counts, and uses existing persistence.
* The final removal shows an empty state and disables Save workout.
* Close and Escape return keyboard focus; removal focuses the next available
  action. Save workout opens the existing naming dialog with the remaining draft.
* Navigation, destruction and account switches close stale previews.
* Missing or failed images and source text are handled safely.
* The selection bar and modal fit desktop and 390 CSS-pixel screens.

## Test matrix

Law: preview is read-only; deselection is a monotonic removal that preserves
the relative order and values of every remaining item and all saved workouts.
All unit cases use observable DOM output and real localStorage (assertion
levels 1, 2 and 4). The native dialog API is supplied by jsdom only; its real
focus, keyboard and layout boundary is covered in the named Ego Browser QA.

| Case | Category | Spec | Lane | Input and expected observable result |
| --- | --- | --- | --- | --- |
| Empty and single selection | boundary | S2 | unit | Zero disables Preview; one renders its name, image and source |
| Filtered selection | success | S5 | unit | Reverse selection order plus search hiding a selected card still previews all selected IDs in that order; opening and closing preserves stored bytes |
| Deselect middle/hidden row | state/property | S5 | unit | Remove selected IDs in different orders; draft, count, visible checks and preview agree, all other item values and saved records remain equal |
| Remove final exercise | boundary | S2 | unit | Empty message, no rows, disabled Save and Preview, focus on Close |
| Close and Escape | state | S5 | unit | Dialog closes, focus returns, draft bytes stay unchanged |
| Save from preview | success | S1 | unit | Existing name dialog saves only the remaining selection |
| Navigation and destroy | guard | S3 | unit | Open preview closes before leaving the workspace |
| Account update and switch | guard/state | S5 | unit | Same-account draft removal updates preview; account switch closes it |
| Busy account | guard | S3 | unit | Saving disables deselection; no draft changes |
| Missing/broken images, unsafe text | failure | S3 | unit | Placeholder and literal text, no executable markup |
| Storage failure | failure | S3 | unit | Draft remains editable in memory and existing storage warning appears |
| Desktop/mobile interactions | real boundary | S5 | Ego Browser | Production build: select, preview, deselect, empty, save, Escape, focus, image readiness, no overflow or console errors; screenshots at desktop and 390 pixels |

## Specification challenge before implementation

Counting visible cards alone misses hidden selections; compare the preview and
persisted draft IDs instead. Test distinct items with retained custom values
and an existing saved workout so a reset or save mutation cannot pass. Cover
removing the middle and final row, account changes, and a failed thumbnail.
Check real native modal focus and mobile overflow in Ego Browser because jsdom
cannot establish those behaviors. No new network or storage boundary is added.

## Delivery

Work in the isolated feature worktree. Version package and lockfile as 2.5.0,
record the change in CHANGELOG.md, run the configured commit lanes, build and
validate content, then complete Ego Browser QA. No main push or deployment is
included in the implementation request.

## Verification completed

### Release authorization and WI-5: Retired exercise references

On 2026-10-27 Hui approved the complete preview and requested deployment. This
authorizes the Git commit and production release of the reviewed 2.5.0 feature.

Release review reproduced a failure when an older account draft references a
removed public exercise. The preview must keep that private draft item readable
as Exercise unavailable, omit image enlargement, and allow deselection without
changing the remaining item values or browser-only saved workouts. New unit
case: account draft with one current and one retired ID; opening failed before
the fix. This is an S3 guard and S5 removal invariant within ADR 0028's existing
unavailable-reference behavior, with no data migration or new external write.

Run all configured push lanes, the build and content validation, audit the
commit allowlist, and verify Cloudflare's exact deployed commit plus the live
Exercises and Video notes pages at desktop and 390 pixels. Keep the primary
checkout and its concurrent edits untouched.

WI-5: DONE. The failing retired-reference test passed after the guard/fallback
fix, with SEPARATION-HELD. The release push gate passed 436 unit, 397 integration,
36 Firebase and 15 Playwright tests (884 total). Build, content validation and
version synchronization passed. See the committed release verification record
for commands and the post-push evidence destination.

### WI-2: Reorder exercises inside the selection preview

Hui additionally requested dragging in the preview. Extend the existing reorder
controls to the draft selection. This stays within the personal-workout and
ordering decisions in ADRs 0028 and 0031, using the same stored item sequence.

Acceptance criteria:

* Mouse and touch dragging work from an explicit grip; clicking the grip offers
  Move up/Move down, and arrow keys provide the same ordering.
* Committed ordering preserves the draft name, every exercise and its values,
  the selection count, and all previously saved workouts. Closing/reopening,
  browser recovery, and the subsequent save retain the new sequence.
* Only the preview list scrolls during dragging. The dragged card remains visible
  above the native modal; long lists can scroll while a pointer rests at an edge.
* Canceled drags, closing, navigation, account changes and changed account drafts
  remove temporary cards/listeners and cannot apply a late drop.
* Busy account operations disable reordering. Deselect and Save are disabled
  during a drag, then recover. One-item and list-end controls are disabled.
* A failed recovery write leaves the edited draft visible with a clear warning,
  matching the existing selection-edit behavior; saved workouts remain intact.

Law: a committed reorder is a permutation of the exact draft items; cancellation
is read-only. All unit checks assert DOM output and real localStorage state
(levels 1, 2 and 4). Pointer geometry uses a jsdom layout substitute; real mouse,
touch, modal stacking, scrolling and responsive layout are checked in Ego Browser.
Account tests reuse the network-boundary adapter paired with the real
`tests/firebase/google-auth-sync.test.js` controller tests.

| Case | Category | Spec | Lane | Expected result |
| --- | --- | --- | --- | --- |
| Keyboard and repeated moves | state/property | S5 | unit | Exact item permutation, stable values/name/count/saved records, correct focus, recovery after remount |
| Move buttons and single row | boundary | S2 | unit | First Up/last Down/single grip disabled; Deselect updates controls |
| Mouse/touch drop | success/property | S5 | unit | Exact new sequence; ghost belongs to dialog and disappears on completion |
| Scrolling | state | S5 | unit | Preview scroll position advances; outer viewport stays fixed |
| Cancel/close/navigation/destroy | guard/property | S5 | unit | Original sequence and bytes; no ghost or late mutation |
| Account changes and busy saves | guard | S3 | unit | Cancel stale drag; disabled controls; no cross-account draft write |
| Recovery write failure | failure | S3 | unit | New in-memory order and warning; stored bytes and saved records untouched |
| Save reordered selection | success | S5 | unit | Saved workout uses exact remaining preview order |
| Desktop and mobile drag | real boundary | S5 | Ego Browser | Real pointer/touch moves, inner scroll, visible floating card, cancel, focus and save at 1280 and 390 pixels |

Specification challenge: a DOM-only reorder must fail persistence assertions;
sorting IDs must fail exact custom-value assertions; moving the page rather
than the modal must fail scrolling assertions; a body-mounted floating card
must fail the dialog-ownership check; a late drop after cancellation must be a
no-op. Existing saved-workout ordering must keep passing its regression tests.

This extends the unreleased 2.5.0 feature. No new data format, dependency,
Firestore operation, architecture boundary, Git shipping or deployment is added.

### WI-3: Enlarge images from the selection preview

Hui requested a magnifying-glass button at the bottom-right corner of every
available preview image. Reuse the existing image viewer and icon. Opening or
closing it must preserve the selection, order, source image and saved records.
Close/Escape/backdrop dismiss only the image viewer and return to the preview.
Missing or failed images have no enlargement button. Navigation, destruction
and account changes close stale images. If an account update replaces the
thumbnail while its image is open, restore focus to its replacement or Close.

Law: image viewing is read-only across open/close transitions. New unit tests
assert exact DOM image/title, stored bytes, preview order and keyboard focus
(levels 1, 2 and 4; S5 state invariants). Guard cases cover unavailable images,
changed drafts/accounts, navigation and destruction (S2/S3). jsdom supplies
only the native dialog boundary; verify nested modal stacking, Escape, the
button's actual bottom-right placement, and focus at desktop and 390 pixels
in Ego Browser. Keep reordering and deselection working afterwards.

Specification challenge: use distinct images and reverse selection order so a
hard-coded first image cannot pass; assert that closing the top dialog leaves
the preview open, and compare stored bytes so accidental selection writes fail.
This extends the same unreleased 2.5.0 feature with no new data or dependency.

### WI-4: Smaller preview magnifiers — DONE

Hui requested smaller magnifiers in the preview. Scoped CSS reduces the button
from 32 to 24 pixels and the icon from 16 to 12 pixels. The library controls
keep their existing dimensions. This styling-only change adds no behavior test.
Build and `git diff --check` passed. Ego Browser task space 8 measured both
sizes at desktop and 390 pixels, verified image opening/closing with identical
stored selection bytes, and recorded no console errors. Screenshots are
`/private/tmp/smaller-preview-magnifier-desktop.png` and
`/private/tmp/smaller-preview-magnifier-mobile.png`. The updated demo uses the
same local address, `http://127.0.0.1:54772/#exercises`, preserving its storage.

### WI-3 verification

WI-3: DONE. TDD Guardian: PASS.

* Recorded all 12 new tests failing before implementation. The red receipt
  subsequently reports `SEPARATION-HELD`, with no recorded line changed.
  Its seven existing non-test changes belong to WI-1/WI-2 and this plan.
* Configured commit lanes passed: 435 unit, 397 integration and 36 Firebase
  tests, 868 total. Approximate weighted coverage: lines/statements 92.03%,
  functions 96.92%, branches 87.35%; all configured thresholds passed.
* Production build, 12-routine content validation, synchronized 2.5.0 versions
  and `git diff --check` passed. Enforcement settings remain off; the push-only
  Playwright lane was not run because no push was requested.
* Ego Browser task space 7 verified client snapshot
  `f4cfda0a4564fdf410dc0991f512a914bf6f47e6a58739fb01d4e2b7d41195a5`.
  At desktop and 390 pixels, magnifiers sit inside each image exactly four
  pixels from its right and bottom edges. Mouse and real touch opening,
  Close, Escape, backdrop dismissal and focus restoration passed.
* The shared image viewer opens above the still-open selection preview.
  Storage bytes, selection count and exercise order remain unchanged while
  viewing. A real drag after viewing retained the moved exercise's exact
  image identity. No temporary card remained after dropping.
* Captured and visually inspected the preview, enlarged image, catalog and
  detail views at 1280 by 900 and 390 by 844; no horizontal overflow or
  recorded console errors. Main screenshots:
  `/private/tmp/selection-preview-magnifier-demo.png`,
  `/private/tmp/selection-preview-magnifier-mobile.png`, and
  `/private/tmp/selection-preview-enlarged-mobile.png`.
* Keep the updated local demo available for Hui's ongoing demo request at
  `http://127.0.0.1:54772/#exercises`. Earlier user-controlled demo spaces are
  untouched. No commit, merge, push or public deployment was performed.

### WI-2 verification

WI-2: DONE. TDD Guardian: PASS.

* Recorded 16 failing reorder tests before adding the implementation. The
  receipt reports `SEPARATION-HELD`; no recorded test line changed.
  Its report-only baseline note identifies the existing WI-1 preview edits
  and this plan, which were already present before WI-2 began.
* All configured commit lanes passed: 423 unit, 397 integration and 36 Firebase
  tests, 856 total. Weighted coverage is approximate: lines 92.02%, functions
  96.92%, branches 87.32%, statements 92.03%; all thresholds passed.
* Build, content validation (12 routines), version synchronization and
  `git diff --check` passed. Enforcement settings remain off. The configured
  Playwright push lane was not run because no push was requested.
* Ego Browser task space 6 verified the production build with client snapshot
  hash `9a70f60eb88ca11b44c5515182b9fa82665c23c23b717a552d5e2a73d0fdad68`.
  Real mouse and touch drops changed both the rendered and stored order;
  the floating card stayed inside the native modal and disappeared on drop.
* The first high-level mouse sequence did not retain its drag. Pointer tracing
  recorded a blur and no active drag. The documented CDP Input path delivered
  a continuous browser pointer stream and verified the behavior; no other
  browser or synthetic DOM-event fallback was used for interactive QA.
* In a six-exercise mobile preview, holding a touch pointer at the list edge
  moved its scroll position to 144 pixels while the outer page stayed at 2734.
  Touch cancellation restored the exact original list and storage bytes.
* Keyboard arrows, move buttons, deselection after reordering, saving five
  remaining exercises, reload, and existing My Workouts ordering passed real
  browser checks. Catalog/detail views and preview screenshots were visually
  inspected at 1280 by 900 and 390 by 844, with no horizontal overflow or
  recorded console errors.
* Preview screenshots: `/private/tmp/selection-preview-reorder-demo.png`,
  `/private/tmp/selection-preview-drag-desktop.png`, and
  `/private/tmp/selection-preview-reorder-mobile.png`.
* Hui's ongoing demo request is served at `http://127.0.0.1:62305/#exercises`;
  leave the result page and server available for that handoff. The earlier
  user-controlled demo task space 5 is untouched. No commit, merge, push or
  public deployment was performed.

### WI-1 verification

WI-1: DONE. TDD Guardian: PASS.

* Recorded the failing unit lane before implementation: 16 new tests failed.
  Verified `SEPARATION-HELD` after implementation; no recorded line changed.
  Added fixture setup to deliver account snapshots through the existing adapter
  because `setDraft` intentionally persists without publishing a snapshot.
* The receipt's report-only contamination note names this plan, the sole
  non-test change before the red run. No implementation existed at that point.
* Commit lanes passed: unit 407, integration 397, Firebase 36; 840 tests total.
  Firebase used the existing portable Java 21 runtime in `/private/tmp`.
  The initial sandboxed integration run was stopped for local-server access;
  the complete integration run then passed with that access.
* Weighted coverage is approximate: lines/statements 92.01%, functions 96.88%,
  branches 87.21%; all configured thresholds passed. Mutation is disabled in
  the existing config. Both enforcement switches remain off.
* Production build, content validation (12 routines), and `git diff --check`
  passed. All 16 preview tests passed again after the final CSS adjustment.
* Ego Browser task space 4 verified desktop (1280 by 900) and mobile (390 by
  844): full selection order, filtered/hidden selections, loaded images,
  deselection, empty state, Close/Escape, focus restoration, native modal
  background isolation, and saving exactly the remaining two exercises.
  Native Tab traversal may enter browser chrome; it never activated background
  page controls. Same-account and account-switch guards passed unit tests.
* Captured and visually inspected the selection preview, mobile selection bar,
  and catalog/detail pages at both widths. No horizontal overflow or recorded
  console errors. Visual review corrected thumbnails to preserve their 16:9
  size. Preview screenshots are `/private/tmp/selected-exercise-preview-desktop.png`
  and `/private/tmp/selected-exercise-preview-mobile.png`.
* The configured Playwright push lane was not run: no push was requested.
  Interactive QA used Ego Browser as required. No commit, merge, push or
  deployment was performed; the primary checkout's unrelated edits are intact.
