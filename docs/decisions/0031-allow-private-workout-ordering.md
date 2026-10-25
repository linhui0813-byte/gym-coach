---
status: accepted
date: 2026-10-25
decision-makers: Hui
consulted: cto
informed: Project contributors
partially-supersedes: 0029-sync-private-workouts-with-google-and-firebase.md, 0030-allow-owner-confirmed-workout-deletion.md
---

# Allow private exercise and workout ordering without rewriting snapshots

## Context and Problem Statement

Ratified retrospectively after Hui reviewed the unreleased 2.4.0 demo, requested
whole-workout dragging and newest-first insertion, and authorized deployment on
2026-10-25. ADRs 0029 and 0030 denied all snapshot updates. The demonstrated
ordering design needs a narrow exception and a private list preference; the
public catalog, Google ownership, snapshot contents and hosting stay unchanged.
The concrete proposal was recorded in the delivery plans before implementation.

## Considered Options

* Keep all custom order in each browser.
* Rewrite or replace snapshots, or add position fields to every snapshot.
* Keep snapshot contents immutable, with an exercise-index field and one private
  revisioned workout-list preference.

## Decision Outcome

Chosen option: "Keep snapshot contents immutable, with an exercise-index field
and one private revisioned workout-list preference", because it preserves
identity and authored contents while synchronizing both kinds of ordering.

Only the matching Google owner may update the optional `exerciseOrder` field on
`users/{uid}/workouts/{id}`. Existing creation and owner-deletion rules remain.
Rules allow only this changed field and bound it to 1–60 unique indexes in 0–59.
The strict client additionally checks a complete permutation of the actual
snapshot's exercises. `workoutJson`, `name`, `schemaVersion` and `createdAt`
remain immutable. Transactions detect stale orders, accept identical retries,
and never recreate a deleted workout.

Whole-workout order uses only `users/{uid}/preferences/workout-order`. The exact
envelope is `schemaVersion: 1`, a positive integer `revision` no greater than
2147483647, and a unique `workoutIds` list of at most 1000 entries. Only the
matching Google owner may read/create/update that path. Creation starts at
revision 1 and updates increment it by one. Deletion and other preference paths
remain denied. A transaction compares the observed revision; an identical retry
is idempotent. The preference cannot create, delete or modify workout snapshots.

Rules bound the private envelope and lists. Client validation additionally
checks every workout ID's type/format and each exercise permutation's actual
membership. Rules do not parse snapshot JSON or validate arbitrary ID-list
members. Invalid preferences leave valid workouts readable and disable list-order
writes until recovery. This private-data validation limit adds no authority over
another account or the reviewed public catalog.

New cloud records absent from the preference appear first in newest-first
order; unavailable/deleted references are ignored. New browser-only saves are
prepended without changing older custom order or inventing legacy timestamps.
Account changes detach listeners, cancel drags and ignore late operations.
Failure/timeout retains confirmed state; retries account for uncertain writes.
Existing browser-only originals remain separate from the account's snapshots.

### Consequences

* Good, because exercise and workout order follow the Google account while
  preserving snapshot identity, contents and creation time.
* Good, because no new service, runtime dependency, billing plan, database region
  or public-content contract is needed.
* Bad, because online ordering needs connectivity, ownership rules and conflict
  handling; private ID references can outlive a deleted snapshot until reordered.
* Bad, because v2.2.0 clients reject the extra exercise-order envelope field and
  must refresh before reading newly reordered records. Publish and read back
  compatible rules before deploying the compatible frontend.

## Confirmation

Use the workout-order and workout-list-order unit/controller/workspace suites,
`npm run test:firebase:coverage` for actual ownership, transactions, immutable
snapshot fields and independent clients, and the configured push gate. Verify
mouse/touch, keyboard alternatives, cancellation, images and reloads in Ego
Browser at desktop and 390 pixels. Production release additionally verifies the
published rules and exact Cloudflare commit.

## More Information

* [Exercise ordering plan](../../plans/reorder-saved-exercises-2.4.0.md)
* [Whole-workout ordering plan](../../plans/reorder-workout-cards-2.4.0.md)
* [Google workout sync operations](../google-workout-sync.md)
