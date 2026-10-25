# Reorder saved exercises — version 2.4.0

Hui requested dragging exercises into a new order within My Workouts. This
upgrade includes the unreleased 2.3.0 image-viewer and card-selection polish.
No production push, rule publication, or deployment is authorized by this request.

## Work items and test matrix

1. **WI-1: Persist order safely.** A complete permutation retains the same
   exercise objects, targets, completion values, name, and workout identity.
   Browser saves reread current storage and preserve other workouts/selections.
   Cloud saves update only `exerciseOrder`, a bounded list of original item
   indexes. The original snapshot stays immutable. Transactions detect stale
   order, acknowledge retries idempotently, and never recreate deleted records.
   Unit tests cover validation/controller errors, timeout, accounts and stale
   results. Real Firebase tests cover ownership, protected fields, transactions,
   independent listeners, malformed order and contention.
2. **WI-2: Reorder interaction.** A grip handle supports pointer dragging on
   mouse and touch, edge scrolling, Escape/pointer cancellation, and ordering
   within one workout only. Up/Down keys and click-accessible move buttons offer
   alternatives to dragging. Image clicks remain enlargement controls. Unit DOM
   tests cover order, cancellation, persistence failures, focus and account
   switches. Busy saves block duplicate actions; failures retain confirmed data.
3. **WI-3: Verify and refresh the demo.** Run configured commit lanes, build a
   production preview, and check desktop/390px pointer, keyboard, reload, images,
   catalog/detail and console behavior in Ego Browser. Reuse demo task 17 and
   preserve Hui's demo data. Earlier screenshot failures remain blocked; do not
   reset the exhausted capture budget or use another browser.

## Cloud decision

Hui approved the final demonstrated upgrade and authorized deployment on
2026-10-25. The former proposal is now accepted
[ADR 0031](../docs/decisions/0031-allow-private-workout-ordering.md), which records
the exercise-index exception and whole-workout preference. Its rationale is kept
in that decision record. Earlier local-only limits in this plan describe the
implementation checkpoints, before Hui's deployment instruction. The release
must publish and verify compatible rules before the frontend.

## Local verification — 2026-10-25

The permutation, sync controller and workspace behavior tests failed before
implementation. The new real Firebase tests also failed against the old rules
before the order-only exception was added. The complete gate initially passed
750 tests. Native browser testing then exposed edge scrolling depending on
rendering frames. A failing regression test reproduced that stall; a bounded
16-millisecond timer now scrolls only during an active drag and is cleared on
every cancellation and teardown. The final focused run passed all 23 relevant
controller/workspace tests. Final gate evidence is stored in the private receipt.

Ego Browser task 17 verified the final production renderer with local emulator
configuration and one synthetic account. Mouse dragging, keyboard moves,
390-pixel native touch dragging, tap-accessible move buttons, and order delivery
to an independent tab passed. Both tabs retained the cloud order after reload.
Browser-only drag/reload persistence passed in a temporary local fixture, which
was removed; Hui's original demo workouts and unfinished selections were restored
byte for byte. Edge scrolling advanced 77 pixels during a held native touch,
and touch cancellation restored the original order without a save.

Image enlargement still fits the phone viewport and is independent of dragging.
Targeted accessibility checks found no violations. Catalog/detail views passed
layout checks at desktop and 390 pixels. No application exceptions, console
errors, CSP violations or horizontal overflow were observed during these
instrumented interaction checks. High-level Ego mouse actions briefly change
page visibility and therefore cancel a drag; continuous gestures were verified
through Ego's documented CDP input API in the same task space.

Screenshot-based visual QA remains **BLOCKED** by the two capture timeouts already
recorded for this upgrade's preview chain. No extra screenshot, alternate
browser, production account, production data write, or rule publication was used.
The emulator state is exported before the final verification gate and restored
for Hui's interactive demo. Evidence and the current preview URL are in
`private-inputs/demos/reorder-saved-exercises-2.4.0/receipt.json`.

Final TDD Guardian commit gate after the arrow fix: **PASS** — 331 unit, 397
integration and 30 real Firebase tests (758 total). Approximate weighted coverage:
lines/statements 91.81%, functions 96.69%, branches 86.68%; all configured
thresholds passed.
Both enforcement switches remain off. The push-only E2E lane was not run because
no push was requested. Content validation passed for the existing 12 routines;
public routines, media, schema, and production Firebase configuration are unchanged.

## WI-4: Full-card drag feedback

Hui requested a floating exercise card that follows the pointer like a desktop
app icon. Replace the text-only preview with a copy of the complete row, including
its image and title. Keep the grab point anchored to the pointer, preserve the
source row's dimensions as a visible drop slot, and slide surrounding rows into
position. Honor reduced-motion preferences and keep the floating copy inert and
hidden from assistive technology. Cancellation, scrolling, saved order, and
keyboard/click alternatives retain their existing behavior. This polish remains
part of the unreleased 2.4.0 upgrade.

Unit tests first prove full-card content, pointer-relative movement, slot
preservation, cleanup and reduced-motion behavior. Then verify actual geometry
and movement with native mouse/touch input in the existing Ego demo. Rebuild the
preview, preserve the synthetic account and guest data, and refresh the normal
verification gate. The previous screenshot block is not reset.

WI-4 implementation and interaction checks passed. The new behavior tests first
failed on missing full-card contents and neighbor animation, then all 19 workspace
interaction tests passed. Native desktop input measured the floating card moving
30 pixels horizontally and 50 vertically with the pointer. Native phone input at
390 pixels measured a further 45-pixel vertical move, retained the source-sized
slot, animated adjacent rows, and saved the new order. Touch assertions wait for
the actual pointer event because CDP can return before a queued movement arrives.
Reduced-motion mode uses no lift scale or neighbor animation. Escape cancellation
restored order without writing. Reload and an independent tab confirmed the saved
cloud order; keyboard movement restored the original demo order afterward. Guest
workout storage remains byte-identical. Screenshots remain blocked; these are
instrumented interaction checks, with the open demo available for Hui's review.

## WI-5: Keep the reading position when using move arrows

Hui reported that the page jumps upward after a move-arrow click. Preserve the
viewport through the immediate row rearrangement and verify it remains stable
after the save-result render. Native tracing identified the connected-row append
operations as the cause: scrolling changed from 1319 to 1034, then 729 pixels;
the result render retained 729. Restore the position within that synchronous
rearrangement, so a user who scrolls while an online save is pending keeps their
newer position. Keep keyboard focus on the
moved exercise, and retain failure rollback, account-change cancellation, and
the existing drag feedback. This is a fix within unreleased 2.4.0.

Add a failing workspace regression test using a browser-layout boundary that
shifts scrolling during connected-row movement. Verify click directions, delayed cloud
completion and a failed save without changing workout contents. Pair the boundary
test with native desktop and 390-pixel Ego checks, including an order reload.
Retain the exhausted screenshot budget and existing demo data.

The four new regression cases failed before the fix (720 pixels became 180),
then all 23 workspace ordering tests passed. Preserve the scroll offset around
the connected-row movement only; restore it immediately with instant scrolling
when Chromium changes it. No delayed restore can override later user scrolling.
The save-result renderer and cloud contract are unchanged.

Native local-workout arrow checks passed in both directions at 1440 and 390
pixels, with identical before/after scroll offsets and focus retained. Native
cloud checks passed in both directions using desktop mouse and phone touch:
unchanged exercise content stayed at exactly the same screen position. The first
cloud status message adds 34 pixels of document height; Chromium compensates by
34 pixels without moving that content, so the cloud check measures the on-screen
position rather than demanding identical document offsets. Unit cases also
verify a newer user scroll position survives delayed success and failure.
The configured commit gate passed all 758 tests. The demo keeps its original
origin so existing browser-local workouts remain available after a refresh.
