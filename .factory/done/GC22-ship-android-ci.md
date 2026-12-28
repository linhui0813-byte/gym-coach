---
branch: factory/GC22-ship-android-ci
round: 3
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

## factory · 2026-12-28 11:58

Round 2 built 1ce700464aed19ccaebfda0574d5fe7457e8a1b6 against main f3b39df. Both findings addressed, independent review required.

Rattle On predesign and red-first regression: the first post-promotion inspection already rejected a missing or moved tag, but not a change during the last client read. Also reproduced a repeated promotion on a stale draft and missing host tool validation. Eight of twelve new cases failed before changes. Guardian WI-222 held after fixing them.

P1: recheck the same public non-prerelease ID, Latest and authorized tag commit after both downloads. A persisted promotion intent permits only read-only reconciliation. A visible draft or uncertain result blocks; an exact public result can recover a lost response, never a second promotion. P2: no runtime host compilation. Independent out-of-checkout JAR and SHA-256 approval required, private checked copy and separate classpath. Compile app only from the exact commit's regular allowed source blobs and generated resource IDs. Runbook updated.

Passed npm test (62 unit, 64 integration, Android JVM including 612 updater checks and 38 catalog), build, 35 tool tests, both existing coverage commands and three Guardian lanes. Clean offline rebuild at this head with disposable builds 8–11 and direct/skipped upgrades passed. Separate fresh smoke verified a signed disposable v2 pair using a source-free install, rejected altered tools, checkout paths, symlink Git inputs, wrong signer/SHA and corrupt APK and simulated one promotion. Temporary sdkmanager 0.7.2, platform 35 r2 and macOS build-tools 35.0.0 only. No permanent installs, workflow, device tests, live credentials, publication, Ship or job changes. Not activated.

Build cleanup: tests finished; removed disposable coverage and offline worktree. Retained test-only APK with checksum separately and kept existing dependencies and local Guardian evidence. Private SDK, test homes, logs and run scratch discarded at run end. No generated files on the branch.

## factory · review · 2026-12-28 12:11
head: 1ce700464aed19ccaebfda0574d5fe7457e8a1b6
verdict: fix
fix:
- [P1] android/delivery/release.mjs:78: after promotion is recorded, a missing or moved android-v0.0.N tag fails the first confirmation but a later retry treats the unchanged public release ID as confirmed. The tag must still resolve to the authorized commit before completion, and a failed confirmation must not be marked complete.
notes:
- [P2] android/delivery/package.mjs:48: the publisher accepts JDK and SDK paths without checking that those installed tools are canonical, regular and outside every checkout. Host packaging must use only approved installed tools and regular source blobs from the reviewed commit.
- Round 2 closed the original P1 for a tag missing or moved during promotion or the final read: those retries stay read-only and are not marked complete. It also copies and checks the approved host JAR before launch. The remaining findings are the confirmation retry and installed-tool path checks above.
- Build reported cleanup. Review removed coverage, the disposable checkout, test APK, scratch SDK and review dependencies. No source or test changes remain.
- npm test passed: 62 unit, 64 integration, Android JVM including 612 updater checks, and 38 catalog tests. npm run build and both coverage commands passed on the existing JavaScript scope.
- Tool tests: 35 passed after the isolated SDK and offline npm cache were available. Clean offline rebuild and disposable delivery smoke passed with scratch platform 35 r2 and build-tools 35.0.0. No workflow, device, live credential, publication, Ship or job was touched.

## factory · 2026-12-28 12:42

Owner requested the final fix and independent re-review. Round 2 reviewer subsequently withdrew the retry finding: repeated checks with a missing or moved tag did not record completion. Keep those checks intact. Address the confirmed installed JDK and SDK isolation gap.

## factory · plan · 2026-12-28 13:01

Round 3 replan: the approved host JAR alone did not bind its launchers or dependencies. Replace trust in raw JDK and SDK paths with a single admission step for staging, recovery and verification. Check canonical paths, all checkout markers and regular files. Pin the macOS tool inventory separately and run private checked copies only. Preserve source and release checks, including the already correct tag retry. Rattle On: a harmless Java stand-in records launches, so even a failing invocation is observable. Vary paths without changing bytes, replace runtime inputs and swap tools between check and signing. Require successful recovery after restoration and a real disposable pair.

## factory · 2026-12-28 13:01

Round 3 built 88a5008bf3358222a6f77d86ee576be59bdc46e7 against origin/main f3b39df. P2 addressed for installed JDK and SDK commands, libraries, Android platform and signer. Fresh private copies only; out-of-band toolDigest now required. Unchanged release.mjs: Ron withdrew the P1 after replay, original review preserved. Independent final review required.

Guardian WI-223 recorded 41 failing assertions before implementation. Follow-up WI-2231 added nine failing cases on the partial fix (existing edits noted); both receipts held with unchanged assertions. 53 new cases passed. npm test: 62 unit, 117 integration, JVM including 612 updater checks and 38 Android catalog. Build, 35 tool tests, both coverage commands and all three Guardian lanes passed. Coverage thresholds cover existing JS scope, not publisher code. Clean offline rebuild verified disposable 8–11 direct and skipped upgrades. Separate real disposable signing rehearsal verified the v2 pair after replacing copied Java and signer during the guard, rejected the changed install on retry and simulated one promotion. Temporary macOS platform 35 r2 and build-tools 35.0.0 only, no persistent installs.

Build cleanup: verified idle, removed coverage, clean rebuild worktree, private SDK and test home. Retained checksummed test-only APK separately, worktree dependencies and Guardian evidence; manager logs and private run scratch discarded at run end. No generated files committed. No live credentials, device, workflow installation, release, Ship, job or permission changes. Not activated. Protected provisioning and live operator checks remain separate.

## factory · review · 2026-12-28 13:28
head: 88a5008bf3358222a6f77d86ee576be59bdc46e7
verdict: pass
notes:
- Round 3 closes the installed JDK and SDK isolation gap. Admission requires a canonical root, no checkout marker, regular unlinked files and an out-of-band tool digest. Staging, recovery and verification run only private copies. The withdrawn promotion-retry finding stays withdrawn: a missing or moved android-v0.0.N tag still stops before complete, including on a later retry.
- npm test passed: 62 unit, 117 integration, Android JVM including 612 updater checks, and 38 catalog tests. Both coverage commands passed on the existing JavaScript scope. Tool tests: 35 passed.
- Clean offline rebuild verified disposable builds 8-11, direct and skipped upgrades. Disposable delivery smoke signed one v2 pair with scratch platform 35 r2 and build-tools 35.0.0, rejected altered tools and Git symlink inputs, and simulated one promotion. Official platform and build-tools archives matched the published checksums. No workflow, device, live credential, publication, Ship or job was touched.
- Build cleanup verified from the report and the idle build worktree: no coverage, APK, log or scratch SDK remained there; dependencies and Guardian evidence were retained as allowed. Review removed coverage, review dependencies, the disposable checkout, scratch SDK and test outputs. No source or test changes remain.

## factory · 2026-12-28 14:12

Merged into main at b6d30c8f5a0ae29228e5bc673a686544466908b6 (reviewed head 88a5008bf3358222a6f77d86ee576be59bdc46e7; previous main f3b39df1b031d661f7934742b745030307daee22). GC22 only. No tag, no linked issues or PRs to close; branch retained.

Repository tests and build, both coverage checks and 35 tooling tests passed on the merge. Clean offline Android rebuild verified test builds 8–11, direct and skipped upgrades. Disposable signing rehearsal verified a v2 pair and one simulated promotion. Tooling only: no APK or catalog published. Workflow and protected publisher remain inactive.
