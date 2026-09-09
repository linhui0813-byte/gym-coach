---
status: proposed
date: 2026-09-08
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Capture reviewed point timestamps without inventing exercise ends

## Context and Problem Statement

The routine schema permits a known integer start timestamp with an unknown end. The capture adapter skipped these reviewed exercises, making the required complete preview impossible. Hui explicitly authorized support for verified point timestamps on 2026-09-08. This record documents that implementation direction; formal ADR acceptance remains Hui's decision.

## Considered Options

* Invent an exercise end or repeat extraction to obtain a capture range
* Continue blocking every routine containing a point timestamp
* Capture only within the containing second represented by the reviewed point

## Decision Outcome

Chosen option: "Capture only within the containing second represented by the reviewed point", because it preserves the source's unknown end while respecting the schema's whole-second timestamp precision.

For a nonnegative integer start `s` and null end, request exactly `s` and accept only finite reported player times `s <= t < s + 1`. Keep `evidenceEndSeconds: null` in the draft and capture manifest. This interval is capture precision, not an exercise-duration claim. Reject overrides outside that second. Existing integer ranges remain inclusive at both ends, and missing start timestamps remain uncapturable.

Record the new capture implementation version while retaining prior candidate bytes, reviewed-input hashes, review identity, and invocation counts. The existing one initial capture plus two named recaptures still applies. Point candidates remain subject to the same exact-video, paused-player, native-resolution, nonblank-frame, hash, preview, and direct-Hui approval checks. No new observation, extraction, semantic edit, or publication authority is introduced.

The native-resolution check uses the aspect-preserving video rectangle within the 1920-by-1080 capture viewport. A 1920-by-1012 source fits without enlargement and retains letterbox bars; requiring source pixels for those bars was an implementation defect. Low-resolution sources requiring enlargement still fail. This fix does not replenish exhausted capture counts.

Hui subsequently explicitly requested one additional capture after the resolution repair. That instruction overrides the exhausted allowance for this one operation. A supplied authorization must bind the exact version-2 empty invocation-3 manifest, source identity, and reviewed input hashes. Archive the prior bytes and authorization, reserve invocation 4 before any frame work, and retain completion or failure status. The same authorization cannot be reused. Preview preparation verifies this archive before accepting invocation 4. After the fourth invocation failed at the browser screenshot transport, Hui explicitly requested a further retry. One new authorization may bind that failed fourth manifest and its unchanged archive to reserve invocation 5. Verify both authorization records recursively, permit no reused reference, and preserve the failed fourth status. When the same retry produces only the player cover overlay, one named corrective pass may replace those exact candidates as invocation 6 after activating the visible Play control. Archive the rejected PNG bytes and invocation-5 manifest, bind the explicit `player_cover_overlay` reason, verify the entire chain at preview preparation, and permit no seventh invocation. This completes the current user-requested retry without a new permission checkpoint. This is not an automatic reset, and it does not change existing correction routes or formal ADR status.

### Consequences

* Good, because source-supported point evidence can produce a complete preview without fabricating workout facts.
* Good, because point and range validation share one bounded timestamp predicate.
* Bad, because a cut within the containing second can still require a named recapture or block the run.

## Confirmation

`tests/integration/exercise-media-capture.test.js` verifies point derivation, null preservation, exact-second overrides, out-of-second rejection, and unchanged reviewed bytes. `tests/integration/exercise-media-player.test.js` verifies player bounds and real decoded-resolution behavior. The live exact-source run verifies actual candidate pixels before preview handoff.

## More Information

* [Production-faithful preview](0019-require-production-faithful-preview-before-promotion.md)
* [Recovery implementation plan](../../plans/media-and-grok-preview-recovery.md)
