---
status: accepted
date: 2026-09-02
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0019-require-production-faithful-preview-before-promotion.md, 0021-correct-one-captured-frame-semantic-mismatch.md, 0022-repair-one-unaccepted-semantic-correction.md
---

# Amend one rejected preview after bounded re-observation

## Context and Problem Statement

The first production-faithful preview for one exact-source run exposed two source-evidence defects after the ADR 0021 correction and ADR 0022 repair had already completed: the fourth exercise was performed seated rather than standing, and a fifth resistance exercise beginning at 21:49 was omitted. Hui rejected that preview, supplied a replacement image for the seated fourth exercise, and explicitly authorized one second Ego Browser observation of the same video from 21:49 through the end, with transient screenshots only and no reviewed-routine or persisted-media change before this decision is accepted.

That bounded observation reached the exact 36:09 end and found one omitted **standing bent-over low-cable rope row**. The working set is visible at approximately 21:49-22:02, followed by coaching and demonstrations of the same movement through approximately 25:08; the rest of the video contains posing and discussion rather than another resistance exercise. ADR 0021 makes another semantic mismatch terminal, ADR 0022 permits only its one inconsistency repair, and the current media manifest has already consumed its conditional fourth capture invocation. The decision is whether this rejected preview may enter one auditable evidence amendment without restarting the run or resetting its budgets.

## Considered Options

* Keep the current terminal block and abandon this publication run
* Restart the exact-source run and reset its extraction, review, observation, and capture budgets
* Hand-edit the reviewed draft and media without another Qwen evidence review
* Allow one rejected-preview evidence amendment bound to the completed second observation, one fourth and final Qwen evidence review, Hui's supplied fourth-exercise image, and one new-target-only capture

## Decision Outcome

Chosen option: "Allow one rejected-preview evidence amendment bound to the completed second observation, one fourth and final Qwen evidence review, Hui's supplied fourth-exercise image, and one new-target-only capture", because it repairs the exact defects Hui found while preserving the prior evidence, rejected preview, reviews, hashes, and absolute completion limits.

The route is named `rejected_preview_evidence_amendment`. It is available only when all of these conditions hold: the routine is source-evidenced from `manual_observation`; one ADR 0021 correction and one ADR 0022 repair already exist; their third evidence review is accepted; the version-4 media manifest has invocation count 4; a production-faithful preview was handed to Hui and explicitly rejected; and Hui explicitly authorized one bounded second observation of the same canonical video suffix. The observation must use a separate Ego Browser task space, cover the authorized timestamp through the exact end, keep screenshots transient, persist no media, and close successfully. It authorizes no third observation.

`npm run preview-amendment:prepare` must verify that complete chain before writing. It archives the current manual observation, reviewed draft, accepted review, version-4 media manifest, rejected preview manifest, and their hashes. It then permits exactly two evidence changes: revise the existing fourth exercise to **Seated single-arm high-cable pulldown**, changing only its `name`, posture-specific `notes`, and `prescription.perSide`; and append one fifth exercise, **Standing bent-over low-cable rope row**, with the observed evidence window, source-unknown prescription values, and `perSide: false`. It may make only the mechanical aggregate changes required by that addition, including exercise count wording, summary, warnings, lifecycle, review pointer, and provenance input hash. Exercise order 1-3, their evidence and media, all set and repetition values, rest, goals, duration, source identity, title, difficulty, workout type, and unrelated routine metadata remain unchanged.

The amended input and draft consume one fourth and final evidence-review call. Qwen receives exactly those two targets with read-only access. `npm run review:accept -- --preview-amendment` verifies the original approval, ADR 0021 correction audit, ADR 0022 repair audit and rejected wrapper, third accepted wrapper, rejected preview digest, second-observation audit, amendment audit, four unique evidence-review jobs, exact targets and hashes, and total completion count. No contract-only repair remains. Rejection, malformed output, unavailable Qwen, unexpected access, a semantic delta outside the allowlist, or any identity or hash mismatch is terminal.

After that approval, `npm run preview-amendment:rebind` creates a new amendment-bound media-manifest version. It preserves candidate bytes for exercises 1-3, invalidates the previous fourth target, and adds an empty fifth target. Hui's explicitly supplied PNG may replace only the fourth target through the existing deterministic `direct_hui_supplied` path without resizing, re-encoding, image search, download, or capture-budget use. The newly added fifth target may consume exactly one target-only fifth browser-capture invocation; that invocation closes the route whether it succeeds or fails and does not create a general fifth recapture.

The transient screenshots used for observation cannot become candidate media. No reviewed-routine change, candidate copy, or new media capture occurs before this ADR is accepted. After the two media targets are complete, the workflow rebuilds the production-faithful preview twice, performs desktop and 390-pixel QA, and returns to the same still-unfinished Hui preview checkpoint with a new composite digest. The rejected digest remains invalid and auditable. Only Hui's explicit approval of the new digest permits joint routine and media promotion.

This route adds no new source, transcript extraction, extractor completion, goal correction, contract repair, general recapture, human evidence approval, image search, video or audio download, commit, push, pull request, merge, or deployment authority. If accepted, this decision partially supersedes ADR 0016's evidence-review limit, ADR 0019's capture boundary, ADR 0021's terminal second-mismatch and fourth-capture clauses, and ADR 0022's terminal post-repair clause only for this exact audited route. Every other boundary remains unchanged.

### Consequences

* Good, because the preview checkpoint can perform its intended job: source and media defects found by Hui are corrected before publication.
* Good, because the second observation, all earlier reviews, the rejected preview digest, and the exhausted capture history remain preserved and verifiable.
* Good, because the absolute four-completion Qwen ceiling remains unchanged and no contract repair remains available.
* Good, because unaffected candidate bytes survive while the supplied fourth image and newly captured fifth image have distinct provenance.
* Bad, because the pipeline gains one highly specific amendment audit, acceptance mode, media-manifest version, and target-only fifth-capture state.
* Bad, because the final Qwen completion and fifth capture have no retry or repair path.
* Bad, because another source or media defect still terminates this publication run.

## Confirmation

New preview-amendment integration tests must verify complete eligibility, immutable archives, the exact two evidence changes, aggregate-field allowlisting, four-job accounting, no contract repair, supplied-image provenance, preservation of exercises 1-3, the new-target-only fifth capture, transient-observation exclusion, digest invalidation, and terminal replay guards. Existing semantic-correction, evidence-review, media-capture, preview, agent-contract, skill-contract, decision-record, content-validation, build, coverage, and E2E lanes must remain green.

## More Information

* [Bounded Qwen reviews and contract repairs](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Production-faithful preview](0019-require-production-faithful-preview-before-promotion.md)
* [Exact-source evidence recovery](0020-bound-exact-source-evidence-recovery.md)
* [Captured-frame semantic correction](0021-correct-one-captured-frame-semantic-mismatch.md)
* [Unaccepted semantic-correction repair](0022-repair-one-unaccepted-semantic-correction.md)
* [Content workflow](../content-workflow.md)
