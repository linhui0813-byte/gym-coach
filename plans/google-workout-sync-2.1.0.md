# Google sign-in and private workout sync — 2.1.0

Authority: Hui approved implementing the reviewed recommendation on 2026-10-24. Architecture and rationale: [ADR 0029](../docs/decisions/0029-sync-private-workouts-with-google-and-firebase.md).

## Work items

### WI-1: Cloud workout contract

Implement strict cloud envelopes, stable import identities and safe snapshot decoding. Preserve legacy targets, source-entry order and unknown references. Prove success, malformed input, size boundaries, determinism and name/payload mismatch with unit tests before implementation.

### WI-2: Firebase adapter and rules

Add validated public configuration, exact-origin CSP, Google sign-in, memory-only Firestore listeners and transactional create-if-absent. Add real Auth/Firestore emulator tests proving user isolation, Google-only access, create-only writes, envelope validation, concurrent clients, identical retries and conflict rejection. Use a temporary Java runtime if necessary; change no machine-wide Java installation.

### WI-3: Sync state controller

Implement observable authentication/loading/saving/import states, recoverable per-user drafts, bounded save timeout, stable retry identity and stale-result guards. Import only with an explicit destination-account confirmation. Test failure, retry, timeout, auth change during save/import, listener errors and malformed cloud records. Pair simulated boundary tests with the real emulator suite from WI-2.

### WI-4: Workspace flow

Add the Google account bar, private cloud workout list, sync/error states and legacy import preview. Keep existing guest saves working and clearly labeled as local. Preserve search, filters, source notes and the selection/name dialog. Fix the singular selection text. Test user-visible outcomes rather than SDK call counts.

### WI-5: Live setup and operating guide

Complete the approved Firebase project setup, Google provider, web app, exact authorized origins and deployed security rules. Obtain the owner's project/region choice before creating a database. Store only public web configuration in the app. Document emulator usage, configuration, rule deployment, import and account privacy. Keep production deployment under the existing main-push confirmation rule.

### WI-6: Verification and handoff

Run configured commit lanes and coverage, build/content validation, emulator integration and Ego Browser desktop/390px QA. Capture and inspect screenshots; restore test data and browser-window placement. Verify live Google login and independent sessions when setup permits. Report implemented, emulator-verified, live-verified and still pending separately. Do not claim phone sync from viewport emulation.

## Scope

Creation and reading of private named snapshots, Google sign-in/out, explicit safe local import and honest sync status. Full offline startup, sharing, collaborative edits and an in-place workout editor are deferred. Public content and media remain unchanged.

## Current delivery state — 2026-10-24

WI-1 through WI-4 are implemented and locally verified. WI-5's operating guide is in [docs/google-workout-sync.md](../docs/google-workout-sync.md). Hui requested Taiwan instead of Singapore. Project `hui-gym-coach-sync` is now created on Spark, with a Standard default database in `asia-east1` (Taiwan), confirmed through console metadata. Tested ownership rules were published and matched after reload. The web app is registered and production/loopback authorized domains are verified.

Hui explicitly approved the public support contact. Google provider activation is saved and verified after reload, and source web config now connects the app to the dedicated project. The production build shows the login button at desktop and 390px and reaches Google's real consent page with basic identity scopes only. The consent confirmation, live authenticated save/receive, physical-phone verification and deployment remain pending.

Ego Browser task space 4 verified the actual emulator-backed Google popup, guest save, explicit import, both directions of independent-origin sync, sign-out and a different synthetic account. Desktop and 390px screenshots were inspected, with no observed application exceptions, console errors or horizontal overflow in the tested flows. Browser storage and window placement were restored; the task space returned `done: true` and the preview was stopped. Separate loopback origins exercise independent browser storage/authentication; this does not claim physical-phone or live Google OAuth verification.

All configured commit lanes pass again with the live client configuration: 266 unit tests, 397 integration tests and 16 real Firebase emulator tests. Coverage meets the configured thresholds. Content validation passes for all 12 published routines. See the [verification receipt](../.codex/tdd-guardian/verification-20261024-google-sync.md). Firebase setup is complete; live consent, authenticated save/receive, phone verification and deployment remain pending.
