---
status: proposed
date: 2026-12-19
decision-makers: Hui
consulted: Harry
informed: Android maintainers
---

# Deliver the Android exercise catalog and illustrations independently of the APK

**Working draft, not entered in the decision index.** The three review slots in
[the ADR process](../../docs/decisions/README.md) are occupied by 0005, 0026 and
0027. Do not change their status here. Once Hui resolves a slot, check the next
number, move this draft to `docs/decisions/`, update the index and lifecycle test,
and present the complete diff to Hui. Only Hui can decide its status.

## Context and Problem Statement

The Android 0.0.5 installer carries 152,044,735 bytes of approved PNGs. Replacing
it for a code fix sends those bytes again, and embedding the exercise list makes
content corrections wait for an Android release. How can an occasionally connected
phone get approved content automatically without surrendering offline operation,
workout identity, or control of application installation?

## Considered Options

* Keep everything in the APK or ship a single separate illustration archive.
* Deliver static signed snapshots with content-addressed image files and retain
  one complete local snapshot.
* Add a server for change tracking, database synchronization and scheduled jobs.

## Decision Outcome

Chosen option: signed snapshots and files. The difference between verified hashes
is the download list. This is smaller than replacing an archive, needs no client
history on a server and works after missed releases. Unlike a mutable URL alone,
the signature authenticates intentional deletions too. The signed payload includes
all display text and order as well as artwork, so compatible new IDs do not depend
on APK metadata. Catalog revision is distinct from wire schema and APK version.
Use the existing release identity with a distinct protocol header. Keep the
existing user-initiated APK feed and installer checks independent.

The [approved registry](https://github.com/linhui0813-byte/gym-coach/blob/c2fbc08d951313cea7b2f3dd340ef0e317bccc88/docs/decisions/0032-add-approved-exercise-illustrations.md)
and mandatory exclusions stay authoritative. Host a single signed pointer on a
separate static Git branch, and pin PNGs to full, retained public commits. No
change to web deployments, approvals, private evidence, or workout ownership.
Use a foreground event and persisted completion deadline instead of a timer:
24 hours on success, 30 minutes on failure, no change without connectivity.
Keep initial bulk setup opt-in; apply later verified changes automatically.

The active signed snapshot is the sole commit point. A single writer prepares
verified immutable files first. Only after atomic replacement may it unlink
unreferenced hashes. Private workouts and both drafts are outside that directory;
retiring an ID cannot edit its saved position. Importing an old APK uses only
bounded matching image bytes, never its code or assertions about trust.

### Consequences

* Code-only updates reuse healthy images. Failed syncs keep the working snapshot;
  complete staged images can be reused without any partial-file protocol.
* Old and changed files need to fit simultaneously. CDN caching may delay visibility;
  a device cannot learn about revocations while offline. Correct mistakes by a
  higher signed revision rather than replaying a lower one.
* The release key must stay offline and protected. Compromising it affects both
  products. Key rotation or a new wire schema requires a coordinated app update.
* Android normally removes the replaced APK. Without a retained copy or successful
  transitional export, a one-time image download is unavoidable. A bridge itself
  costs a full download; it should not be mandatory.

## Confirmation

`sh android/test/run.sh`, `sh android/test/pair.sh`, `android/test/offline-upgrade.sh`,
`tests/integration/android-catalog-feed.test.js` and
`tests/integration/android-resources.test.js`.

## More Information

[Build, migration and rollout](../README.md) · [Local verification](../catalog-verification.md)
