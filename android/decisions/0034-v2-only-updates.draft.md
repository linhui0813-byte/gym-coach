---
status: proposed
date: 2026-12-21
decision-makers: Hui
informed: Android maintainers
---

# Use one signed Android update feed from build 8

**Android working draft.** The [decision index](../../docs/decisions/README.md)
has three open proposals. Follow the [catalog draft](0033-independent-catalog.draft.md)
precedent and confirm numbering when a slot opens. Only Hui can accept this draft.

## Context and Problem Statement

Older clients expect a fixed manifest name. Maintaining their automatic upgrade
path would require a second signed APK and feed for every release. The deployed
build 8 already uses one v2 pair, and its private history retains a signed v1
build 7 predecessor.

## Considered Options

* Generate two pairs indefinitely for automatic upgrades from older clients.
* Use one v2 pair and require a one-time manual in-place upgrade.
* Restart staging from an earlier feed and recreate build 8.

## Decision Outcome

Use the existing v2 URLs and one APK per signed build code. The code orders
updates independently of the exact display name. Keep the old signed predecessor
only as a host-side check on the existing history. Require a current signed v2
feed to initialize new histories. Retain the independent catalog and optional
artwork bridge.

### Consequences

* Users on 0.0.7 and earlier must install the same-signer APK manually once.
  Android still confirms installation and existing workout storage stays in place.
* Staging verifies a single chain without reissuing build 8. Offline checks cannot
  establish freshness after a complete rollback, so the operator must verify the
  current release and protect the full history.
* No client fallback or public v1 asset is needed. Old releases remain unchanged.

## Confirmation

Run `sh android/test/pair.sh`, `sh android/test/run.sh` and the
[offline rebuild and separately authorized phone checks](../README.md).
