---
branch: factory/GC22-ship-android-ci
round: 1
---
# Gate automated Android releases on completed Factory app batches

## factory · 2026-12-28 09:46

Hui wants GitHub Actions CI and protected release automation after authorized manual or scheduled Ship. Bind the exact integrated main batch to independent authorization, completed reviews, Done, successful checks and device evidence. One signed v2 APK and update feed per app batch only. Preserve the signer, high-water history, previous releases and manual installation. Reject stale, partial, duplicate or tampered events. No APK for tooling or catalog changes. No second publisher. Keep production credentials away from repository code.

Implementation and disposable tests only. Respect never paths: stage inactive workflow source for separate owner installation. No live activation, schedule changes, Ship or production release. Independent review required.

## factory · plan · 2026-12-28 10:41

GC22: one signed v2 release per authorized app Ship. No active install; workflow template only. Scope excludes changes to app, Factory jobs, approval and content rules or keys. Design before implementation (Rattle On):
- Real disposable branches (integration S5): manual and scheduled, two exact merges, one board transition, append-only pass and current remote; remove any item, alter a tree or a review or revoke authority, expect no sign or draft. Never trust the merge message, any push, tag, or board alone. Require signed, expiring host completion after independent authorization, exclusive fencing and tests, plus pinned Actions CI. Check CI job and run, not a status of the same name.
- Unit S5: all subsets of tooling/catalog paths and replay under new trigger cannot cause publication; mixing unknown inputs blocks. Disallow arbitrary version or credentials from source. Adversary: happy-path-only would miss dropped review, partial Done, and retry of a lost publish response. Record a deliberate mutant.
- Isolate approved, installed builder and verifier from app code. Verify signed history and exact package, signer, version, non-debuggable flags and catalog continuity. Reuse only known-good light assets when inputs are unchanged. No key exposure to build. Device pass signed separately for hash; no phone automation. Use disposable identity and real v2 seed in offline smoke test incl corrupt artifacts and wrong signer. No owner credentials, scripts from input or public write.
- Journal + exclusion S5: second concurrent launch, timeout before and after draft/Latest, stale main, duplicate code or invalid asset: one exact promotion on reconciliation or closed hold. Re-read guards before mutation and verify public bytes through client URLs. Real network writes replaced by a stateful in-memory feed. Public delivery rehearsal not authorized.

## factory · 2026-12-28 10:41

Built a4e260cc61ea59bef580043d4531666eb1a96429 against main f3b39df. Inert workflow template, bare Git and CI proof, protected host callback, exact-tree APK packager with installed tools, v2 history checks and retryable draft publication. No Factory workflow edits. Deliberately inactive: requires independent operator installation, enforced ref and single-writer protection, real completion and device attestations, credential isolation and retirement of competing publication rights. See android/delivery/README.md. No hosted run, connected device, live signing, publication or deployment. No job changes. The GitHub write boundary and device reports are simulated, not proof of activation.

Red first: Guardian WI-22 held, delivery and smoke assertions failed before implementation, forged merge caught in mutation. npm test and build passed (62 unit, 52 integration, 38 Android catalog, JVM including 612 updater checks), tool tests 35, both coverage commands and Guardian lanes passed. Coverage targets the pre-existing JS scope, not the new publisher. Offline rebuild from clean base including pair passed with disposable keys, then new delivery smoke signed and verified a real disposable pair from that base with one simulated promotion. Read-only live inspection matched the previous Latest. No production signer access or installs. Recheck hosted tool availability and API fixtures before activation.

Build cleanup: verified idle; coverage removed, test-only APK retained separately. Only ignored locked dependencies and Guardian evidence retained in the worktree. Temporary SDK, test homes, logs and manager scratch removed at run end. Independent review pending.

## factory · review · 2026-12-28 11:24
head: a4e260cc61ea59bef580043d4531666eb1a96429
verdict: fix
fix:
- [P1] android/delivery/release.mjs:78: after a successful promote, a missing or moved android-v0.0.N tag still passes inspect and is marked complete. Promotion must be confirmed only when the release is public, Latest, and the tag points at the authorized commit; otherwise stop for investigation and do not retry publication.
notes:
- [P2] android/delivery/package.mjs:12: the publisher compiles and runs Java taken from its own install, while the runbook says that install must stay outside any checkout. Host packaging must use only the approved installed tools and the reviewed tree's regular source blobs.
- Build reported cleanup. Review removed coverage output and left no source or test changes. Review node_modules remains only for the unfinished packaging retest; the worktree and private scratch will be removed at end of run.
- npm test passed: 62 unit, 52 integration, Android JVM including 612 updater checks, and 38 Android catalog tests. Both coverage commands passed on the existing JavaScript scope.
- Tool tests: 33 passed. Two failed only because this machine has no complete Android SDK, so the offline rebuild and disposable delivery smoke were not run. That is not a branch defect.
- No workflow is installed. Live signing, devices, jobs, credentials and releases were not touched. This review does not activate delivery.

## factory · 2026-12-28 11:41

Returned for round 2 at owner request after the independent fix verdict above. Address both P1 and P2 before re-review.
