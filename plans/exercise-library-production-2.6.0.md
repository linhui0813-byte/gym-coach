# Bounded exercise-library production integration — 2.6.0

Base: remote main bec9579b2df926561a925c3c829b9061068c5f33, verified 2026-11-02.
Branch: feat/exercise-library-production. Main checkout remains untouched.
Scope: the existing eleven reviewed illustrations, current source-tuple and
spike UUID IDs, accepted two-level UI, selection/Preview/Save/My Workouts, and
existing Google sync. No new drawings, provider calls, exercise expansion,
canonicalization, public routine edits, merge or deployment.

## PI-1: Approved display-data and media boundary

Create a separate deterministic illustration display registry; retain routine
catalog authority and source identities. Normal builds read only published
approval-bound metadata and content assets. Private evidence, scores, prompts
and source excerpts stay outside Git/builds. An empty approved registry is valid.
Candidate metadata and exact PNGs may enter only an explicitly prepared private
preview. No public-content write until Hui approves its exact composite digest.

Unit proving cases: strict source/UUID IDs, one primary classification and valid
child, duplicate/stale source IDs, absent approval, approval hash drift, unsafe
media path. Integration: image hash mismatch fails before output; deterministic
projection excludes private data; ordinary builds exclude unapproved candidates.

## PI-2: Shared production UI and workout compatibility

Keep the accepted library UI and add it as a normal route. Keep source metadata
under existing IDs while displaying illustrations. Use the existing storage key,
cloud boot and sync controller. Broaden only the exercise-ID acceptor; preserve
version-1 workout envelopes, old target values, old snapshots and ownership rules.
No import of temporary preview-origin browser storage.

Unit proving cases: mixed tuple/UUID serialize and decode, malformed IDs rejected,
legacy round trip unchanged, real library selection/preview/save with fake sync,
source metadata retained and source controls absent on illustration cards,
filter selection maintained, failed/canceled save preserved. Firebase emulator:
independent same-user clients receive mixed workouts; another account cannot
read/write them; import, ordering and old snapshots remain compatible.

## PI-3: Exact preview, reproducibility and approval preparation

Prepare the current eleven from their existing private records without changing
review/image bytes. Verify current accepted review and completed zero-tool job
proofs. Generate versioned candidate assets and source-name-bound display data.
Build twice with production components and deterministic assets, bind source and
renderer inputs plus built-file hashes, and prepare a fail-before-write approval
and promotion command. Verify a self-contained assembly without the old worktree.

The architecture proposal is drafted in plans/exercise-library-production while
the ADR index's three-proposal queue is full. This is a candidate implementation:
Hui reviews the full proposal together with the exact preview before adoption
and before any illustration is added to the approved public registry. Existing
accepted ADRs and pending proposals are unchanged.

## PI-4: Verification and handoff

Run full unit/integration coverage, real Firebase emulators, content validation,
default/candidate builds, deterministic rebuild and desktop/390px Ego QA. Include
catalog/detail regressions, library filters, scores absent, image enlargement,
selection, Preview, save/reload and sanitized console checks. Demonstrate same-
user cross-client sync and account isolation in emulators; label live Google
OAuth/cross-device production readback separately if unavailable before release.
Prepare version 2.6.0 and changelog. Keep enforcement flags off. Do not run push
lanes or ship Git without authorization. Record exact main-checkout preservation.

One final checkpoint: Hui reviews the complete architecture draft and exact
production preview. Image publication, merge and deployment remain separate
from this integration work; deployment still requires the main-push checkpoint.

## Completion record — 2026-11-02

* PI-1 complete: strict registry/media validation and approved-only projection.
* PI-2 complete: normal route, shared workout UI/storage/sync and compatibility.
* PI-3 complete for review: eleven archived review/image identities, identical
  real builds, exact manifest, guarded promotion and rollback tests.
* PI-4 complete locally: 904 tests, configured coverage gate, content validation,
  desktop/390px Ego QA and exact main-checkout preservation.
* Pending Hui: architecture decision and exact preview approval; local content
  promotion then becomes executable. Merge/push/deploy remain unauthorized.

See [verification and limitations](exercise-library-production/verification-2.6.0.md).

## Hui acceptance — 2026-11-02

Hui approved the exact preview and complete design and instructed cto to commit,
push and merge. ADR 0032 is accepted. All eleven illustrations were promoted
locally and the normal build reproduced the approved client bytes exactly.
The earlier pending-Hui notes above describe the initial handoff. Run the
configured push lanes and preserve the separate post-commit deployment question.
