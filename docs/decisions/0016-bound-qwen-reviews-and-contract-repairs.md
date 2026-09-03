---
status: accepted
date: 2026-08-30
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
supersedes: 0006-use-qwen-evidence-review-for-routines.md, 0014-complete-publish-routine-under-standing-delegation.md
partially-superseded-by: 0021-correct-one-captured-frame-semantic-mismatch.md, 0022-repair-one-unaccepted-semantic-correction.md, 0023-amend-one-rejected-preview-after-bounded-reobservation.md, 0024-preserve-unrepresentable-source-goals.md
---

# Bound Qwen evidence reviews and contract-only repairs

## Context and Problem Statement

One exact-source run exposed two distinct failure classes. The first Qwen evidence review correctly rejected an unsupported inferred goal. After the draft represented that source-unknown goal as `goals: []`, the second review approved every fact but returned flattened exercise order values where the version-1 contract required block-local values. Deterministic acceptance correctly failed, but the shared two-call limit left no path to repair a result whose evidence meaning was already approved.

Hui asked whether Qwen calls should become unlimited. Qwen Code and cto independently rejected unlimited retries because repeated sampling can hide prompt or schema defects, weaken the meaning of approval, drift across unchanged evidence, and create unbounded cost and latency.

## Considered Options

* Keep one undifferentiated two-call limit
* Allow unlimited Qwen calls until deterministic acceptance passes
* Keep semantic evidence review bounded and add a separate bounded contract-only repair track

## Decision Outcome

Chosen option: "Keep semantic evidence review bounded and add a separate bounded contract-only repair track", because evidence correction and mechanical re-serialization have different authority and failure conditions.

One exact-source publication run permits at most two evidence-review calls: the initial review and one goal-only corrected review. The correction opens only after a completed exact-target first result supports every non-metadata check and every exercise and identifies only unsupported goal values. cto may remove only those values, preserve the authorized input and every other draft field, re-import the exact pair, and run the final evidence review. Target or hash mismatch, unexpected access, malformed output, unavailable Qwen, another correction field, or a broader rejection never qualifies. The evidence-review budget does not reset inside the run.

A completed evidence result may open at most two contract-repair completions only when deterministic classification establishes all of these facts: the result verdict is `approve`; every named check and exercise is supported; blocked reasons are empty; the exact two evidence targets and tool boundary passed; and every rejection is a typed mechanical contract defect. Each repair is prompt-only with zero tools and receives the existing evidence result, review schema, and machine-readable failure signatures. It receives no source file, draft file, browser, command, or outside knowledge.

The deterministic importer preserves the original evidence job as the reviewer of record. It accepts a repaired result only when every semantic field is byte-equivalent as parsed JSON and only rejected structural fields changed. An identical failure signature stops immediately. Any semantic delta, unexpected tool, malformed wrapper, integrity failure, or exhausted budget returns `BLOCKED`. There is no human reviewer fallback.

One exact-source run has an absolute maximum of four Qwen completions: at most two evidence-review calls and at most two contract-repair completions. Bounded same-session transport resumes inside one cc-suite job are recovery attempts, not additional completed reviews, and retain cc-suite's existing limit. A changed draft or evidence hash does not create a new budget inside the same run.

Review schema version 2 removes the redundant model-authored exercise `order` field. The deterministic importer binds exercise checks by flattened draft position and exact exercise name. Correct legacy version-1 results remain acceptable; a version-1 order-only defect may enter the bounded repair track and must finish as a strict version-2 result.

All other boundaries from ADR 0006 and ADR 0014 continue unchanged: Qwen remains read-only and advisory; deterministic commands retain acceptance and publication authority; source approval, exact targets, hashes, schema, observation, media capture, exact-byte approval, verification, and collision checks remain fail-closed; and commit, push, pull request, merge, and deployment require separate authority.

### Consequences

* Good, because semantic approval cannot be sampled until it passes.
* Good, because a mechanically invalid but semantically approved result has a bounded recovery path.
* Good, because the version-2 contract removes the redundant field that caused the observed mismatch.
* Good, because zero-tool repair, semantic equality, stable signatures, and the absolute cap are mechanically auditable.
* Bad, because the importer and review record now support two result versions and an optional repair envelope.
* Bad, because a second distinct mechanical defect may consume the final repair completion and still leave the run blocked.
* Bad, because Qwen availability remains a publication dependency.

## Confirmation

`tests/integration/qwen-review-pipeline.test.js` verifies schema-version-1 compatibility, direct schema-version-2 acceptance, prompt-only repair, semantic equality, tool rejection, repair caps, repeated-signature stopping, persisted audit metadata, and promotion. `tests/integration/agent-contract.test.js`, `tests/integration/publish-routine-skill.test.js`, and `tests/integration/decision-records.test.js` verify the authority and lifecycle contract. Run the Skill Creator validator, content validation, production build, unit and integration coverage, and E2E tests before handoff.

## More Information

* [Qwen evidence review prompt](../qwen-routine-review-prompt.md)
* [Qwen contract repair prompt](../qwen-routine-contract-repair-prompt.md)
* [Content workflow](../content-workflow.md)
* [Superseded Qwen review decision](0006-use-qwen-evidence-review-for-routines.md)
* [Superseded standing publication decision](0014-complete-publish-routine-under-standing-delegation.md)
