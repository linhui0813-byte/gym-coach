---
status: accepted
date: 2026-09-01
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
partially-superseded-by: 0025-amend-one-rejected-preview-with-missing-leading-exercise.md
---

# Bound exact-source evidence recovery without another Hui checkpoint

## Context and Problem Statement

An exact-source publication run sent an official transcript to the read-only extractor before visual evidence acquisition was complete. The extractor truthfully returned `NEEDS_TRANSCRIPT`, but the standing one-extraction limit made the already-authorized observation unusable for a final candidate. Wording-only tests required that recoverable result to become `BLOCKED`, so a safe evidence transition became an avoidable user interruption.

The workflow must distinguish a recoverable transcript limitation from final evidence insufficiency without allowing repeated sampling, another source, another observation session, or guessed workout facts. Hui has separately retained the production-faithful approval under ADR 0019 as the only planned Hui checkpoint.

## Considered Options

* Keep one extractor completion and depend on cto to inspect transcript sufficiency before calling it
* Run the extractor repeatedly until a candidate appears
* Add one deterministic, bounded evidence-escalation transition

## Decision Outcome

Chosen option: "Add one deterministic, bounded evidence-escalation transition", because the extractor's structured result is the most direct signal that readable language evidence omits required visual facts, while a hard cap preserves fail-closed behavior.

One exact-source run permits one transcript or caption extraction. A readable transcript or caption that lacks visual identity or ordered structure returns `NEEDS_OBSERVATION`. That exact result may open the already-authorized observation session and one observation-based extraction. The second completion is not a general retry: it must use the same canonical video ID and the exact timestamped observation artifact, and it cannot follow any other status.

Missing or unreadable input remains `NEEDS_TRANSCRIPT`. Readable notes or manual observation that still cannot support required identity or ordered structure return `INSUFFICIENT_EVIDENCE`, which is terminal. `INVALID_SOURCE`, `SCHEMA_FAILED`, observation failure, identity mismatch, path escape, another observation request, or a third extractor completion also stop fail-closed.

`npm run evidence:route` validates the exact video and private evidence paths, parses the strict extractor envelope, and returns one action: `IMPORT_DRAFT`, `OBSERVE`, `EXTRACT_OBSERVATION`, or `BLOCKED`. The transition is deterministic and writes no workflow-state file. Existing exact manual-observation evidence resumes directly at the one final extraction without recollecting the transcript or replaying the video. A legacy transcript `NEEDS_TRANSCRIPT` result may use this same bounded recovery so an interrupted in-progress run is not stranded.

No evidence transition asks Hui for permission. The direct production-preview approval established by ADR 0019 remains the only planned Hui checkpoint. Qwen evidence-review and contract-repair limits from ADR 0016 remain unchanged, as do source identity, schema, import, review, media, promotion, Git, and deployment boundaries.

### Consequences

* Good, because recoverable transcript insufficiency no longer terminates an authorized run.
* Good, because a deterministic route and explicit statuses separate intermediate and terminal evidence states.
* Good, because existing observation artifacts make resume idempotent without another browser session.
* Good, because the one-plus-one extractor cap prevents sampling until a candidate appears.
* Bad, because the extractor envelope and evaluation fixtures gain two statuses.
* Bad, because one visually dependent source may consume two extractor completions.
* Bad, because final evidence can still block publication when the source does not show a publishable routine.

## Confirmation

`tests/unit/publication-evidence-state.test.js` verifies every transition and invalid status/input pair. `tests/integration/publication-evidence-route.test.js` invokes the real CLI against confined artifacts and proves no state write. `tests/integration/agent-contract.test.js`, `tests/integration/publish-routine-skill.test.js`, and `tests/integration/decision-records.test.js` verify aligned authority, lifecycle, and the single planned preview checkpoint.

## More Information

* [Production-faithful preview decision](0019-require-production-faithful-preview-before-promotion.md)
* [Bounded Qwen reviews](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Official transcript proposal](0005-capture-official-youtube-transcripts-with-ego-browser.md)
* [Content workflow](../content-workflow.md)
