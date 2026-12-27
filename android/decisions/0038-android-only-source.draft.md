---
status: proposed
date: 2026-12-27
decision-makers: Hui
informed: Android maintainers
---

# Build and verify the native app independently of the retired browser client

Working draft outside the [full decision queue](../../docs/decisions/README.md).
Recheck the next available number when a slot opens. No lifecycle changes here.

## Context and Problem Statement

The Android app uses the reviewed IDs and illustrations but not video stills,
web hosting or cloud workout storage. Its release tests indirectly depended on
all three through the former publishing pipeline. Removing shared files by
extension would break APK and independent catalog builds.

## Considered Options

- Maintain a second client solely to validate its rendered rows.
- Copy generated results into the APK and stop verifying the sources.
- Retain the reviewed inputs and verify the native projection directly.

## Decision Outcome

Proposed: keep schema, approval, exclusion, identity and asset checks and compare
native output with the released seed, region counts and independent ordering.
Keep existing pins and separate release authorities. Archive superseded product
files in Git history without changing the status of prior decisions. No hosting,
user migration or release changes follow from this source cleanup.

### Consequences

The build no longer needs the browser client or video stills. The APK seed
still requires full Git history. Its regression digest must be reconsidered
only on a reviewed seed change, not a routine online catalog refresh.

## Confirmation

`npm test`, `npm run build` and `sh android/rebuild.sh` in a clean clone.
