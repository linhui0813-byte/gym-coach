---
status: accepted
date: 2026-08-22
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Preserve source-unknown exercise prescriptions

## Context and Problem Statement

The routine schema can represent a missing target with `null`, and the detail page already omits that unknown value. The publication gate nevertheless rejected every `source_only` prescription or `null` target, which encouraged either inventing numbers or withholding an otherwise faithful routine. Hui decided that a video which does not state target repetitions or sets should leave those values blank.

## Considered Options

* Require every published exercise to have numeric targets
* Infer common target values from exercise type or outside knowledge
* Preserve source-unknown targets as `null` and require Qwen to verify that absence against the authorized evidence

## Decision Outcome

Chosen option: "Preserve source-unknown targets as `null` and require Qwen to verify that absence against the authorized evidence", because truthful incompleteness is safer and more useful than invented precision.

Leave target repetitions and sets `null` when the authorized source does not state them. Use `source_only` when no numeric prescription mode is supported. A Qwen-supported absence satisfies the prescription evidence check: Qwen confirms that the blank matches the source rather than treating the blank itself as an error. Do not invent numeric prescriptions to make a routine look complete.

This decision does not weaken the other gates. The source identity, exercise identity and order, claimed timestamps, non-null values, movement cues, safety claims, source approval, exact Qwen targets, hashes, schema, and deterministic promotion must still pass. If the evidence cannot establish whether a claimed exercise occurred, Qwen still rejects or escalates.

### Consequences

* Good, because the public routine can faithfully represent videos that demonstrate exercises without prescribing a complete workout.
* Good, because unknown values render as omitted text instead of zero or guessed numbers.
* Good, because Qwen still checks whether the absence is honest and whether every non-null claim is supported.
* Bad, because some published exercises may require the user to choose their own sets or repetitions.
* Bad, because reviewers must distinguish a supported absence from missing or insufficient evidence.

## Confirmation

`tests/unit/routine-data.test.js` verifies publication accepts schema-valid source-unknown prescriptions. `tests/integration/content-pipeline.test.js` verifies the accepted Qwen review and promotion path preserves the blank values. `tests/integration/agent-contract.test.js` verifies the extractor and Qwen instructions prohibit invention.

## More Information

* [Qwen evidence review decision](0006-use-qwen-evidence-review-for-routines.md)
* [Content workflow](../content-workflow.md)
