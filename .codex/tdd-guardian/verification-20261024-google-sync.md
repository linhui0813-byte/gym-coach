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
