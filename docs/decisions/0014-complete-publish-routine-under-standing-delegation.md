---
status: superseded
date: 2026-08-24
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
supersedes: 0012-bind-exercise-stills-by-order.md, 0013-authorize-exact-video-visual-observation.md
superseded-by: 0016-bound-qwen-reviews-and-contract-repairs.md
---

# Complete one publish-routine run under Hui's standing delegation

## Context and Problem Statement

The publication workflow has required separate instructions for visual observation, frame reuse, recapture, and exact-byte media approval. During the `6ex43UgBqx4` run, those pauses repeated decisions Hui intended to delegate to cto and made one publication request behave like a sequence of permission requests. Hui has directed cto to change the boundary so one exact-source publication request can run from beginning to end without asking again, while evidence, model, hash, validation, and external-action gates remain fail-closed.

## Considered Options

* Keep separate permission prompts for observation, capture, recapture, and exact-byte approval
* Let one exact-source publication request authorize one bounded complete local run while keeping deterministic gates
* Remove the permission prompts and also remove the downstream evidence and integrity gates

## Decision Outcome

Chosen option: "Let one exact-source publication request authorize one bounded complete local run while keeping deterministic gates", because it removes repeated human routing without giving models, browser content, or generated media unchecked publication authority.

One explicit request to add, onboard, or publish one canonical YouTube video ID through `$publish-routine` authorizes one complete local publication run without later permission questions. The authority covers source registration, one official-transcript collection attempt, one read-only extraction, exactly one read-only Qwen review, deterministic review acceptance and promotion, bounded visual observation and frame reuse, cto media selection and hash-bound approval, repository validation, catalog generation, build, tests, and local browser QA. Existing exact hash-bound artifacts may be resumed as part of that run; the workflow derives progress from those artifacts and creates no second workflow-state file.

When the transcript does not support the visible workout facts, the publication request authorizes one bounded Ego Browser observation run for that canonical video ID. cto may play the exact video from start to finish, pause or replay segments in the same observation session, inspect rendered pixels, and write factual timestamped `manual_observation` notes under ignored `private-inputs/`. Observation pixels must not be saved to the repository or private evidence. This authority does not cover another source, a second observation session, video or audio download, or retained observation screenshots.

The same publication request authorizes reuse of frames from the exact source for one initial media-capture run and at most two named recapture passes. A recapture pass may target one or more existing ordered exercises and must preserve every unnamed candidate and manifest entry. The three-invocation cap is fixed: a missing or poor candidate after the second recapture pass returns a fail-closed terminal result without asking Hui to expand the run.

cto may inspect the final candidates, select their ordered exercise targets, recompute their SHA-256 hashes, and submit the deterministic approval request with approvalMode: `delegated_cto`. The registry records `approvedBy: "cto under Hui publication delegation"`; it must not claim that Hui inspected exact bytes when cto performed the inspection. `approvalMode: "direct_hui"` remains available only when Hui actually inspected and approved the exact bytes. Any replacement, crop, optimization, or re-encoding changes the bytes and requires a new hash-bound approval within the same capture cap.

This is operational authorization, not a copyright or licensing claim. The source approval evidence reference records Hui's instruction; it does not assert ownership or a license that Hui did not state.

No prompt removal weakens a content gate. Qwen receives exactly the authorized input and imported draft, gets exactly one call, and has no automatic retry or human fallback. Source identity, private evidence, schema, content hashes, Qwen target integrity, collisions, media hashes, deterministic output, production build, test coverage, and browser QA remain fail-closed. A failure produces `PARTIAL` or `BLOCKED` with evidence; it never becomes a permission question inside the run.

The external-action boundary is unchanged: commit, push, pull request, merge, and deployment remain separately unauthorized. Another source or a later fresh publication run requires a new exact-source publication request.

This decision supersedes ADR 0012 and ADR 0013. ADR 0012's order-based image binding, exact-hash checks, private source assets, and static generated output remain in force; its requirement that Hui personally inspect every final byte set is replaced by truthful delegated approval. ADR 0013's private timestamped observation evidence and one-session limit remain in force; its separate per-video permission prompt is replaced by the exact-source publication request.

### Consequences

* Good, because one publication request can reach a truthful local terminal state without repeated permission pauses.
* Good, because observation, capture, recapture, and cto approval have exact identities, run caps, and hashes.
* Good, because the registry distinguishes cto's delegated inspection from Hui's direct exact-byte inspection.
* Good, because Qwen and every deterministic content and verification gate remain unchanged in authority.
* Bad, because cto can choose a visually poor but hash-valid frame; browser QA is the remaining relevance check.
* Bad, because a failed observation session or exhausted recapture cap stops the run instead of seeking extra authority interactively.
* Bad, because operational publication authority does not resolve source licensing questions outside the recorded instruction.

## Confirmation

`tests/integration/exercise-media-approval.test.js` verifies truthful direct and delegated approver modes, exact bytes, and fail-before-write validation. `tests/integration/publish-routine-skill.test.js`, `tests/integration/agent-contract.test.js`, and `tests/integration/decision-records.test.js` verify the no-prompt scope, observation and capture caps, Qwen boundary, ADR lifecycle, and Git/deployment exclusions. Run the Skill Creator validator, `npm run content:validate`, `npm run catalog:build`, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e`.

## More Information

* [Content workflow](../content-workflow.md)
* [Order-bound exercise media](0012-bind-exercise-stills-by-order.md)
* [Exact-video visual observation](0013-authorize-exact-video-visual-observation.md)
* [Qwen evidence review](0006-use-qwen-evidence-review-for-routines.md)
