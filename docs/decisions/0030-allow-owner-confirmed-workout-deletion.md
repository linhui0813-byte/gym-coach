---
status: accepted
date: 2026-10-24
decision-makers: Hui
consulted: cto
informed: Project contributors
partially-supersedes: 0029-sync-private-workouts-with-google-and-firebase.md
partially-superseded-by: 0031-allow-private-workout-ordering.md
---

# Allow owner-confirmed deletion of saved workouts

## Context and Problem Statement

After confirming version 2.1.0 works on phone and PC, Hui requested a Delete button in My Workouts. ADR 0029 allowed creating and reading private snapshots but denied deletion. This decision changes only that deletion restriction; the snapshot format, prohibition on updates, Google ownership, public catalog and static hosting stay unchanged. On 2026-10-24 Hui tried the isolated demo and said, “Good, it is working. Deploy it.” This accepts the demonstrated owner-only deletion design and authorizes its release.

## Considered Options

* Delete one owner-selected snapshot after a named confirmation.
* Retain deleted snapshots behind a soft-delete field or trash collection.
* Keep snapshots permanently and provide no Delete action.

## Decision Outcome

Chosen option: "Delete one owner-selected snapshot after a named confirmation", because it directly implements the requested action without retaining hidden workouts or adding a data migration. A signed-in Google user may delete only `users/{their uid}/workouts/{selected id}`. All updates and other-account deletions remain denied. Success is shown only after the server acknowledges deletion; failures/timeouts retain the last confirmed list and allow retry. Account changes invalidate old confirmations and results. Connected clients observe deletion through the existing listener.

Browser-only deletion affects only the selected local snapshot, preserving the current selection and other local workouts. Cloud deletion leaves local import originals untouched. Confirmation explains that distinction and that deletion cannot be undone. Explicitly importing a retained local original later can recreate its online copy; nothing imports automatically.

### Consequences

* Good, because users can remove unwanted workouts on phone or PC and connected devices converge on the server-confirmed list.
* Good, because existing payloads and ownership boundaries need no migration or new backend.
* Bad, because confirmed deletion has no undo, and online deletion requires connectivity.
* Bad, because a separate browser-only original may still exist until its owner removes it locally.

## Confirmation

Use `npm run test:firebase:coverage` for owner-only deletion, immutable updates, retries and independent clients. Use the workout-deletion controller/workspace suites for confirmation, errors, stale accounts and preserved local data. Verify desktop/390px interaction and focus in Ego Browser before handoff.

## More Information

* [ADR 0029](0029-sync-private-workouts-with-google-and-firebase.md)
* [Delivery plan](../../plans/delete-saved-workouts-2.2.0.md)
