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
