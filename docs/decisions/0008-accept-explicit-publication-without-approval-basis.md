---
status: accepted
date: 2026-08-22
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Accept explicit publication without an approval-basis field

## Context and Problem Statement

The source registry blocks publication until an exact canonical source has an `approved` entry. The validator checks source identity and approval status but does not require or consume an `approvalBasis` field. Hui explicitly instructed cto to publish the reviewed `mzLUHqZ6YFE` routine and decided that a separate approval-basis field is unnecessary.

## Considered Options

* Require Hui to provide a categorized approval basis before every publication
* Treat Hui's explicit publication instruction for an exact source as the registry decision, without an `approvalBasis` field
* Remove the source registry and let Qwen approval authorize publication

## Decision Outcome

Chosen option: "Treat Hui's explicit publication instruction for an exact source as the registry decision, without an `approvalBasis` field", because it records the accountable publication decision without inventing metadata that the deterministic gate does not use.

Hui's explicit publication instruction is sufficient for the exact source-registry decision. No `approvalBasis` field is required. The registry still records the canonical source identity, `status: approved`, who instructed publication, the date, and an opaque evidence reference.

This does not bypass Qwen evidence approval, private-input and reviewed-draft hashes, schema validation, source availability checks, exact YouTube identity checks, deterministic promotion, or output rereading. Extraction or Qwen review alone still does not authorize publication.

### Consequences

* Good, because the registry reflects the real decision without demanding a fabricated category.
* Good, because publication still requires an explicit instruction for the exact source.
* Good, because every evidence and integrity gate remains independent.
* Bad, because the registry does not explain a legal or licensing rationale.
* Bad, because future teams must consult the opaque evidence reference if they need the original authorization context.

## Confirmation

`tests/integration/content-pipeline.test.js` verifies promotion with an approved exact source entry that omits `approvalBasis`. `tests/integration/agent-contract.test.js` verifies the standing policy. `tests/e2e/catalog.spec.js` verifies the published pilot appears in the generated catalog.

## More Information

* [Qwen evidence review decision](0006-use-qwen-evidence-review-for-routines.md)
* [Content workflow](../content-workflow.md)
