---
status: accepted
date: 2026-10-24
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors
partially-supersedes: 0001-use-static-vite-client-architecture.md, 0004-enforce-source-and-embed-security-boundaries.md, 0017-publish-static-app-with-cloudflare-pages.md, 0028-build-personal-workouts-from-source-exercises.md
partially-superseded-by: 0030-allow-owner-confirmed-workout-deletion.md, 0031-allow-private-workout-ordering.md
---

# Sync private personal workouts with Google sign-in and Firebase

## Context and Problem Statement

Hui found that a workout saved on a computer did not appear on a phone. After reviewing the Google sign-in and private-sync recommendation and its independent Qwen critique, Hui directed cto to implement it as version 2.1.0. This decision records that approval before implementation. It replaces only the earlier prohibition on managed authentication/persistence, the local-only personal-workout limitation, and the corresponding authentication connection/frame restrictions; the remaining catalog, renderer, source-review, hosting, and publication decisions continue to apply.

## Considered Options

* Keep personal workouts in browser storage, optionally adding manual transfers.
* Firebase Authentication with Google sign-in and Cloud Firestore for private workouts.
* Supabase Auth with Google and Postgres ownership policies.
* A custom Cloudflare API/database with verified Google identities.

## Decision Outcome

Chosen option: "Firebase Authentication with Google sign-in and Cloud Firestore for private workouts", because it provides the required identity, per-user access control and independent workout synchronization without a custom application server. Hui approved this recommendation after Qwen review job `qwen-review-mvlry78u-3jzrux`; Qwen's advice is advisory, not acceptance authority.

The frontend stays Vite, semantic HTML/CSS and modular vanilla JavaScript on Cloudflare Pages. The public catalog still comes exclusively from reviewed routine files. Only personal selections use the managed Firebase backend. No runtime AI, new video provider, public-user content publication, or custom backend is introduced.

Google sign-in requests basic identity access. Public browsing remains anonymous. Guest browser saves remain explicitly local; signing in exposes only the current user's cloud workouts. Preserve selected exercises and unfinished naming through canceled/failed sign-in. Sign-out and account switching detach listeners, invalidate outstanding UI results and clear account-specific displayed state. Use memory-only Firestore caching for this release; do not promise persistent offline or cold offline startup.

Cloud records are immutable saved snapshots under `users/{uid}/workouts/{id}`. Saving creates an independent record; editing, merging and sharing are outside this release. Create-only database rules reject overwriting another snapshot, even within the same account. Stable IDs and transactions make retries and imports skip an existing identical record; a conflicting record is never replaced. Server acknowledgment controls the Synced state, with recoverable local drafts and bounded retry identity for failed or uncertain saves.

The cloud envelope contains a version, bounded name, bounded serialized version-1 workout, and a server creation timestamp. Rules enforce authenticated Google ownership, envelope field types/limits, create-only writes and allowed paths. Existing strict workout parsing validates the serialized name/items/targets before writes and again before rendering untrusted cloud data. This preserves old authored private values without changing reviewed public routine contracts. Malformed records do not become executable content or erase other valid workouts.

Import is explicit and names the destination account. Preserve legacy browser storage and original records; repeated imports skip existing cloud records and never overwrite them. Account-specific recovery drafts are separate from legacy guest saves and are cleared from the UI on sign-out. No local data is declared uploaded before server acknowledgment.

Firebase web configuration is public application configuration, not an administrator credential. Validate the project and auth domain. Build CSP from that configuration using exact authentication/frame/connection origins. Emulator access is allowed only for a demo project on a loopback page and uses isolated test configuration. Never connect a public deployment to loopback emulators. Production cloud setup requires the selected project, owner, region and plan; no paid plan is implied. Verify the mobile OAuth flow on the deployed origin rather than assuming an unrestricted redirect works on Cloudflare.

### Consequences

* Good, because the same Google identity can retrieve its private workout snapshots on different devices.
* Good, because public catalog review and deterministic static delivery remain separate from private account data.
* Good, because existing local saves can migrate without deletion or silent replacement.
* Bad, because identity and private storage depend on Firebase configuration, connectivity, access rules and usage limits.
* Bad, because mobile authentication requires explicit compatibility verification and database-region selection is costly to change.
* Bad, because offline app startup and in-place editing remain separate future features.

## Confirmation

Use the cloud contract, controller and workspace unit suites; real Firebase emulator integration tests for ownership, immutable records, idempotent import, independent clients and invalid writes; the normal content/build gates; and desktop/390px Ego Browser QA. Production readiness additionally requires real Google sign-in and the same private workout on independent computer/phone sessions, plus a second-account isolation check. Emulator results alone do not prove live OAuth or cross-device production readiness.

## More Information

* [Delivery plan](../../plans/google-workout-sync-2.1.0.md)
* [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
* [Firestore security rules](https://firebase.google.com/docs/firestore/security/rules-conditions)
* [Redirect compatibility](https://firebase.google.com/docs/auth/web/redirect-best-practices)
* [Firestore offline and cache behavior](https://firebase.google.com/docs/firestore/manage-data/enable-offline)
