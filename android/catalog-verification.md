# Android catalog and asset verification — 2026-12-19

Historical measurements only, not current release instructions.

Local candidate based on `android/spike` at `c2fbc08`. No production signing,
publication, phone installation or website deployment. See [operations](README.md)
and the [architecture decision draft](decisions/0033-independent-catalog.draft.md).

## Measurements

| Artifact or experiment | Observed bytes |
|---|---:|
| Published 0.0.5 APK (local retained copy) | 152,160,186 |
| 98 distinct embedded PNGs | 152,044,735 |
| Optional bridge test APK | 152,184,828 |
| Lightweight non-debuggable test APK (no PNGs) | 99,068 |
| Unsigned deterministic catalog body | 48,524 |
| 98 → 100 incremental test, image payload only | 10,810,675 |
| Healthy code-only upgrade / identical replay, image payload | 0 |

APK reduction: 99.93%. These are actual file sizes, not installed disk usage or a
prediction of the production-signed APK size. Test versions and disposable keys are
not production release candidates. Setup without existing files still needs the
image payload once, plus filesystem overhead. Manifest and HTTP/TLS overhead are
not counted as image bytes.

## Evidence and reproduction

* Baseline SHA-256: `5f8844a06a0b63554bc116ccba8b7806c4671c708d68ba8031799adb7fced817`.
  Spike: extracted a 1,518,725-byte PNG from the prior APK, checked its hash,
  staged and reopened it after an atomic switch, and compared it to a pinned
  public copy. Full migration then reused all 98 in the JVM bridge and actual
  0.0.5 archive paths. No previous APK or image content was modified.
* `sh android/test/run.sh`: 18 Coach cases, 10 saved-workout cases, 595 APK updater
  checks, signed catalog changes and simulated HTTPS checks, interrupted transfers,
  wrong key, tampering, rollback, shared hashes, missing and same-size damaged files,
  cleanup and storage preflight. A/B/C use fixed UTC times, one-millisecond
  boundaries, 32 contending opens and separate JVMs sharing a deadline file.
  An interrupted request survives as a retry reservation. No day-long sleep or
  actual reboot was used. The independent feed test changes equipment/name, adds,
  retires and removes just the illustration with the seed APK held fixed.
* `LEGACY_APK=... sh android/test/pair.sh`: two TEST-signed APKs, packaged contents,
  matching certificate, signed app feed and separate catalog staging without
  Android SDK/version variables, identical regeneration, corruption and rollback.
  `DeltaTest` uses synthetic IDs, 91 real PNGs and seven unique stand-ins at the
  start. It removes three, replaces two and adds five. The server counted **seven**
  loopback responses containing real approved PNGs: **93 reused, 5 obsolete files
  removed, 100 distinct available**. A replay caused no further requests. A second
  experiment fetched those same seven commit-pinned URLs through the Mac's GitHub
  proxy; seven HTTP 200 responses, same byte total and matching SHA-256 values.
  These are fixture changes, not newly approved exercises or a public feed rollout.
* Android 15/API 35 emulator, 360 dp, airplane mode: installed a bridge, saved a
  two-exercise workout, installed light in place and checked both positions.
  A separate profile exercised import via the Android picker with a 0.0.5 file
  during the illustration spike. A forced stop without `onPause` exposed an
  unsaved-selection bug. After persisting edits at mutation time, selection survived
  both force-stop and another light upgrade; the named workout remained visible.
  `sh android/test/offline-upgrade.sh` reproduced the fixed path on the final builds.
* Android catalog suite: 3 passed. Repository unit: 483 passed. Integration: 412
  passed, 1 skipped (Grok review). One concurrent run hit a 5 s web artifact test
  timeout; the unmodified full suite passed on an isolated rerun. `npm run build`
  passed. No browser, live Firebase, live catalog delivery or physical OPPO QA claimed.

## Remaining rollout gates and limits

1. The ADR queue is full. The next decision is drafted separately, not accepted or
   entered in the index. Review the complete Android diff before integration.
2. The independent static branch is not published. Verify a signed public feed and
   all pinned files before rollout. Test a real incremental OTA catalog revision
   and Android installer handoff with the correct signer and a backed-up device.
3. Verify OPPO file picker, TalkBack, large text, metered connections, cancellation,
   storage pressure and power-loss recovery. Tests emulate interrupted writes and
   insufficient capacity, not a full disk or physical power loss. A corrupted
   **active manifest** fails closed and needs recovery; image repair is automatic
   on an eligible check. The system clock controls persisted deadlines.
4. A user missing both exported files and the old APK must download the missing
   images once. Prior builds cannot persist unsaved session-only drafts after the
   fact. Save important work before replacing 0.0.5. New draft writes are small
   synchronous snapshots; profile latency on the OPPO. A higher signed revision
   is required to correct published content. Never change package identity or
   sign with a test key to upgrade an existing user.
