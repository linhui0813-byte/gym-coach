---
status: accepted
date: 2026-11-02
decision-makers: Hui
consulted: Grok advisory opinion; cto
informed: Project contributors
---

# Add a separately approved illustration registry using existing workout IDs

## Context and Problem Statement

Hui approved proceeding with a bounded production integration of the eleven-
image experiment. Source demonstrations already have stable tuple IDs; eight
standalone examples have stable spike UUIDs. The private adapter deliberately
uses isolated storage and disables sync, so it cannot become the public route
by enabling its experiment flag. Hui accepted the complete design and exact
preview on 2026-11-02 and instructed cto to commit, push and merge. The approved
preview is bound to SHA-256
`5ffc9b0f1d76f69c6b2a3a159c4c64801825439925535abbffbf38bb1f9e97ef`.
Public deployment retains its separate post-commit checkpoint.

## Considered Options

* Keep the experiment behind its disabled flag.
* Add a separately approved display registry, retain both existing ID shapes,
  and reuse the current private-workout UI, storage and Google sync.
* Rewrite the full routine catalog around canonical movement identities.

## Decision Outcome

Use the second option. Published routines and their reviewed source/media
records remain unchanged. The separate illustration registry owns only display
metadata and exact approved generated-image hashes. It binds source-tuple IDs
to their exact current source names, and keeps the existing standalone UUIDs.
One primary browsing group and optional child remain separate from highlighted
muscles. Source evidence and generation/review history stay private per ID;
source links remain in underlying source records and off illustration cards.

Accept the two existing exercise-ID shapes in the existing version-1 personal-
workout envelope. Preserve all old IDs, target values, snapshots, storage keys,
cloud ownership and ordering behavior. Use the existing Google sync controller
and managed Firebase services; no custom backend or runtime AI is introduced.
Older open clients may need a refresh before reading newly introduced IDs;
unreadable saved data stays protected from overwrite. No automatic migration
or import of the experiment's separate preview-origin storage occurs.

Only an exact production-faithful preview approved directly by Hui may promote
candidate display metadata and images into versioned public inputs. Normal
builds validate approval/entry/image hashes and exclude all private evidence.
The staged eleven-entry preview uses the same renderer and output projection
as normal builds, with approval metadata omitted from delivered display JSON
so promotion can reproduce identical client bytes. A changed entry, image,
review or renderer input invalidates approval. No routine publication gate is
replaced by this standalone display-data route.

### Consequences

* Existing source and workout identities remain stable; no catalog rewrite.
* A small static display catalog and generated assets work from a clean checkout.
* Source records and standalone illustrations have separate editorial authority.
* Both supported ID shapes must remain readable, and older clients need refresh.
* Private evidence must remain available for later audits but is never shipped.

## Confirmation

Use production-registry, mixed-workout, cloud/emulator and clean-build tests;
verify deterministic exact-preview hashes and direct-Hui promotion guards.
Run desktop/390px Ego QA and preserve the existing public catalog/source bytes.
Live Google sign-in and independent-device readback remain release checks.

## More Information

* [Production integration plan](../../plans/exercise-library-production-2.6.0.md)
* [0002](0002-build-catalog-from-reviewed-json.md)
* [0019](0019-require-production-faithful-preview-before-promotion.md)
* [0028](0028-build-personal-workouts-from-source-exercises.md)
* [0029](0029-sync-private-workouts-with-google-and-firebase.md)
