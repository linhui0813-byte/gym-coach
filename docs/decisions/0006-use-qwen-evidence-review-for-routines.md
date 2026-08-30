---
status: superseded
date: 2026-08-21
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
supersedes: 0003-keep-fitness-extraction-read-only.md
superseded-by: 0016-bound-qwen-reviews-and-contract-repairs.md
---

# Use Qwen evidence review for routines

## Context and Problem Statement

The extractor is already read-only and deterministic commands control file writes, but the accepted workflow also required a person to compare every routine field with its source. Hui has decided that routine-by-routine human review should not be required. The replacement must keep private-file scope, evidence quality, model authority, and publication mechanically bounded.

## Considered Options

* Keep mandatory human routine review
* Let Qwen review and publish routines directly
* Let Qwen perform a read-only evidence review, then require deterministic acceptance and promotion

## Decision Outcome

Chosen option: "Let Qwen perform a read-only evidence review, then require deterministic acceptance and promotion", because it removes the manual review queue without giving a model file-write or publication authority.

No human routine review is required. After deterministic import, the orchestrating Codex session sends exactly the authorized source input and imported draft to Qwen through cc-suite for one read-only evidence review. A request from Hui to extract an exact source authorizes this one review of those two exact files; it does not authorize other files, automatic retries, source approval, or publication.

Qwen must return the strict result defined in `docs/qwen-routine-review-prompt.md`. The deterministic review importer verifies the completed cc-suite wrapper, the exact two read targets, the strict output shape, full support for every required check and exercise, and the input and draft hashes. It writes an ignored review record and changes the draft to `reviewed` only after all checks pass.

The workflow fails closed. A rejected, escalated, malformed, incomplete, unavailable, or out-of-scope Qwen result leaves the routine as `draft`. Do not use a human reviewer as a fallback. Source approval remains a separate registry decision, and deterministic promotion requires the matching Qwen approval record before it can write `data/routines/`.

The extractor remains read-only and draft-only. Qwen remains read-only and advisory. Only deterministic commands may import, accept a review, or publish. The static website still has no runtime AI.

### Consequences

* Good, because routine onboarding no longer waits for mandatory human field-by-field review.
* Good, because Qwen cannot edit files or publish and its exact read targets are mechanically checked.
* Good, because the approval record binds the source input, imported draft, reviewed draft, and Qwen job by hashes.
* Good, because source authorization, schema validation, and deterministic promotion remain independent gates.
* Bad, because Qwen availability becomes an onboarding dependency.
* Bad, because a false rejection or escalation leaves a routine in draft until a later, separately authorized extraction or review attempt.
* Bad, because two models may share blind spots, so this policy provides evidence consistency rather than a guarantee of fitness safety.

## Confirmation

`tests/integration/qwen-review-pipeline.test.js` verifies exact-target, strict-output, fail-closed, hash-binding, and promotion behavior. `tests/integration/agent-contract.test.js` verifies the standing orchestration policy and Qwen prompt contract. `tests/integration/build-artifacts.test.js` verifies that private inputs, drafts, and review records do not enter production.

## More Information

* [Qwen review prompt](../qwen-routine-review-prompt.md)
* [Content workflow](../content-workflow.md)
* [Catalog decision](0002-build-catalog-from-reviewed-json.md)
* [Superseded extraction decision](0003-keep-fitness-extraction-read-only.md)
