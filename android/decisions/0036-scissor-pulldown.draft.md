---
status: proposed
date: 2026-12-23
decision-makers: Hui
informed: Android maintainers
---

# Add one Android-only pulldown to the pinned published snapshot

Working draft outside the [full ADR queue](../../docs/decisions/README.md).
Only Hui may accept it. Confirm the number when a review slot opens.

## Context and Problem Statement

The [independent catalog](0033-independent-catalog.draft.md) at revision 2
includes a [bilateral leg press correction](0035-leg-press-display.draft.md)
absent from the bundled seed. Adding a standalone movement must not undo that
correction, change saved identities or publish private review material.

## Considered Options

* Export from the older seed, losing the correction.
* Change the shared registry, also changing the website.
* Extend the pinned revision 2 body with one independently pinned display entry.

## Decision Outcome

Use the third option. Check the current library and exclusions, retain all prior
fields except display rank, and bind the reserved ID and PNG through the manager's
external entry digest. Staging also requires the retained blob and the existing
signer's verification of that exact baseline. No new signing or publication authority.

### Consequences

A healthy cache needs one new image. A later baseline requires rechecking this
route. No seed, app, shared registry or storage migration is needed.

## Confirmation

Run `./node_modules/.bin/vitest run --config android/vitest.config.mjs` and
`sh android/test/run.sh`. Follow the [operator checks](../README.md#one-independent-scissor-style-lat-pulldown-addition).
