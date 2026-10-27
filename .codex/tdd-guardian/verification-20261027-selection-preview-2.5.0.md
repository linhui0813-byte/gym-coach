# Selected exercise preview 2.5.0 release verification

Hui reviewed the local demo and requested deployment on 2026-10-27. The release
adds Preview beside Save workout, individual deselection, mouse/touch and
keyboard ordering, and nested image enlargement with 24-pixel buttons and
12-pixel icons. Saving retains the chosen exercise order.

The implementation worktree starts from production commit
`60f0a02082fb91f262402cd61eb1bc149d7fb5b1`. Production was refreshed before
release and still pointed to that commit. Keep the primary checkout's unrelated
changes untouched. This release changes no routine, approved media byte,
classification, dependency resolution, Firebase rule, hosting setting or data
format. All three application version fields are 2.5.0.

## Test-driven behavior and release review

The preview, ordering and image work each have recorded failing tests and
verified unchanged assertions after implementation. The final sizing adjustment
is CSS-only and was verified visually instead of adding a structural test.

Release review reproduced a TypeError for a valid older account draft whose
exercise ID is absent from the current public catalog. A failing account-draft
test now verifies a readable Exercise unavailable entry, no invented image, and
individual deselection while preserving the remaining values and browser-only
saved workouts. That test passed after the narrow fix; WI-5's red receipt reports
SEPARATION-HELD. Its baseline note identifies the already existing feature edits.
No source content or stored data migration is involved.

## Full push gate

TDD Guardian: PASS. The configured push gate includes every commit lane plus
the browser lane. Final runs passed on 2026-10-27:

* Unit: 436 passed, `npm exec vitest -- run --coverage`.
* Integration: 397 passed, `npm exec vitest -- run --config vitest.integration.config.mjs --coverage`.
* Firebase: 36 passed, `npm run test:firebase:coverage`, using the existing
  portable Java 21 runtime and demo-project emulators.
* Playwright / installed Google Chrome: 15 passed, `npm exec playwright -- test --project=chromium`.

Total: 884 tests. The lane helper did not parse Playwright's test count; the
runner's explicit `15 passed (13.4s)` summary supplies that count.
Approximate weighted coverage: lines/statements 92.03%, functions 96.92%,
branches 87.37%; all configured thresholds passed. Every coverage lane produced
a measurable report. No lane was skipped and no bypass was used. Mutation is
disabled in the existing config; both enforcement switches remain false.

The production build and 12-routine content validation passed. The generated
catalog remains ignored. `git diff --check` passed. The audited commit scope is
the three source modules/styles, three preview test files, version fields,
changelog, delivery plan and this verification record. Local receipt JSON,
private inputs, screenshots, generated content and unrelated edits are excluded.

## Browser evidence and production handoff

The final demo verified desktop and 390-pixel layout, all preview images,
hidden selections, deselection and empty state, native image viewer focus and
Escape/backdrop behavior, keyboard moves, real mouse/touch ordering, inner-list
scrolling/cancellation, save order and reload. The dragged card remains above
the native dialog. Catalog and routine detail views were captured and inspected
at both sizes. No horizontal overflow or recorded console errors remained.

The requested compact dimensions were measured as 24 by 24 pixels, with 12 by
12-pixel icons, while ordinary library controls retained their dimensions.
The existing local demo was updated at its original address without changing
its stored selection bytes.

Hui's deployment instruction authorizes the reviewed feature commit and the
production main push. After pushing, verify the exact commit in Cloudflare's
GitHub check and deployment listing, read back the public URL/assets, and run
Ego Browser verification on the live Exercises and Video notes pages. Store
post-push receipts and screenshots under ignored
`private-inputs/deployments/2.5.0/`; this pre-deployment record does not claim
those later checks have already passed.
