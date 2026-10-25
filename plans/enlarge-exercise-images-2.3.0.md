# Enlarge exercise images — version 2.3.0

## Scope

Hui requested image enlargement on Exercises and My Workouts. Use a separate
“View larger” button with a magnifying-glass icon on library images so clicking
the rest of the card still selects it. Make saved exercise images buttons that
open the same enlarged view. Reuse the existing routine-detail image dialog and
approved image bytes. This is a routine UI addition with no new dependency,
storage format, cloud permission, content contract, or publication authority.

## WI-1: Independent image enlargement

Acceptance criteria:

* Library enlargement never changes the selected exercises or writes storage.
* Saved images open with the correct exercise title, image, and alternative text.
* Close, Escape, and backdrop restore focus; navigation and account changes close
  the image. Same-account cloud refreshes do not dismiss an open image.
* Missing or failed thumbnails have no active enlargement control.
* Workspace and routine-detail dialogs have unique accessible labels and IDs.
* Desktop and 390 CSS-pixel views fit the full image within the viewport.

Test matrix:

| Behavior | Lane |
|---|---|
| Selection independence, exact image/title, saved snapshots unchanged | unit |
| Close paths, focus restoration, navigation, account lifecycle | unit |
| Missing and failed image controls; distinct dialog IDs | unit |
| Native modal, keyboard, focus, mobile/desktop bounds | Ego Browser |
| Catalog/detail rendering, console errors, screenshots | Ego Browser |

Write failing behavior tests before implementation. Run the narrow unit suite,
then configured commit verification lanes and the production build. Keep TDD
Guardian enforcement switches off. Public deployment requires Hui's approval
for this upgrade after review.

## Verification — 2026-10-24

Implementation is complete on `feat/enlarge-exercise-images-2.3.0`.

TDD Guardian: PASS

* The new unit tests failed before implementation. The final focused run passed
  all 67 tests, including the existing detail, selection, and deletion flows.
* The configured commit gate passed: 296 unit, 397 integration, and 21 Firebase
  emulator tests (714 total). Integration and preview verification exercised the
  production Vite build. Approximate weighted coverage: lines/statements 91.61%,
  functions 96.38%, branches 86.54%; all configured thresholds passed.
* Both enforcement switches remain off. The push-only E2E lane was not run;
  no push or deployment was requested for this upgrade.
* Ego Browser tasks 15 and 16 checked selection independence, saved-image
  enlargement, Close, Escape, backdrop dismissal, native keyboard activation,
  focus restoration, and saved-workout reload behavior. Catalog and detail
  rendering were checked at desktop and 390 CSS pixels. Images loaded and fit
  the viewport; no horizontal overflow or application/console/CSP errors were
  observed during the instrumented interaction checks. The image-control
  accessibility checks found zero violations.

Visual QA: BLOCKED

* Task 15's desktop capture failed with
  `CdpRequestTimeoutError: CDP request timed out: Page.captureScreenshot` after
  functional checks completed.
* The single permitted replacement, task 16, repeated the desktop and 390-pixel
  checks. Its native desktop capture failed with the same error. No screenshot
  succeeded, no additional capture was attempted, and no other browser was used.
* The temporary browser-only data was restored, both agent-owned task spaces
  were closed, and the isolated preview server was stopped. No production data
  was changed.

The private receipt is
`private-inputs/qa/enlarge-images-2.3.0/receipt.json`. Screenshot-based visual
approval and deployment remain outstanding. See the repository's
[browser verification rules](../AGENTS.md#browser-verification).

## Demo polish — compact card controls

Hui requested smaller Select and View larger controls after viewing the demo.
Reduce their minimum height from 44 to 32 CSS pixels, with smaller horizontal
padding, 12-pixel text, and 16-pixel checkbox/icon sizes. This styling refinement
remains part of the unreleased 2.3.0 upgrade. Rebuild the production preview and
refresh the existing demo task space. Prior screenshot failures remain recorded;
this refinement does not reset the capture budget.

The rebuilt demo measured both controls at 32 pixels high at desktop and 390 CSS
pixels. Select narrowed from approximately 93 to 78 pixels; View larger narrowed
from 125 to 110 pixels. Keyboard enlargement and Escape still worked. The demo
workout data was preserved when refreshing both tabs in task 17. No new automated
tests were added for this CSS-only refinement, and no screenshot was attempted.

## WI-2: Select cards without a visible Select control

Hui requested removing the separate Select control because the card's background
and border already show its selected state. Remove its visible label and retain
a visually hidden native checkbox for keyboard and screen-reader selection.
Show keyboard focus around the whole card. Keep the compact View larger button.

Acceptance and verification:

* Unit: cards contain no separate Select/Selected text; clicking a card toggles
  its checked state, selected styling, and selected count in both directions.
* Ego Browser: no visible Select badge at desktop or 390 pixels; Space toggles
  selection through the native checkbox and visibly focuses the card. Image
  enlargement remains independent. Preserve existing demo workouts and choices.
* Run the narrow unit tests first, then refresh the configured commit gate and
  production preview. Reuse demo task 17; do not reset the screenshot budget.

WI-2 verification: the new behavior test failed on the visible Select text before
implementation. All 20 focused tests then passed. The refreshed commit gate
passed 297 unit, 397 integration, and 21 Firebase tests (715 total); approximate
weighted coverage passed all thresholds (lines 91.60%, statements 91.61%,
functions 96.38%, branches 86.53%). Both enforcement switches remain off; the
push-only E2E lane remains unrun.

In the rebuilt demo, task 17 verified card click/deselect at desktop and 390
pixels, native Tab/Space selection with a visible 3-pixel card focus outline,
independent enlargement, no visible Select badge, a 32-pixel View larger button,
and no horizontal overflow. No application or console errors were observed in
these instrumented checks. Original demo choices and saved workouts were
restored exactly before handoff. No screenshot was attempted; the earlier
visual-QA block remains in place. Public deployment is still pending approval.

## WI-3: Icon-only library enlargement button

Hui requested keeping only the magnifying-glass icon on the Exercises page.
Hide the decorative visible text and make the button a centered 32-pixel circle.
Preserve the existing accessible name, focus, and enlargement behavior. This
styling refinement is included in the unreleased 2.4.0 upgrade.

This is a CSS-only change with no behavior or public contract change, so no new
automated test or failing behavior test is required. Run existing image/card
tests and the configured commit gate, rebuild the same-origin preview, and
verify icon-only presentation, 32-pixel dimensions, keyboard/click enlargement,
and selection independence at desktop and 390 pixels in Ego task 17. Preserve
all saved workouts and choices. The previous screenshot block remains in place.

WI-3 passed the 20 existing focused image/card tests and the configured commit
gate: 331 unit, 397 integration and 30 Firebase tests (758 total). Approximate
weighted coverage remains 91.81% lines/statements, 96.69% functions and 86.68%
branches; all thresholds passed. Enforcement remains off; no push lane was run.
Ego task 17 measured 32-by-32-pixel controls with centered 16-pixel icons and no
visible text at 1440 and 390 pixels. Accessible names, mouse/Enter enlargement,
Escape dismissal, restored focus and unchanged selection passed. Browser storage
remained byte-identical, with no application/console/CSP errors. The existing
page needed a document reload to load the refreshed stylesheet; changing only
its hash kept the previous document's CSS. The demo retains its original origin.
No screenshot, production rule change or deployment was performed.
