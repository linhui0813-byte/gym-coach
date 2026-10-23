# Exercise library spike verification

TDD Guardian: PASS
Scope: WI-1 exercise derivation/classification; WI-2 personal plans; WI-3 workspace and browser QA.
Evidence: 222 unit tests and 395 integration tests passed in the final serial gate. Build, content validation, source-byte comparison, and desktop/390px Ego Browser QA passed.
Changes: Exercise metadata/model, private plan model, workspace UI, app navigation/styles, tests, and spike documentation. No published source record, media registry, routine schema, dependency, or accepted ADR was changed.
Next: Hui reviews the local spike and the pending proposal-limit question; no Git shipping or deployment is authorized.

## Test-first evidence

* WI-1: six exercise-library assertions failed against the initial stub, then passed with source-preserving derivation and explicit metadata binding.
* WI-2: twenty plan assertions failed against the initial stub, then passed with editing, validation, persistence, and transfer. A later guard test covers inherited object keys.
* WI-3: five workspace interaction tests failed against the initial stub, then passed with the real DOM/model/storage implementation.
* Browser QA reproduced a swallowed first Save click after an input committed on blur. The added regression test failed before the fix and passed afterward. The corrected first-click save was verified in Ego Browser.
* Additional tests cover damaged storage preservation, unavailable saved references, checklist targets, image fallbacks, oversized imports, and current classification references.

## Final gate

Configured commit lanes were run through the project-local Guardian libraries. No Git commit was made.

| Lane | Result | Tests | Duration |
|---|---|---|---|
| unit | PASS | 222 passed, 0 failed | 1.599 seconds |
| integration | PASS | 395 passed, 0 failed | 40.798 seconds |

Coverage is an **approximate weighted combination** of the two configured Istanbul summary reports, not a per-line union: lines 90.98% (threshold 90%), statements 90.99% (90%), functions 97.16% (90%), branches 86.15% (85%). The gate result and freshness state were recorded by the Guardian library. Both enforcement switches remain false. The push/e2e lane was not run because no push was requested.

The initial integration attempt hit outer-sandbox restrictions on local ports and child browser processes. It also exposed a real isolated-build regression: classification metadata outside the copied renderer inputs was unavailable to private builds. Moving that metadata under `src/` fixed both copying and existing renderer hash coverage. An access-enabled rerun passed 394/395 tests with one video-dimension timing failure; the unchanged focused test and the final serial full suite both passed. No existing capture code or capture tests were changed.

`npm run build` and `npm run content:validate` passed. The existing content-policy status remains `unconfirmed`; this spike does not claim content-launch readiness. SHA-256 comparison confirmed that all 12 published routine files exactly match their pre-spike bytes. The media registry, schema, dependency manifests, and lockfile have no diff. `git diff --check` passed.

## Browser evidence

Used only Ego Browser task space 37, named `Gym Coach exercise workout spike QA 20261023`, against the static production build served on 127.0.0.1:4179. The outer sandbox initially blocked browser startup; the authorized access-enabled launch succeeded.

* Desktop: verified 1440 x 1000 CSS pixels. Chest + Back + Legs selection returned 37 entries; Chest + Back returned 27. Built the requested six-entry session with two from each group.
* Edited personal targets to 3 sets, 10 repetitions, and 75 seconds of rest without changing source targets; reordered entries and saved a named workout on the first click.
* Downloaded a real JSON export, started a new workout, imported that file through the actual file input, and verified all six references, order, and targets.
* Verified checklist progression from 1/6 to 2/6 and restored progress and targets after page reload.
* Phone: verified 390 x 844 CSS pixels, exercise filters, the floating session link, personal target controls, checklist, and original routine catalog/detail. No horizontal overflow was observed in the checked states.
* Verified original routine search and muscle filters, source-routine links, approved source images, and lightbox opening/Escape closing. Screenshots with lazy-loaded images were refreshed after confirming their natural dimensions were nonzero.
* The inspected browser event batch contained 592 events and no runtime exceptions, error-level console calls, or error-level log entries. The static server's initial favicon request returned 404; source data, application assets, and checked exercise images loaded successfully.
* Inspected desktop and phone screenshots. Captures are under `/tmp/gym-coach-spike-*.png`; the exported sample is `/tmp/gym-coach-spike-workout.json`.
* Dedicated final cleanup called `completeTaskSpace(37, { keep: false })` and returned `{ done: true }`. The owned preview server exited after Ctrl-C.

Representative screenshots:

* `/tmp/gym-coach-spike-desktop-library.png`
* `/tmp/gym-coach-spike-desktop-workout.png`
* `/tmp/gym-coach-spike-mobile-library.png`
* `/tmp/gym-coach-spike-mobile-checklist.png`
* `/tmp/gym-coach-spike-desktop-catalog.png`
* `/tmp/gym-coach-spike-desktop-detail.png`
* `/tmp/gym-coach-spike-mobile-catalog.png`
* `/tmp/gym-coach-spike-mobile-detail.png`

## Limits

This is an uncommitted branch-only prototype. The default landing page remains the video notebook; use the new Exercises tab or `#exercises`. Broad classifications are editorial, retain uncertainty, and do not describe every secondary muscle. Plans are browser-local snapshots with manual file transfer. Accounts, automatic synchronization, canonical exercise merging, favorites, history, automatic programming, new content, publication, Git shipping, and deployment remain outside scope.

The complete ADR 0028 draft remains at `/tmp/0028-build-personal-workouts-from-source-exercises.md`, outside the decision index while Hui's answer about exceeding the three-proposal cap is pending. No ADR has been accepted on Hui's behalf. Ego Lite reported an available update; no upgrade was run.
