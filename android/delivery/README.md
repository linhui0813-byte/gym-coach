# Android delivery after Ship — inactive

This is a candidate, not a release authorization. The project forbids Factory writes to
`.github/workflows/`. `ship-ci.yml.in` is the exact proposed source, not an installed
workflow. Never execute code from main in a privileged job. No runner connects to the
maintainer host. The client and manual Android confirmation do not change.

## Commissioning (owner and independent operator only)

1. Review this change, the [decision draft](../decisions/0040-ship-delivery.draft.md)
   and the exact template separately. Only an authorized integration may put the
   reviewed code on main. The owner installs the approved bytes as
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
5. Use `complete(config, envelope, host)` from `controller.mjs` in that supervisor,
   after the matching push CI. Retry the same batch on CI delay, waiting for phone
   evidence or a transient failure, not by repeating Ship. The supervisor, its
   signing identities for evidence, device testing and credential provider are not
   provisioned by this branch. No webhook, schedule, generic command or environment
   variable can turn them on here. Do not use repository code as a supervisor.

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
  repoId 1341805669, numeric `workflow`, `workflowDigest`, distinct pinned Ed25519
  public KeyObjects `host` and `device`, `home`, private `journal`, `history`,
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
  policy, checks, lease, code and CI attempt. `host.fence(lease)` synchronously
  rechecks live ownership, exact selection, branch protections, signer and write
  rights, high-water reservation and holds on every call. Never infer these from
  caller fields. Reserve the same nextCode through reconciliation. Keep a durable
  one-to-one mapping from main and Done to the code; reject all competing requests.
- `host.signingFiles(lease)` provides the existing external `GC_KEYSTORE` and
  short-lived protected `GC_STORE_PASS_FILE` paths only to the isolated signer;
  the supervisor removes transient credentials in finally, backs up verified history
  on stage and reconciles interrupted operations before releasing the fence.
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
