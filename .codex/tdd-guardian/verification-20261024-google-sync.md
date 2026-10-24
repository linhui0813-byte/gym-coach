# Google workout sync 2.1.0 verification

Local feature implementation verified on 2026-10-24. This is not production activation or physical-phone verification.

| Lane | Command | Result |
| --- | --- | --- |
| unit | `npm exec vitest -- run --coverage` | 266 passed |
| integration | `npm exec vitest -- run --config vitest.integration.config.mjs --coverage` | 397 passed, including real Vite build and private-artifact boundaries |
| firebase | `npm run test:firebase:coverage` | 16 passed against real local Auth/Firestore emulators |
| content | `npm run content:validate` | 12 published routines valid |
| interactive browser | Ego Browser task space 4, actual emulator-backed SDK | desktop 1440×1000 and 390×844; Google popup, named save, guest save, explicit import, independent-origin receive in both directions, sign-out, second-account privacy, catalog/detail regression |

Commit gate passed at `2026-10-24T03:39:17.413Z`. Coverage uses an approximate weighted merge of three Istanbul summary reports: lines/statements 91.44%, functions 96.04%, branches 85.94%. Thresholds are 90/90/90/85 respectively. Both Guardian enforcement switches remain false. The push/E2E lane was not run because no push was requested.

Behavior changes began with failing tests. Additional regressions cover immutable retry identity, partial import recovery, listener reconnection, malformed config, expanded-workout preservation, and late Google results after account switch/sign-out. The normal Google-popup/save flow was verified in Ego Browser; the final malformed-config and late-result guards were subsequently verified by unit tests and the full commit lanes.

Six screenshots were inspected and retained under ignored `private-inputs/qa/google-workout-sync-2.1.0/`, with a private receipt describing capture scope and timing. No application exceptions, console errors, or horizontal overflow were observed in the tested flows. Both app-storage backups and original browser-window placement were restored. Dedicated task-space cleanup returned `done: true`; all agent-owned preview listeners were stopped.

The source Firebase config remains `{}`. Live project ownership, plan and database region await Hui's choice; no Firebase project, database, provider or web app was created. Live Google OAuth, physical-phone retrieval and production deployment remain pending. Separate loopback origins model independent browser storage/login sessions, not separate physical devices.

Version fields match 2.1.0. Existing dependency versions were preserved; Firebase packages and tooling add new lockfile entries. Published routines/media were not changed. Earlier accepted ADR bodies are unchanged; only supersession metadata links them to ADR 0029.

## Live setup follow-up

Hui requested Taiwan instead of Singapore. Ego Browser task space 8 created `hui-gym-coach-sync` on Spark and provisioned the Standard default database with private initialization rules, no paid backups, and location `asia-east1`. The console metadata read back `Database location: asia-east1`. Repository ownership rules were then published and matched byte-for-byte after normalizing the final newline on reload (repository SHA-256 `8d0df5fb587c1c4b6d3b0f38e3da387438a66d7600a34e1fcfd6221ddb84d27a`).

The web app is registered, its four public client-config fields are captured privately, and production/loopback authorized domains were reloaded and verified. Automatic approval review rejected selecting and publishing the current Google account's email as the support contact, because that disclosure to app users needs explicit approval. The rejected command did not execute. An approval question is pending; Google provider save, live OAuth, phone retrieval and production deployment remain unfinished. No application behavior or source Firebase config changed during this infrastructure setup, so the 679-test implementation receipt above remains the software verification result.

## Approved contact and live client configuration

Hui subsequently approved using the current account's email as the public support contact. The Google provider was saved and verified as Enabled after reloading Firebase. Source public client configuration now identifies the dedicated project; it contains only `apiKey`, `authDomain`, `projectId` and `appId`.

All three commit lanes passed again at `2026-10-24T08:50:17.412Z`: 266 unit, 397 integration and 16 real emulator tests. Approximate weighted coverage remains lines/statements 91.44%, functions 96.04%, branches 85.94%. Both enforcement switches remain false; no push lane was run.

An isolated production Vite build using that real config rendered the login button at 1440×1000 and 390×844 with no observed application exceptions, console errors or horizontal overflow. Screenshots were inspected. Explicit local guest saving still works with Google configured. A real Google popup reaches the account consent page requesting only name/profile picture and email. Hui's required consent click is pending; no authenticated live cloud save or physical-phone sync is claimed. The existing browser task space 8 and local preview remain open for that handoff.

## Completed consent and real sync; capture blocker

Hui completed Google consent. The real Auth session loaded successfully, Firestore acknowledged a two-exercise save, and a separate `localhost` browser session retrieved the exact same document ID, name and ordered exercise references as the `127.0.0.1` session. The primary login and saved data survived reload. A fresh task later repeated a chest-plus-back save successfully. This is independent browser-origin verification on one computer, not physical-phone verification.

Authenticated screenshot capture failed twice:

1. Task space 8: `CdpRequestTimeoutError: CDP request timed out: Page.captureScreenshot`.
2. Sole replacement task space 9: `CdpRequestTimeoutError: CDP request timed out: Page.captureScreenshot`.

Before replacing task space 8, the exact URL, nonzero viewport, semantic snapshot, requested interactions, loaded image assets and zero recorded application/console errors were verified; its window was restored and dedicated cleanup returned `done: true`. Task 9 restarted desktop QA and repeated the requested save, with 1440×1000 viewport, loaded assets, zero application/console errors and no horizontal overflow before the second capture failed. No third capture or other browser fallback was used. Result: **BLOCKED for full authenticated visual QA**, while real login/save/receive checks pass.

The two exact agent-created QA documents were removed through the project console, their disappearance was verified through the real app listener, all pre-existing cloud records were preserved, both app-storage backups were restored, and the secondary session was signed out. Primary sign-in and the local preview remain available for Hui's review. The retry window was restored. Detailed receipts are ignored under `private-inputs/qa/google-workout-sync-2.1.0/`.

Runtime code/config remains commit `6b24ebe`; no software behavior changed during these live checks. No test rerun was needed for this documentation-only receipt. Remote `main` was refreshed and still matches `b9e20d670f412112f28eac9bda036ad4e45e014a`. No push or deployment occurred. Deployment with the capture check incomplete requires Hui's explicit exception, and physical-phone verification remains unverified.

## Hui-authorized fresh visual QA — passed

After the automatic retry stopped, Hui explicitly requested: “Why our visual QA is blocked? Can you retry and do the QA again?” This authorized a fresh QA run, reclaiming task space 9. The two timeouts above remain historical results rather than a reset of the automatic retry budget.

The fresh run kept Ego Browser on its current visible external display and used normal screenshot mode, omitting `raw: true`. Desktop emulation was 1440×900 and phone-width emulation was 390×844, fitting the visible window. The earlier attempts had moved the browser to another display and used raw capture. Changing those capture settings resolved the issue; this run does not isolate either setting as the sole cause. No application or machine-wide setting changed.

Eleven QA screenshots and one initial capture diagnostic succeeded with zero screenshot failures. All were visually inspected and retained with SHA-256 hashes in ignored `private-inputs/qa/google-workout-sync-2.1.0/fresh-visual-run.json`. The production build identity remains `f23c53a5-c06b-4dc6-b0e0-aa5d7eec6b87`, files hash `e68facd7bb71494b7473aaf20bcf529307322442ad58ab32a23b422f3303ce9d`; runtime/config is unchanged from `6b24ebe`.

Verified behavior:

- Desktop library and six-card mixed selection: two chest, two back and two leg exercises. Searching and clearing the search retained the selection. Naming and saving produced a server-confirmed private workout.
- A separate localhost-origin session signed in through real Google and received the exact document ID, name and ordered six exercise references. An instrumented reload preserved the session and record with zero application/console errors and no horizontal overflow. The first hash-only navigation did not initialize error counters; only the subsequent instrumented reload supplies that error evidence.
- Desktop and 390px routine detail, source notes, a safe YouTube demonstration link, mobile image enlargement and Escape focus restoration passed. Screenshot layout checks found no horizontal overflow.
- Sign-out removed the cloud list immediately. A single agent-created guest workout saved locally, appeared in the explicit named-account import preview, imported successfully, and retained byte-identical local storage. Repeating import reported `Imported 0; 1 already online`.

All three configured commit lanes were rerun and passed at `2026-10-24T09:41:55.215Z`: 266 unit, 397 integration and 16 real Firebase emulator tests, 679 total. Approximate weighted coverage is lines/statements 91.44%, functions 96.04%, branches 85.95%, above the configured thresholds. Both enforcement switches remain false. The push/E2E lane was not run because no push was requested.

Only the two exact fresh-run QA documents were deleted through the Firebase console; the app listener confirmed restoration to the pre-test empty cloud baseline. Both app-storage backups and the original browser-window bounds were restored. The secondary app was signed out while the primary sign-in was preserved. After an earlier browser operation confirmed QA complete, dedicated final task-space cleanup returned `done: true`. The exact agent-owned preview process was stopped and its exit verified.

Current result: **authenticated desktop and 390px visual QA PASS**. No screenshot exception is needed. Independent origins on one computer do not establish physical-phone readiness. Public Cloudflare-origin login, physical-phone verification and production deployment remain pending. No push or deployment occurred.

## Authorized release push check

Hui authorized deploying version 2.1.0 after the passing visual QA report. The first push gate passed all 679 unit/integration/Firebase tests but exposed one ambiguous legacy E2E assertion: a page-wide exercise-cue lookup matched both the library and routine detail. Fourteen of fifteen E2E tests passed. The failing assertion now checks the same exact cue inside `#routine-detail`, preserving its visibility assertion and full demonstration journey. Its narrow rerun passed. This changes only test targeting; application, configuration, public content and media remain identical to the approved `4c04e6c` runtime. The changelog now carries the release date. The full push gate must pass on this release commit before shipping; final deployment evidence stays in the ignored QA receipt.
