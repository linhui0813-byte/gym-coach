# Google sign-in and private workout sync

Architecture and scope: [ADR 0029](decisions/0029-sync-private-workouts-with-google-and-firebase.md). The public catalog remains static on Cloudflare Pages. Only private personal workout snapshots use Firebase.

## User flow

Select exercise cards, choose **Save workout**, and name the selection. **Sign in and save** opens Google's account chooser. A successful server acknowledgement opens the saved workout under **My Workouts**. A canceled sign-in or failed save keeps the name and selected exercises. Guest users can choose **Save in this browser** explicitly.

Signed-in users see only the current account's online workouts. Use the same Google account on another device to retrieve them. Signing out immediately removes that account's workouts from the screen. Snapshot contents cannot be edited; sharing and full offline startup remain outside the release scope.

Version 2.2.0 adds **Delete** beside each saved workout, including collapsed cards, under accepted [ADR 0030](decisions/0030-allow-owner-confirmed-workout-deletion.md). Hui approved its demo and deployment on 2026-10-24. Release verification requires publishing and reading back the owner-only rules before deploying the frontend. Confirmation names the workout; Cancel or Escape keeps it. An online workout disappears only after server acknowledgement, and connected clients then receive its removal. A failed or uncertain deletion stays visible and can be retried. Browser-only deletion affects only that browser's selected snapshot. Cloud deletion keeps local import originals, which can be explicitly imported again later.

Existing local workouts are not uploaded automatically. In **My Workouts**, choose **Review local workouts**, check the named destination account and list, then choose **Import workouts**. Imports preserve local originals and skip records already online, including a record with the same import ID but different contents. Partial imports can be retried safely. Changing accounts closes and invalidates an open import preview.

## Version 2.4.0 private ordering

Hui approved the reviewed demo and deployment on 2026-10-25. Accepted
[ADR 0031](decisions/0031-allow-private-workout-ordering.md) defines the two
owner-only ordering permissions. Publish and read back the exact repository
rules before releasing the compatible frontend.

Exercise order uses an optional index list on an existing snapshot. Snapshot
JSON, name, creation time and identity stay immutable. The client checks a
complete permutation; transactions detect conflicts and identical retries.
Whole-workout order uses only `users/{uid}/preferences/workout-order`, a bounded
ID list and revision. Malformed/unavailable preferences keep valid workouts
readable and expose Retry connection. New workouts appear first without changing
older custom order, and deleted references are ignored.

Grip dragging, keyboard Up/Down and click-accessible move buttons work within a
workout and across whole workout cards. Escape, pointer cancellation, hiding the
page or leaving the window cancels dragging. Online changes require server
acknowledgement and preserve browser-only import originals. Guest saves and
ordering remain browser-only.

Existing v2.2.0 clients reject the added exercise-order envelope field. Refresh
older tabs to load the compatible frontend before reading newly reordered cloud
records. Emulator configuration must never ship publicly. Delivery and release
verification are recorded with the
[exercise plan](../plans/reorder-saved-exercises-2.4.0.md) and
[whole-card plan](../plans/reorder-workout-cards-2.4.0.md).

## Firebase setup

Live setup started on 2026-10-24 after Hui requested Taiwan instead of Singapore. Project `hui-gym-coach-sync` is on Spark ($0/month), with the Standard `(default)` Firestore database in `asia-east1` (Taiwan). The console's database metadata confirms that location. The tested repository rules were published and matched exactly after reloading the console. Analytics, Gemini, developer-program enrollment and paid backups were left off.

`Gym Coach Web` is registered. Authorized domains were saved and reloaded: `hui-gym-coach-routine.pages.dev`, `localhost`, `127.0.0.1`, and the two default Firebase project domains. The four public web-config fields are now in `public/firebase-config.json`; no administrator credential or OAuth client secret is included.

Hui explicitly approved using the current Google account email as the public support contact and completed Google's first consent. The Google provider is verified as Enabled after reload. In an isolated production build, real Google login, server-acknowledged saving, reload persistence and exact retrieval through a separate localhost browser session all succeeded. The latest run saved two chest, two back and two leg exercises together, then verified the same name, record ID and exercise order in the second session. Explicit local import preserved local originals and skipped a repeated import.

Authenticated visual QA **passed** in a fresh run explicitly requested by Hui after the earlier two capture timeouts. Keeping Ego Browser on its current visible display and using its normal screenshot mode resolved capture; no application change was needed. Eleven screenshots were captured and inspected at desktop 1440×900 and phone-width 390×844, covering the library, naming, saved workouts, source notes, routine detail, image enlargement and import preview. The tested flows had no observed application exceptions, console errors or horizontal overflow. Both temporary cloud records were removed, app storage and window placement were restored, the secondary session was signed out, and task-space cleanup returned `done: true`. The primary sign-in was preserved and the preview server stopped. See the [verification receipt](../.codex/tdd-guardian/verification-20261024-google-sync.md) for the historical failures and fresh-run scope. Version 2.1.0 was subsequently deployed as `2caa4d0`; public Google login, save and reload passed, and Hui confirmed it works on both phone and PC. Hui subsequently approved the 2.2.0 Delete demo and authorized its deployment.

1. Create or select the approved Firebase project. Do not enable Analytics or billing for this feature unless separately authorized.
2. Register a web application. Enable Authentication's Google provider and configure the approved support contact. Request only basic Google identity; no Drive, Gmail, or other Google API access is used.
3. Add `hui-gym-coach-routine.pages.dev` to Firebase Authentication's authorized domains. Add development origins only when needed. An authorized-domain entry is a hostname, without a path or protocol.
4. Create Firestore in the owner-approved location, initially denying public access. Deploy the repository's `firestore.rules` to this exact project. Verify the active rules after deployment.
5. Replace `public/firebase-config.json` with the web app's four **public client configuration** values, as below. Never place service-account keys, OAuth client secrets, admin tokens, or browser credentials in the repository. The API key identifies the Firebase project; security rules enforce access.
6. Build again. Vite validates the config and generates a Content Security Policy allowing only the selected auth host and the required Google/Firebase endpoints. A config change requires a rebuild; local preview approval hashes also bind its bytes.
7. Verify real Google popup login on the intended desktop and phone browsers, server-confirmed save, reload, independent-device retrieval, import, and sign-out. Emulator or viewport tests alone do not establish live OAuth or physical-phone readiness. If a browser blocks the popup, show the existing actionable message and keep the selection; do not silently switch authentication methods.
8. Commit only reviewed files. Obtain Hui's deployment approval before pushing that commit to `main`, then verify Cloudflare's exact deployed commit and public behavior.

```json
{
  "apiKey": "PUBLIC_FIREBASE_WEB_API_KEY",
  "authDomain": "APPROVED_PROJECT_ID.firebaseapp.com",
  "projectId": "APPROVED_PROJECT_ID",
  "appId": "1:PROJECT_NUMBER:web:WEB_APP_ID"
}
```

The example is a template, not valid runnable configuration. `{}` disables sync without blocking the catalog or existing local saves. Malformed config fails the build; an unavailable runtime config gives a visible local-mode warning.

Deploy rules using an already authenticated owner-approved Firebase CLI session:

```sh
npm exec firebase -- deploy --only firestore:rules --project APPROVED_PROJECT_ID
```

## Automated verification

Install dependencies with `npm install`. The real emulator lane requires Java 21 or later and downloads its Firestore emulator on the first run. Set `JAVA_HOME` to an existing runtime if Java is not on `PATH`; a temporary project runtime is sufficient and needs no global installation.

```sh
npm run test:unit:coverage
npm run test:integration:coverage
npm run test:firebase:coverage
npm run build
npm run content:validate
```

The Firebase command starts and stops Auth on `127.0.0.1:9099` and Firestore on `127.0.0.1:9080`, using `demo-gym-coach` only. It never accesses a live Firebase database. Tests use independent real SDK clients, emulator Google identities, actual security rules, and confirmed database snapshots. Expected permission-denied logs are assertions of account isolation, not production failures.

For interactive local QA, use an isolated build with this configuration; leave production configuration untouched:

```json
{
  "apiKey": "demo-public-key",
  "authDomain": "demo-gym-coach.firebaseapp.com",
  "projectId": "demo-gym-coach",
  "appId": "1:123456789:web:abcdef123456",
  "emulators": { "authPort": 9099, "firestorePort": 9080 }
}
```

Run `npm exec firebase -- emulators:start --project demo-gym-coach --only auth,firestore` and serve the isolated Vite build on loopback. Use Ego Browser for interactive QA at desktop and 390 CSS pixels. The emulator's fake Google-account window is safe to automate with synthetic identities. Real browser-owned login or consent prompts belong to Hui. Emulator config is rejected on public hostnames and must never be deployed.

## Data and failure behavior

Firestore stores snapshots under `/users/{authenticated UID}/workouts/{snapshot ID}`. Rules require the matching Google-authenticated user and validate the bounded envelope and server timestamp. Version 2.1.0 denies updates and deletes; the accepted 2.2.0 rules permit only owner deletion while keeping updates denied. Publish the tested rules to the exact project and verify their readback before deploying the 2.2.0 frontend. The client also strictly parses workout JSON before writing or displaying it. Malformed records are isolated with a warning. The rules do not parse JSON inside the bounded payload.

Firestore caches data in memory, avoiding an account's persistent database cache being reused by another account. Firebase persists the login session in the browser. A separate `gym-coach.cloud-draft.v1.<UID>` recovery key retains only that account's unfinished selection and stable retry ID. This recovery data is local, not a sync source, and remains on the device after sign-out. Do not use a shared browser profile when device-local recovery data must be inaccessible to other device users.

A save is announced only after the server accepts it. A timeout retains the draft and reuses its snapshot ID on retry, preventing duplicate records if a late acknowledgement arrives. Account changes invalidate stale listeners and pending results. Legacy `gym-coach.workouts.v1` records stay separate, and unreadable existing storage is not overwritten.

Google popup authentication is the initial transport. Real Cloudflare-origin and phone-browser compatibility must be checked before release. Firebase quotas, project ownership, and provider settings remain operational dependencies even though the public catalog continues to work independently.
