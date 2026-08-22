---
status: superseded
superseded-by: 0006-use-qwen-evidence-review-for-routines.md
date: 2026-08-21
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
---

# Keep fitness extraction read-only and draft-only

## Context and Problem Statement

Ratified retrospectively. Exercise prescriptions are safety-sensitive facts, and model output is nondeterministic. Extraction therefore needs strict authority boundaries between source interpretation, file writing, human verification, and publication.

## Considered Options

* Allow the extractor to write or publish routine files directly
* Allow the extractor to write drafts but require human promotion
* Let the extractor return one untrusted draft envelope and give all writes to deterministic commands

## Decision Outcome

Chosen option: "Let the extractor return one untrusted draft envelope and give all writes to deterministic commands", because model output must not bypass schema validation, source authorization, or human review.

The extractor uses a read-only sandbox, returns draft status only, keeps unsupported facts `null`, and returns `NEEDS_TRANSCRIPT` when authorized input is missing. The importer owns draft writes; Hui or a trusted reviewer verifies the source; the promotion command alone writes a published record.

### Consequences

* Good, because an extraction mistake cannot directly alter published content or Git state.
* Good, because every write and lifecycle transition has a deterministic validation boundary.
* Bad, because content onboarding requires more explicit steps and human review time.
* Bad, because missing authorized transcripts or notes blocks extraction instead of providing immediate catalog content.

## Confirmation

`tests/integration/agent-contract.test.js` verifies the read-only agent contract. `tests/integration/content-pipeline.test.js` verifies strict envelopes, confined writes, source hashes, review gates, and promotion behavior.

## More Information

* [Content workflow](../content-workflow.md)
* [Routine extractor configuration](../../.codex/agents/routine-extractor.toml)
