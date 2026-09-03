---
status: accepted
date: 2026-09-02
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0021-correct-one-captured-frame-semantic-mismatch.md
partially-superseded-by: 0023-amend-one-rejected-preview-after-bounded-reobservation.md
---

# Repair one unaccepted semantic correction without erasing its rejected review

## Context and Problem Statement

The first use of the captured-frame semantic-correction route changed a posture description but left the exercise heading unchanged. Qwen's second exact-target evidence review correctly rejected the resulting internal contradiction. The intended fact remains proved by the same manifest-bound frame, but ADR 0021 makes every final Qwen rejection terminal and ADR 0016 permits only two evidence-review calls. The decision is whether one operator-created inconsistency may be repaired without hiding the rejected review or reopening general correction and review retries.

## Considered Options

* Keep the current terminal block even when the same frame proves the intended correction
* Hand-edit the correction bundle and rerun Qwen without recording the rejected review
* Discard the failed correction and restart the exact-source run with reset budgets
* Allow one audited repair of the same unaccepted correction and one third evidence review inside the existing four-completion ceiling

## Decision Outcome

Chosen option: "Allow one audited repair of the same unaccepted correction and one third evidence review inside the existing four-completion ceiling", because it fixes the source inconsistency while preserving the evidence chain, rejected review, and bounded authority.

The recovery is available only when one ADR 0021 correction bundle exists, its correction has not been accepted or rebound, the candidate manifest remains unchanged at version 2 with invocation count 3, and Qwen completed the second exact-target evidence review with verified targets and hashes. The rejected review must support every routine check except `exerciseIdentity`, support every other exercise, reject only the corrected target, and identify an internal inconsistency created by that correction. An unavailable, malformed, escalated, broader, wrong-target, wrong-hash, or unexpected-access result remains terminal.

Hui must explicitly direct the intended factual repair. A deterministic command records that authorization reference and accepts one strict repair request for the same correction target, manifest-bound frame, evidence window, and exercise. It may widen or revise only the existing observation-text replacement and may change only the same exercise's `name`, `notes`, and `prescription.perSide`. It preserves the original reviewed triple, first correction audit, first corrected input and draft, rejected cc-suite wrapper, job IDs, hashes, and completion count in an immutable repair bundle. It cannot change another observation, another exercise, order, timestamps, sets, repetitions, rest, goals, duration, source identity, routine metadata, or media bytes.

The repaired input and draft consume one third and final evidence-review call. Qwen again receives exactly those two targets with read-only access. Review acceptance verifies the original approval, correction audit, rejected wrapper, repair audit, all three unique evidence-review jobs, exact target and file hashes, and the four-completion ceiling. At most one contract-only repair remains available when the third evidence result is semantically approved but structurally malformed. Changing any file or hash does not reset a budget.

If the third evidence review approves, the existing ADR 0021 manifest rebind and target-only fourth capture continue unchanged. A third rejection, broader repair, second repair request, another target, stale byte, missing rejected wrapper, job reuse, or any identity or hash mismatch is terminal. The recovery adds no observation session, extraction, media capture, source, image search, general retry, human evidence approval, or extra preview checkpoint.

If Hui accepts this proposal after reviewing its complete diff, it partially supersedes ADR 0016's two-evidence-review limit and ADR 0021's terminal-rejection clause only for this exact audited repair route. Every other limit and outcome in those records continues unchanged.

### Consequences

* Good, because the standing posture can be represented consistently without discarding or rewriting the failed audit trail.
* Good, because the rejected Qwen review remains counted and independently verifiable.
* Good, because the absolute four-completion ceiling and all media limits remain unchanged.
* Bad, because the content pipeline gains another correction-specific audit record and acceptance mode.
* Bad, because one narrowly classified Qwen rejection becomes recoverable instead of terminal.
* Bad, because any defect in the repaired pair still blocks publication permanently.

## Confirmation

`tests/integration/captured-frame-semantic-correction.test.js` verifies repair eligibility, immutable archived bytes, exact allowed deltas, rejected-review preservation, unique Qwen jobs, completion accounting, acceptance, and terminal second-repair guards. `tests/integration/agent-contract.test.js`, `tests/integration/publish-routine-skill.test.js`, and `tests/integration/decision-records.test.js` verify aligned authority and lifecycle.

## More Information

* [Bounded Qwen reviews and contract repairs](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Captured-frame semantic correction](0021-correct-one-captured-frame-semantic-mismatch.md)
* [Content workflow](../content-workflow.md)
