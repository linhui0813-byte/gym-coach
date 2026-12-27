---
status: proposed
date: 2026-12-23
decision-makers: Hui
informed: Android maintainers
---

# Bind the bilateral leg press display to the existing Android workout ID

This working draft stays outside the [full ADR queue](../../docs/decisions/README.md).
Only Hui may accept it. Confirm the number when a review slot opens.

## Context and Problem Statement

The reviewed routine and [illustration registry](https://github.com/linhui0813-byte/gym-coach/blob/c2fbc08d951313cea7b2f3dd340ef0e317bccc88/docs/decisions/0032-add-approved-exercise-illustrations.md)
describe a single-leg demonstration. Android needs a bilateral display at the
same ID without changing that historical claim or installing another APK.

## Considered Options

* Rename the shared source, changing its meaning on the website.
* Add another ID, leaving existing workout references on the old card.
* Apply one externally pinned display correction after normal validation.

## Decision Outcome

The third option preserves the reviewed source and existing workout references.
The manager checks the private review and exact preview approval independently.
Android tooling verifies the complete display object against that external digest
and binds the PNG to a retained commit. It emits the existing v1 format through
the [independent catalog](0033-independent-catalog.draft.md).

### Consequences

* The bundled seed remains unchanged. The update needs one new image for a
  healthy cache. Other URLs and exercise IDs stay stable.
* Staging requires the exact signed baseline. Future independent revisions must
  account for the corrected display before replacing that snapshot. A normal
  export alone would restore the source display.

## Confirmation

Run the [catalog checks](../README.md#one-independent-45-degree-leg-press-correction)
and `./node_modules/.bin/vitest run --config android/vitest.config.mjs`.
