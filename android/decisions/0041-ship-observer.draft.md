---
status: proposed
date: 2026-12-28
decision-makers: Hui
---
# Capture the approved app pass before integrating it

Working draft outside the full decision queue. Confirm numbering when a slot opens.

## Context and Problem Statement

The GitHub runner reported group zero, including on a tooling-only push. A green
run can skip APK checks. A Done commit alone cannot distinguish an authorized
app pass from an old or incomplete one. See [0040](0040-ship-delivery.draft.md).

## Considered Options

- Poll for Done cards or accept any green push.
- Give a workflow or the Ship manager signing rights.
- Capture an independently approved selection first, then verify the actual
  integration and hosted job under the same single-writer reservation.

## Decision Outcome

Propose the third option. Independent approval and review bind the pre-Ship
selection; a protected observer binds completion. Only the isolated publisher
can verify the device report, sign and distribute. The workflow stays read-only.

### Consequences

Losing the observation, lease or ledger stops delivery. Production requires
separate protected infrastructure. This proposal does not authorize it.

## Confirmation

`npm test` and `sh android/delivery/smoke.sh` exercise the [bridge](../delivery/README.md)
with synthetic events, a disposable signer and no production writes.
