# Android delivery after Ship — inactive

Read-only CI is installed. The publisher is not activated. Factory must not edit
`.github/workflows/`. `ship-ci.yml.in` pins the separately installed workflow. Never execute code from main in a privileged job. No runner connects to the
maintainer host. The client and manual Android confirmation do not change.

## Commissioning (owner and independent operator only)

1. Review this change, the [decision draft](../decisions/0040-ship-delivery.draft.md)
   and the exact template separately. Only an authorized integration may put the
   reviewed code on main. The owner installed the approved bytes as
   `.github/workflows/gym-coach-android.yml` separately. Protect main and factory_board,
   workflow changes, release tags and writer access. Enforce no ref rewrites, bypasses
   or competing publishers. Confirm the pinned runner toolchain, signatures, real REST
   job fields, step names, git history and complete CI in a nonpublishing trial.
   A push, including a legitimate one, grants no distribution authority.
2. Independently provision the reviewed delivery modules, template and a precompiled
   host JAR read-only outside any checkout. In a separate credential-free build,
   compile only the independently approved Delivery, Update, ResourceManifest,
   ApkTool and FeedTool versions against the pinned apksigner library. Package just
   those classes, without a manifest. Approve the JAR digest out of band, not
   from the deployment, Ship checkout or event. Never compile host code at release
   time. Pin the installed macOS toolchain as described below, system PATH,
   workflow SHA-256 and workflow ID. Use a dedicated
   full bare mirror with no hooks, alternate refs, remotes or
   filters. No build shell, dependency scripts, cache or artifacts from hosted CI
   enter the publisher. No production key in GitHub. Keep the existing identity
   in place. Do not enable this on an account where project code can reach release
   credentials, journals, the supervisor, its private evidence or writable tools.
3. Both Ship paths need an authenticated completion event. Factory currently has
   separate main and board pushes and **no trusted completion hook**. The protected
   host must capture the authorized selection and previous main before Ship, require
   independent reviewed heads, tests and absence of holds, and match the exact
   successful app pass and single Done commit afterwards. Record full merge IDs in
   the appended reports. Split non-app work before Ship. Do not mint receipts from
   board text or commit metadata. Incomplete/mixed passes and manual conflict edits
   require re-review. No APK for catalog, tooling, metadata, or unknown-only changes.
   Catalog releases stay on their own signed path. No historical catch-up on activation.
4. Revoke the old APK publisher's ability to write before enabling the new one;
   route the scheduled app pass through exactly the same gate as manual Ship.
   Do not restart the old job as written. A job prompt or a flag alone is not a
   fence. The supervisor must enforce a shared exclusive lease through promotion,
   excluding all other main/board/tag and APK writers, and stop on revocation.
   Establish a protected high-water ledger from **all** private staged/reserved,
   released and tagged codes. Continue the verified history-v2 and backups; never
   initialize, copy a key, discard a code or rewrite a tag. Gaps need reconciliation.
5. Commission both ends of the [private bridge](#private-bridge) and prove the
   protected services and external permissions independently. Do not run the
   old publisher, or give a job, runner, model or unprivileged checkout access
   to the private channel, policy, store or any signing service. No service,
   writer, authorization provider, real device, key, job or hook is provisioned
   by this branch. The signed catalog path stays separate.

## Private bridge

See [draft 0041](../decisions/0041-ship-observer.draft.md). Bind these synchronous
interfaces only from immutable operator-installed code. The two sides may run in
separate protected processes. No public listener, webhook, CI artifact or shell
input is trusted. No production installation of the test harness.

- On the independent observer, bind `shipAdapter(config, observer)` for both
  manual and scheduled app passes. `observer.request()` reads a single signed
  ticket from the independently approved selection and review authorities.
  Call `before()` immediately before Ship. `observer.send(bytes)` must use an
  authenticated, request-bound private channel to `supervisor(config, host).consume(bytes)`.
  Require its `captured` response and retain the returned selection digest. The
  frame is one compact UTF-8 JSON object of at most 256 KiB. The only requests
  are `before-app-ship` with `ticket` and `app-ship-completed` with `envelope`.
- The ticket holds `selection` and `review`, each a signed receipt with `repoId`,
  `policy`, `issued` and `expires`. Selection kind `gym-coach/selection/v1` binds
  a fresh 32-byte hex nonce, mode, base, before, `scope: app`, `authority: approved`,
  no holds and all sorted `{id,branch,head}` items. Review kind `gym-coach/review/v1`
  binds `verdict: pass` to `selection`, the SHA-256 of the exact selection data JSON.
  Require independent reviewed heads and no holds; neither signature can be
  inferred from the board. Use four distinct protected evidence principals.
- After both pushes and the final tests, call `after(selection)`. The protected
  observer must independently capture the execution and both remote outcomes.
  `inspect(selection)` reads its durable record, not an event supplied by a job.
  It includes the exact `selection`, `repoId`, `policy`, `mode`, `base`, `before`,
  `sha`, `done`, `items` with full merge IDs, `completedAt`, `status: completed`,
  `authority: approved`, `review: independent-pass`, and true `appPass`,
  `mainPushed`, `boardPushed`, `testsPassed`. Actual completion must be after
  capture and within both approvals. The adapter discovers the single current
  push CI before `allocate(selection,sha,done,run,attempt)` atomically reserves
  the next code and exclusive lease. Require an idempotent external authority
  covering all private and public writers. `attest(data)` signs only a matching
  independently observed completion. The receiver verifies Git and CI again.
- Require workflow 471302786, the approved file digest, exact SHA and attempt,
  the expected Actions application, suite and job, numeric group zero, exact
  hosted name/ID, image label and successful pre-check before checkout. The
  observed tooling-only run 52259185199 skipped the APK step: not app evidence.
  Never substitute another attempt for a reserved one.
- Independently provision `journal` (private directory) and `ledger.json`
  (private regular file), under the isolated service identity. Its initial shape
  is `{schema:1, repoId, policy, highWater, completed:[], pending:null}`. Only
  import a reconciled existing maximum after all staged and reserved versions,
  private history, tags and published builds agree. Never reset it. The durable
  external authority must prevent rollback, stale holds and conflicting leases.
  `host.fence(lease,selection)` returns the fields below plus `selection`,
  `before`, `protectedRefs:true`, `isolated:true` and `highWater` (prior maximum
  at capture, reserved code at completion). Require the actual lease ID on finish.
- Retry `after` on the identical selection for CI delay, device wait or a lost
  reply. Refresh completion and device attestations, never the actual completion
  time. A duplicate acknowledges a recorded success, not current feed health.
  A stale or incomplete pass, abandoned lock, lost authority or uncertain credential
  cleanup requires protected reconciliation. Do not repeat Ship. Operator must
  remove transient credentials even on crash, prevent further use until cleanup
  is confirmed, and retain verified history backups before publication.

## Pin the macOS publisher tools

The hosted Linux tests are not the publisher. Separately verify the macOS JDK
and Android SDK versions in [one-time setup](../README.md#one-time-setup),
their origins and contents. Provision read-only, absolute, canonical paths
outside all checkouts, with no symlinks, hardlinks or writable ancestors under
project control. Use a dedicated private, executable scratch directory outside
any checkout. Keep project processes out of that account. Immutable installs
and trusted system utilities are prerequisites; file checks cannot enforce them.

In a separate credential-free provisioning step, use the reviewed `installed.mjs`
`toolDigest({jdk, sdk})` on that verified installation. Bind the resulting
lowercase SHA-256 to the operator's protected policy, separately from `hostDigest`.
Never derive approval on a release run or from an event, CI artifact or checkout.
Changes require fresh approval. The digest covers sorted logical paths, executable
bits and file hashes for the JDK launchers, release, configuration and runtime,
Android 35 platform JAR, build-tools 35.0.0 commands, their JARs and native libraries.

Staging, recovery and verification copy these regular files into a fresh private
directory. They check the copies against the approved digest before executing any
of them, and use only those copies for compilation, signing and verification.
Missing approval, checkout markers, aliased paths, changed bytes or a missing
required tool stop the attempt. A change to the original installation after this
check cannot substitute a program for signing; the next run checks it again.

## Boundary contract

- Trusted config only: `enabled`, `isolated`, `policy` (immutable approval version),
  repoId 1341805669, numeric `workflow`, `workflowDigest`, `activated` (epoch ms), distinct pinned Ed25519
  public KeyObjects `authority`, `reviewer`, `host` and `device`, `home`, private `journal`, `history`,
  `scratch`, `mirror`, pinned `jdk`, `sdk`, `toolDigest`, `hostJar` (canonical absolute regular
  file outside all checkouts), `hostDigest` (lowercase SHA-256 of the approved JAR),
  public DER `cert`, signer `fingerprint`,
  `baseline` commit, `library` and `seed` SHA-256 of approved previous light APK
  assets. Baseline, updater/storage compatibility and the device checklist require
  explicit independent verification. The service must not inherit a developer shell.
  Each stage and verification runs a private copy of the checked bytes. The host
  classpath excludes the app, which is built separately from regular source blobs
  at the authorized commit and generated resource IDs, never checkout files.
- `authorize` and `verifyDevice` specify signed `{data,signature}` contracts. Sign
  the exact UTF-8 JSON serialization of `data`, base64 signature, millisecond times,
  max lifetime one hour. See `tests/integration/delivery.test.js` for example shapes.
  Host approval binds base, exact sorted items, main, board parent and Done hashes,
  policy, checks, lease, code and CI attempt. `host.fence(lease,selection)` synchronously
  rechecks live ownership, exact selection, branch protections, signer and write
  rights, high-water reservation and holds on every call. Never infer these from
  caller fields. Reserve the same nextCode through reconciliation. Keep a durable
  one-to-one mapping from main and Done to the code; reject all competing requests.
- `host.signingFiles(lease)` provides the existing external `GC_KEYSTORE` and
  short-lived protected `GC_STORE_PASS_FILE` paths only to the isolated signer;
  the supervisor removes transient credentials in finally, backs up verified history
  on stage and reconciles interrupted operations before releasing the fence.
  `host.closeSigning(lease)` and idempotent `host.backup(batch)` must return true
  only on verified cleanup and verified backup respectively.
  `host.deviceReceipt(apkDigest)` must verify the complete private Android report
  including the phone and update checks in android/README.md for that exact signed
  candidate, issue a separate attestation, or block. No automatic installation.
- If history advanced before a crash, require the same code, notes, SHA and signature.
  On an abandoned lock, journal mismatch, partial upload, moved predecessor, invalid
  evidence, expired approval or changed asset: stop. No automated lock removal,
  deletion, replacement, force push or automatic downgrade. Verify the two downloads
  before promotion. Once the promotion intent is recorded, retries may only verify
  the existing result, even after a timeout or if the draft still appears. Require
  the same public non-prerelease ID, Latest and tag resolving to the authorized SHA
  before and after comparing both public downloads. On uncertainty, stop for
  investigation; never sign, upload or promote again for that intent.

## Local verification

Run the documented repository checks and coverage, `npm run test:tools`,
`sh android/rebuild.sh` from a clean separate checkout, then with dependencies
installed `sh android/delivery/smoke.sh` using the same pinned macOS tools. Use clean
scratch and **no** release environment. Smoke creates its own disposable seed, bare
local clone and key; the GitHub boundary and device evidence are simulated. It
never uploads, installs or accesses the real history. CI and Ship tests use local
Git objects and synthetic API data, not proof of a hosted execution.
