---
status: proposed
date: 2026-12-28
decision-makers: Hui
---
# Separate app Ship completion, hosted CI and protected delivery

Working draft outside the full decision queue. Confirm numbering when a slot opens.

## Context and Problem Statement

An integration push precedes the Done record. Neither proves authorization, device
checks or signing eligibility. Resuming an older publisher could duplicate releases.

## Considered Options

- Publish from a push or tag workflow with signing secrets.
- Keep manual publication alongside an automated publisher.
- Require a protected completion receipt, read-only hosted tests and one fenced writer.

## Decision Outcome

Propose the third option. A trusted host independently matches the authorized Ship
and exact integration to CI, stages from regular source blobs with installed tools,
then requires separate device evidence for the candidate. Keep v2 and the signed
catalog independent. No release authority is granted by this draft.

### Consequences

Requires operator provisioning and independent acceptance. Unverified or changed
inputs stop delivery, even if main already advanced. See the [runbook](../delivery/README.md).

## Confirmation

`npm test` and `sh android/delivery/smoke.sh` cover local invariants, not deployment.
