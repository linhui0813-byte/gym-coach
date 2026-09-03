---
status: accepted
date: 2026-09-02
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0019-require-production-faithful-preview-before-promotion.md
partially-superseded-by: 0022-repair-one-unaccepted-semantic-correction.md, 0023-amend-one-rejected-preview-after-bounded-reobservation.md
---

# Correct one captured-frame semantic mismatch without expanding general retries

## Context and Problem Statement

An exact-source run exhausted its ordinary capture budget and then showed that one accepted observation statement described the coach's posture rather than the exercising person's posture. More capture attempts could not repair the reviewed routine because every candidate was required to match the same incorrect exercise identity. The decision is whether to increase the general recapture limit or add one auditable correction path for a semantic mismatch proved by an already manifest-bound frame.

## Considered Options

* Increase the run to one initial capture plus five general recapture passes
* Keep one initial media-capture run and at most two named recapture passes, then allow one tightly bounded semantic correction and one conditional target-only fourth invocation
* Increase the ordinary limit to three recaptures and also add the semantic correction path
* Keep the current design and fail closed on every post-review semantic mismatch

## Decision Outcome

Chosen option: "Keep one initial media-capture run and at most two named recapture passes, then allow one tightly bounded semantic correction and one conditional target-only fourth invocation", because a semantic mismatch is a content-integrity defect rather than a frame-quality problem. This does not authorize five general recaptures.

The proposed route is named `captured_frame_semantic_correction`. It is available only to a source-evidenced routine derived from `manual_observation`, after Qwen approved that exact input and draft and `npm run media:capture` persisted the contradictory frame in the exact reviewed manifest. The request names one existing block-exercise target, its exact candidate SHA-256 and reported timestamp, one exact observation-text replacement, and the corrected exercise `name`, `notes`, and `prescription.perSide` value.

`npm run semantic-correction:prepare` verifies the reviewed triple, accepted review, manifest binding, candidate bytes, and unchanged evidence window before any write. It archives the original input, reviewed draft, accepted review, and their hashes; creates a corrected private input; changes only the named exercise fields, lifecycle, review pointer, and required provenance input hash; and writes one immutable correction audit. Exercise order, evidence timestamps, set and repetition values, rest, blocks, goals, duration, source identity, routine metadata, and every other exercise remain unchanged. A second target, another correction request, stale bytes, a path escape, or a broader change fails closed.

The corrected input and draft consume the run's second and final evidence-review call. Qwen still reads exactly two targets and remains advisory. `npm run review:accept -- --semantic-correction ...` verifies the immutable audit, original review job, corrected hashes, exact target set, and the combined completion count. A final goal-only approval separately uses `--goal-correction <initial-wrapper>` so its accepted review durably records and counts that first rejection. The ADR 0016 absolute maximum of four Qwen completions does not reset; any earlier goal-only correction leaves no evidence-review authority for this route, and contract repair remains limited by the remaining absolute budget.

After approval, `npm run semantic-correction:rebind` changes the candidate manifest to version 4, binds it to the corrected reviewed triple, preserves every unaffected entry and image byte, archives the original contradictory candidate, and removes only the corrected target. The manifest then permits exactly one `npm run media:capture -- --replace <same-target>` call. That call is one conditional target-only fourth invocation, closes the correction route whether capture succeeds or fails, and never opens a fifth invocation. Preview and direct Hui-supplied replacement accept version 4 only after the corrected target is complete and every audit, review, manifest, and image binding matches.

Another semantic mismatch, Qwen rejection, unavailable Qwen, exhausted completion budget, a failed correction capture, a changed non-allowlisted field, or any identity/hash mismatch returns `BLOCKED`. The route adds no observation session, extractor completion, outside source, image search, video or audio download, general retry, or extra Hui checkpoint. ADR 0019's production-faithful preview and direct Hui approval remain required. Commit, push, pull request, merge, and deployment remain separately authorized.

If Hui accepts this proposal after reviewing its complete diff, it supersedes the correction and capture-exhaustion clauses in ADR 0016 and ADR 0019; all other outcomes in those records continue unchanged.

### Consequences

* Good, because additional capture authority exists only when capture revealed a content error that capture alone cannot fix.
* Good, because original evidence, draft, review, candidate, hashes, Qwen job count, and corrected values remain auditable.
* Good, because unaffected candidate bytes survive the correction without recapture or re-encoding.
* Good, because the absolute Qwen and media limits remain mechanically enforceable.
* Bad, because review acceptance and candidate manifests gain a correction-specific version and provenance record.
* Bad, because the correction depends on cto's factual reading of one bound frame; Qwen reviews the corrected written evidence and draft but does not inspect the frame pixels.
* Bad, because any second semantic error still blocks the publication run.

## Confirmation

`tests/integration/captured-frame-semantic-correction.test.js` verifies correction preparation, immutable rollback bytes, Qwen budget preservation, media rebinding, and the exact fourth-capture boundary. `tests/integration/prepublish-preview.test.js` verifies completed version-4 preview and direct Hui-supplied replacement. `tests/integration/agent-contract.test.js`, `tests/integration/exercise-media-capture-workflow.test.js`, `tests/integration/publish-routine-skill.test.js`, and `tests/integration/decision-records.test.js` verify aligned authority and lifecycle.

## More Information

* [Bounded Qwen reviews and contract repairs](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Production-faithful preview](0019-require-production-faithful-preview-before-promotion.md)
* [Exact-source evidence recovery](0020-bound-exact-source-evidence-recovery.md)
* [Content workflow](../content-workflow.md)
