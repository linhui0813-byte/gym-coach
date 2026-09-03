---
status: accepted
date: 2026-09-03
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md
---

# Preserve unrepresentable source goals as empty controlled values

## Context and Problem Statement

The routine schema permits only five controlled goal values: `conditioning`, `endurance`, `hypertrophy`, `mobility`, and `strength`. An exact source can state a real training purpose that none of those values faithfully represents, such as retaining muscle while reducing body fat and explicitly not training for new muscle growth. The current Qwen prompt allows an empty `goals` array only when the source states no goal, so it blocks truthful drafts whose goals cannot be represented by the controlled vocabulary.

The decision affects the content-trust boundary established by ADR 0016: should publication invent or broaden a controlled value, expand the public vocabulary, block the routine, or preserve the source goal as an acknowledged but unrepresentable omission?

## Considered Options

* Add `fat-loss` or `body-composition` to the public controlled vocabulary now
* Map the source purpose to the closest existing value, such as `hypertrophy` or `conditioning`
* Keep blocking every routine whose stated source goal has no controlled representation
* Preserve goals that cannot be represented by the controlled vocabulary as `goals: []`, with explicit extraction provenance and Qwen verification

## Decision Outcome

Chosen option: "Preserve goals that cannot be represented by the controlled vocabulary as `goals: []`, with explicit extraction provenance and Qwen verification", because truthful omission is safer than inventing a semantic match and does not expand the public filter contract without evidence that a new category is broadly useful.

The extractor may emit `goals: []` in either of two cases: the authorized source states no training goal, or it states only goals that have no faithful match in the current controlled vocabulary. In the second case, extractor provenance must explicitly record that a source goal was present but unrepresentable. It must not map a source statement to a contradictory value; for example, an explicit statement that training is not intended to grow muscle cannot become `hypertrophy`.

The Qwen evidence prompt must include the exact current controlled goal vocabulary. Qwen may support an empty goal list only when the source establishes the workout and either states no goal or states no goal that can be represented faithfully by that list. Qwen must reject an empty list when the source clearly supports one or more controlled values, and must reject any populated goal that the source does not support.

The existing goal-only correction remains limited to removing unsupported populated goal values. It does not add goals, translate free text into an enum, or repair an empty goal list. All exact-target, hash, review-budget, no-human-fallback, and deterministic acceptance boundaries from ADR 0016 remain unchanged.

Every Qwen evidence-review invocation whose contract requires JSON must request `--result-format json-object`. The cc-suite runner may perform only its existing bounded same-session format recovery; malformed output remains unacceptable and does not create a new semantic-review allowance.

### Consequences

* Good, because the catalog can preserve a source-evidenced routine without mislabeling its training purpose.
* Good, because the public vocabulary and filter behavior remain unchanged until a separately justified vocabulary decision exists.
* Good, because Qwen still checks whether the empty list is honest rather than treating every blank as valid.
* Good, because strict JSON-object mode prevents explanatory prose from invalidating an otherwise structured review without weakening deterministic acceptance.
* Bad, because a source-stated purpose may be absent from public goal filters and visible structured metadata.
* Bad, because the extractor must distinguish an unstated goal from a stated but unrepresentable goal in provenance.
* Bad, because the review prompt must stay synchronized with the controlled vocabulary.

## Confirmation

`tests/integration/agent-contract.test.js` verifies that the extractor and Qwen contracts distinguish unstated goals, unrepresentable goals, supported controlled values, and contradictory mappings. It also verifies that every current controlled goal appears in the review prompt.

`tests/integration/publish-routine-skill.test.js` verifies that the exact-source review invocation requires `--result-format json-object` while preserving the existing review and repair budgets.

`tests/integration/decision-records.test.js` verifies this decision's lifecycle, partial-supersession link, and decision index entry.

## More Information

* [Bounded Qwen evidence reviews](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Source-unknown prescriptions](0007-preserve-source-unknown-prescriptions.md)
* [Content workflow](../content-workflow.md)
* [Qwen evidence review prompt](../qwen-routine-review-prompt.md)
