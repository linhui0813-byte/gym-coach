# Reorder whole saved workout cards — version 2.4.0

Hui requested dragging the workout cards in My Workouts into a different order.
This extends the 2.4.0 reorder upgrade. Hui reviewed the completed demo and
authorized deployment on 2026-10-25. Earlier local-only verification statements
below record checkpoints before that release instruction.

## Work items and test matrix

1. **WI-1: Preserve list contents and order.** A complete permutation moves
   saved records without changing IDs, names, exercises, targets, or selection.
   Local saves reread storage, detect stale membership/order, and persist the
   array order. Pure/unit cases cover identity, invalid orders, new/deleted
   records, and malformed private preference data.
2. **WI-2: Sync the order privately.** Prepare an owner-only preference document
   separate from immutable workout snapshots. A revision transaction detects
   concurrent reorders, accepts identical retries, and never creates or deletes
   a workout. New workouts appear first; missing preference IDs are ignored.
   Controller tests cover pending/error/timeout/account transitions and newer
   results. Real Firebase tests cover ownership, rules, independent clients,
   revisions, invalid preferences, and immutable snapshots.
3. **WI-3: Add whole-card interaction.** Reuse the pointer engine with a separate
   outer grip, selectors, floating copy, and landing slot. Mouse/touch dragging,
   keyboard Up/Down, click move buttons, edge scrolling and cancellation work
   for collapsed and expanded cards. Nested exercise controls, delete, details
   toggles and images remain independent. DOM tests verify persistence, failures,
   conflicts, focus, expanded state, account changes and cleanup.
4. **WI-4: Verify and refresh the demo.** Run configured commit lanes and the
   production renderer. Reuse Ego task 17 and the same preview origin. Verify
   native desktop/390px gestures, local/cloud persistence, independent tabs,
   nested exercise reordering and image enlargement. Preserve original data.
   The prior screenshot block and exhausted capture budget remain in effect.

## Cloud decision

Accepted [ADR 0031](../docs/decisions/0031-allow-private-workout-ordering.md)
records the private order design approved with Hui's demo/deployment decision.
The three other proposed ADRs are unchanged. Publish and read back the tested
owner-only rules before deploying the compatible frontend.

## Verification — 2026-10-25

WI-1 through WI-3 passed test-first verification. Placeholder pure functions
failed three meaningful cases before implementation; the six initial controller
cases and ten whole-card DOM cases failed before their APIs/controls existed.
All six new real Firebase cases failed against the previous rules/API. An
additional failing recovery case exposed an order warning without a retry
state; corrected handling keeps workouts readable and clears the warning after
recovery. The final focused runs passed all cases.

TDD Guardian commit gate: **PASS** — 353 unit, 397 integration and 36 real Firebase
tests, **786 total**. Approximate weighted coverage: lines/statements 91.93%,
functions 96.82%, branches 87.04%; all thresholds passed. Both enforcement
switches remain off. No push-only E2E lane was run because no push was requested.

Ego task 17 verified full floating workout cards and retained drop slots with
native mouse at 1440 pixels and native touch at 390 pixels. Local order survived
reload, expanded-card Escape cancellation restored order without saving, and
nested exercise controls reordered only their own exercises. Local fixtures were
removed and the original browser storage restored byte for byte.

The emulator account received two clearly named additional demo workouts. Native
mouse/touch changes received server acknowledgments, propagated to the other tab,
and survived reload in both tabs. Keyboard ordering left the original demo first.
The original workout snapshot remained unchanged; no production account or data
was accessed. Phone image enlargement still fits the viewport. Targeted WCAG
accessibility checks found no violations; instrumented application/console/CSP
errors were empty. Catalog and detail views had no horizontal overflow at 1440
and 390 pixels.

Screenshot-based visual QA remains **BLOCKED** by the two previously recorded
capture timeouts. No new capture attempt or browser fallback was used. The
same-origin preview and exported emulator state remain available for Hui's
review. Private evidence is recorded in
`private-inputs/demos/reorder-saved-exercises-2.4.0/receipt.json`. Production rules,
deployment, and acceptance of the private ordering decision remain pending.

## WI-5: Put newly saved workouts first

Hui requested that newly added workouts appear at the top. Prepend new local
records while retaining the exact relative order and contents of older records.
Cover both unconfigured local saving and the signed-out Save in this browser
flow, consecutive saves, and reload. Existing cloud creation/listener behavior
already prepends new records ahead of a saved custom order and stays unchanged.
Do not reverse existing lists or invent creation timestamps for legacy records.
This is a fix within the current unreleased 2.4.0 upgrade.

First fail the focused workspace cases, then run the configured commit gate.
Refresh the same-origin preview and verify actual desktop/390px local saves.
Preserve demo data and the previous screenshot block.

WI-5 passed: both new save-flow cases failed before the prepend fix, then all
32 focused save/order cases passed. The updated commit gate passed 355 unit,
397 integration and 36 real Firebase tests (**788 total**). Approximate weighted
coverage: lines/statements 91.93%, functions 96.82%, branches 87.05%; all thresholds
passed, enforcement stayed off, and the push-only lane was not run.

At 1440 and 390 pixels, Ego task 17 selected an exercise, named it, and used Save
in this browser. Each new workout appeared first in both the rendered list and
persisted data, stayed first after refresh, and retained every older record in
the same order with identical contents. No application, console or CSP errors
were observed. Temporary saves were removed and the original demo data restored.
The same-origin preview was refreshed. The screenshot block remains in place;
this change does not reverse old lists, alter the cloud contract, or deploy.
