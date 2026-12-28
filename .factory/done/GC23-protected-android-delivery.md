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

## factory · review · 2026-12-28 18:03
head: 23f60d7d35703fc57c38bd502a450a93cbe2b968
verdict: pass
notes:
- No conflict with origin/main d64b2e18b7532c735b74897718e1ddfb9b4e5bb4. Reviewed only this head. No code changes, activation, Ship, release, workflow, permission, device or job action.
- Workflow 471302786 is active at the pinned path. Its bytes match ship-ci.yml.in SHA-256 65e302cd6315f93a0ec24e8f0ca5f45e1cf2278f50acf588d16b62ff106fbc3e. Live run 52259185199, job 161608597529, group 0, is a tooling push: the APK step is skipped. verifyCI rejects that payload and accepts the same identity only when that step succeeded. A non-pinned workflow with group 0 still fails.
- Pre-Ship capture is durable and blocks a second selection. Completion requires the stored approval, exclusive fence, exact next code, live heads and the current CI attempt. A lost promotion is not marked complete unless the same public release, Latest and tag match the authorized commit. A duplicate acknowledges a recorded success and does not publish again.
- Checks: 68 unit, 132 integration, JVM including 612 updater checks, 38 catalog, both coverage commands, and 35 tool tests. Clean offline rebuild verified builds 8–11. Disposable smoke signed one v2 pair, simulated one promotion, recovered a lost reply and suppressed the duplicate. Scratch platform 35 revision 2 and Build Tools 35.0.0 matched Google repository2-3.xml.
- Build cleanup verified: idle worktree at this head, dependencies and Guardian receipts retained, no scratch SDK, coverage or APK in the worktree. Build test APK SHA-256 85b3c0c67d0cbd5150cda4def4fb6f9f4cfce22da889fc5e8ebc43969b56d0af kept separately. Review removed coverage and scratch, retained review dependencies, and kept its own test APK SHA-256 896b7a623fa40b4a36a5a5f58a8e2a4137170175548a1857c75fefb3d499303c outside the worktree. Decision 0041 remains proposed. This pass does not authorize activation or distribution.

## factory · 2026-12-28 18:31

Merged into main at 880e971e833838970051dd3aee4fcaec4c4ff24c (reviewed head 23f60d7d35703fc57c38bd502a450a93cbe2b968; previous main d64b2e18b7532c735b74897718e1ddfb9b4e5bb4). GC23 only. No tag, no linked issues or PRs to close; branch retained.

Repository tests and build, both coverage checks and 35 tooling tests passed on the merge. Clean offline Android rebuild verified test builds 8–11 including direct and skipped upgrades. Disposable signing rehearsal verified the v2 pair, device hold, one simulated promotion, lost-response recovery and duplicate suppression. Tooling only: no APK or catalog published. The protected publisher is not activated.
