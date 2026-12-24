---
status: proposed
date: 2026-12-23
decision-makers: Hui
informed: Android maintainers
---

# Extend the pinned Android snapshot with one standalone Hammer Strength Row

Working draft outside the [full decision queue](../../docs/decisions/README.md).
Confirm numbering when a slot opens. Only Hui may accept this proposal.

## Context and Problem Statement

The [independent catalog](0033-independent-catalog.draft.md) already carries
a [bilateral leg press correction](0035-leg-press-display.draft.md) absent
from the bundled seed. The accepted Hammer Strength Row needs its own ID
while the existing paired row and saved selections keep theirs.

## Considered Options

* Rebuild from the seed, losing the Android correction.
* Add the card to the shared registry, also changing web and APK inputs.
* Reproduce the pinned revision 2 body and add one independently pinned card.

## Decision Outcome

Use the third option. Reconcile the published snapshot with validated public
sources and exclusions, preserving the prior correction. Bind all display
fields and image identity to the manager's external digest. Retain the existing
v1 format, signature verification, atomic activation and publication authority.

### Consequences

* A healthy revision 2 cache needs one new image. Workout and draft storage stay separate.
* Each subsequent independent addition requires a fresh baseline check.
  An offline tool cannot establish that the supplied predecessor is still current.

## Confirmation

See [host checks and operator limits](../hammer-row.md#verification).
