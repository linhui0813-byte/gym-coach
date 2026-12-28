---
branch: factory/GC23-protected-android-delivery
round: 1
---
# Complete protected Android delivery

## factory · 2026-12-28 17:01
Implement the approved follow-up to GC22: verify the observed GitHub-hosted runner group without weakening the release checks. Connect authorized manual and scheduled Ship completions to the isolated signer and single publisher. Rehearse end to end using disposable keys, simulated publication, retries, contention and negative cases. Keep the device and catalog policies. Independent review required. Staging only; no live activation, integration or distribution.

## factory · plan · 2026-12-28 17:38

Behaviour: Before a manual or scheduled app Ship, capture an authenticated, live pre-Ship approval against observed main, board, selection, exact independent reviews, holds and activation floor. After both pushes, require a corresponding independently signed successful completion plus exact reviewed merges and Done. Match the current push CI including all steps. Stage once, wait for exact device evidence, verify and publish one pair, reconcile the same intent after lost responses. Missing trust or partial Ship stops; no backfill, catalog or tooling releases.
Design: Use the existing verifier, packaging and publication entry points. Separate operator trust and evidence keys from build code. Bind the protected supervisor to one durable cross-mode reservation per exact batch and next code, backed by live external exclusive authority excluding legacy. Verify pinned workflow and GitHub Actions app/job/check suite, including numeric group zero with the exact hosted identity and first runner check. No incoming connection from CI. Require protected storage, immutable installation and independently provisioned authorities; no code from the checkout executes with credentials.
Scope: Staged software and disposable tests, not activation, private provisioning, policy changes, device tests, changes to Factory itself, workflow edits, release, or Ship. Preserve data, signing identity, v2 client and catalog separation.
Decisions: Prefer loss of availability to duplicate or unauthorized publication. Neither branch contents nor a job prompt grants authority; both entry points use one supervisor. Fail closed on lost/revoked fence, stale intent or high-water drift. No takeover.
Checking: Rattle On predesign — replay group 0 with complete vs skipped APK step; reject a false runner, unrelated checks, valid signatures for the wrong batch or stale tip, missing authority, concurrent cross-mode delivery, disabled controls, tooling/catalog and app without device evidence. Compare independent signed fixture and simulated feed after lost acknowledgment and retry (one code, one pair and one promotion). Run project gates, clean rebuild, disposable rehearsal and independent review.

## factory · 2026-12-28 17:38

Built 23f60d7d35703fc57c38bd502a450a93cbe2b968 against d64b2e18b7532c735b74897718e1ddfb9b4e5bb4. Staged pre-Ship capture and authenticated completion adapter, private journal and single-writer checks. Verified the real GitHub-hosted group zero and check suite against run 52259185199: its skipped APK step still blocks delivery. Only a simulated success was accepted. No workflow edit.

Six local Guardian red receipts held. Initial verifier assertions failed 4/67. Later receipts were incremental with earlier edits present. Reproduced a second upload after permission revocation during download and a wrong-batch duplicate acknowledgment, then fixed both. Repository test and build passed: 68 unit, 132 integration, JVM including 612 updater checks, 38 catalog, 35 tooling. Both coverage commands and Guardian passed (weighted approximation for configured scope only). Offline rebuild verified builds 8–11 including skipped upgrades. Disposable smoke on this head passed: isolated real Git app merge, incomplete board rejected, simulated CI and device holds, real test-key APK and signed v2 feed, reentrant request rejected, one simulated promotion, lost response recovery, duplicate suppressed. Temporary sdkmanager 0.7.2, platform 35 r2 and macOS Build Tools 35.0.0 only; no permanent installs.

Build cleanup checked idle: removed scratch SDK, temporary dependencies, isolated homes, coverage and clean rebuild worktree. Retained only useful item dependencies and Guardian evidence in worktree; checksummed test-only APK kept separately. Manager scratch and logs removed at run end. No new shared temporary paths. No real Ship entry point connected or commissioned, protected observer, channel, ACLs and key providers not provisioned; no live device or app-run proof. Requires independent review then separate authorization and operator controls. No real signing, publication, deployment, job or permission changes.
