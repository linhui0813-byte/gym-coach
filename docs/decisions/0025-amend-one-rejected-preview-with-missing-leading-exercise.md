---
status: accepted
date: 2026-09-03
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Amend one rejected preview with one missing leading exercise

## Context and Problem Statement

The production-faithful preview for exact source `lfXhMCOfMqw` exposed an evidence omission before publication. The accepted observation and first Qwen review begin with Standing single-leg curl at 00:58, but Hui identified a distinct exercise beginning at 00:47 and supplied one PNG for that missing exercise plus a second PNG for Standing single-leg curl. Hui rejected the six-exercise preview and explicitly authorized a bounded second observation of the same source around that transition.

The second observation used isolated Ego Browser task space 14, verified the canonical video identity and 676.861-second duration, and inspected 00:44 through 01:30 without retaining screenshots. It established a **Standing machine calf raise** from 00:47 through approximately 00:59, curl setup by 01:03, and active Standing single-leg curl by 01:05. The task space closed successfully and all temporary frames were deleted. Existing accepted routes can replace media for an existing target or correct limited fields on one existing exercise, but they cannot insert a leading exercise, shift six ordered targets, or correct the overlapping first evidence window.

The decision is whether this rejected preview may enter one audited amendment that preserves the original evidence, review, media, and preview history while using the run's remaining ordinary evidence-review call.

## Considered Options

* Keep the six-exercise draft and ignore the source-evidenced leading exercise
* Hand-edit the approved draft, review, and media ordering without another Qwen review
* Abandon the current run and restart with reset observation, extraction, review, and capture budgets
* Permit one rejected-preview leading-exercise amendment bound to the completed observation, remaining Qwen review, and Hui's two supplied PNGs

## Decision Outcome

Chosen option: "Permit one rejected-preview leading-exercise amendment bound to the completed observation, remaining Qwen review, and Hui's two supplied PNGs", because it repairs the exact omission without discarding the audit trail or reopening general retries.

The route is named `rejected_preview_leading_exercise_amendment`. It is available only for this source-evidenced `manual_observation` run when all of these conditions hold: exactly one Qwen evidence review is accepted; no goal correction, semantic correction, contract repair, or prior preview amendment exists; the media manifest is version 2 with capture invocation count 2; the six-exercise production preview with composite digest `ddc818a83099affb1c97327974cebdab7ea92f5ee16e91b73a39502cf3cd491a` was handed to Hui and rejected; Hui supplied exact PNGs for the missing exercise and Standing single-leg curl; and the completed second observation matches the canonical source, bounded time range, closed task space, and no-retained-media requirements above. A mismatch or broader state fails before writing.

`npm run leading-exercise-amendment:prepare` must archive and hash the original manual observation, draft, accepted review, candidate manifest and images, rejected preview manifest, and prior direct-Hui replacement rollback before creating the amendment. It may make only these evidence and draft changes:

* Insert **Standing machine calf raise** as exercise 1 with evidence window 47-59 seconds, source-unknown sets and repetitions, `perSide: false`, and the observed cue to stand on the forefoot platform under the shoulder pads, raise the heels, and lower them under control.
* Move Standing single-leg curl to exercise 2 and change only its evidence start from 58 to 63 seconds; its evidence end, name, cue, prescription, and `perSide` value remain unchanged.
* Shift the existing exercises 2-6 to positions 3-7 without changing their names, evidence windows, cues, prescriptions, or other semantics.
* Apply only the required aggregate, lifecycle, review-pointer, and provenance-hash changes caused by the insertion and reordered target identities.

Title, source identity, difficulty, workout type, goals, duration, blocks, set and repetition values, rest values, and unrelated metadata remain unchanged. Another inserted exercise, another changed evidence window, a changed existing semantic field outside this allowlist, or any stale hash is terminal.

The amended input and draft consume the run's second and final ordinary evidence-review call. Qwen receives exactly those two files through `cc-suite` with read-only access. `npm run review:accept -- --leading-exercise-amendment <amendment-audit>` must verify the original approval, rejected preview digest, observation audit, exact targets and hashes, two unique evidence-review jobs, and semantic allowlist. A semantic rejection, unavailable Qwen, malformed output, unexpected access, wrong target, wrong hash, or another evidence-review request is terminal. A semantically approved contract-only defect may use only the existing ADR 0016 repair path within the unchanged absolute four-completion ceiling.

After approval, `npm run leading-exercise-amendment:rebind` must create an amendment-bound media manifest and archive the pre-amendment candidate tree. It preserves exact image bytes, crop descriptors, and provenance while remapping Hui's Standing single-leg curl PNG from target 1-1 to 1-2 and shifting the previous targets 1-2 through 1-6 to targets 1-3 through 1-7. The new target 1-1 must be filled only by Hui's supplied 905-by-589 PNG with SHA-256 `a8d0031c3813d0625bff7cd87317209f5087149ebe115f7e925e2d50e12faaf5` through deterministic `direct_hui_supplied` handling. The curl image must retain SHA-256 `5630a0805fde545684b989d44ae9b44dc78975b749a020f6b4e308df9bbbd0ef`. No browser capture invocation is added.

The rejected preview digest remains invalid and auditable. The workflow then rebuilds the production-faithful preview twice, requires byte-identical manifests, repeats desktop and 390-pixel Ego Browser QA, and returns the new composite digest to Hui at the same unfinished approval checkpoint. Only Hui's explicit approval of that new digest permits joint routine and media promotion.

This route authorizes no third observation, extractor completion, goal correction, semantic correction, general media capture, image search, video or audio download, human evidence approval, additional source, commit, push, pull request, merge, or deployment. If accepted, this decision partially supersedes ADR 0019's rejected-preview return boundary and ADR 0020's single-observation limit only for this exact audited amendment. All other limits remain unchanged.

### Consequences

* Good, because the final routine can include the source-evidenced leading exercise instead of publishing a known omission.
* Good, because the original observation, Qwen approval, supplied-image replacement, rejected preview, and capture history remain immutable and auditable.
* Good, because the amendment uses the already available second evidence-review call and adds no media-capture invocation.
* Good, because deterministic remapping preserves all unaffected image bytes and semantics.
* Bad, because the pipeline gains another amendment audit, review-acceptance mode, and media-manifest state.
* Bad, because a rejected second evidence review or incorrect supplied-image hash ends this publication run.
* Bad, because the route is intentionally source- and defect-specific rather than a general post-review editing mechanism.

## Confirmation

`tests/integration/rejected-preview-leading-exercise-amendment.test.js` must verify eligibility, immutable archives, the exact evidence and draft allowlist, two-job accounting, terminal semantic rejection, deterministic target shifting, both supplied-image hashes, zero added capture invocations, digest invalidation, and replay guards. Existing evidence-review, media-capture, prepublish-preview, agent-contract, skill-contract, decision-record, content-validation, build, coverage, and E2E lanes must remain green.

## More Information

* [Bounded Qwen evidence reviews](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Production-faithful preview](0019-require-production-faithful-preview-before-promotion.md)
* [Bounded exact-source evidence recovery](0020-bound-exact-source-evidence-recovery.md)
* [Captured-frame semantic correction](0021-correct-one-captured-frame-semantic-mismatch.md)
* [Rejected-preview evidence amendment](0023-amend-one-rejected-preview-after-bounded-reobservation.md)
* [Content workflow](../content-workflow.md)
