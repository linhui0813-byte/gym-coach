---
status: proposed
date: 2026-08-31
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Add a separately disclosed curator-authored routine publication path

## Context and Problem Statement

The exact-source workflow correctly refused to publish `8lcDvhPTc8Q` because the video shows six identifiable arm movements but explicitly omits its working sets and does not establish a repeatable duration or complete structure. Hui wants cto to turn those accepted movements into a useful routine without falsely attributing authored sets, repetitions, rest, structure, duration, or goals to the video creator. The decision is whether and how the catalog may publish curator-authored programming while preserving the existing evidence boundary.

## Considered Options

* Keep the catalog exact-source-only and never publish curator-authored programming
* Treat Hui's acceptance of observed movements as a substitute for missing source evidence
* Add a separate curator-authored path with an approved private specification, explicit public disclosure, bounded Qwen consistency review, and deterministic promotion
* Publish curator-authored records in a separate application or catalog

## Decision Outcome

Chosen option: "Add a separate curator-authored path with an approved private specification, explicit public disclosure, bounded Qwen consistency review, and deterministic promotion", because it permits useful original programming without weakening or misrepresenting the exact-source evidence model.

The exact-source path remains unchanged and fail-closed. A transcript, observation, or user acceptance that cannot establish the source's complete routine still returns `NEEDS_TRANSCRIPT`; human approval does not become a fallback for source-evidence review.

A curator-authored routine begins with one versioned private specification under `private-inputs/`. The specification must separate:

* source-derived claims: demonstration source identity, exercise identity and order, timestamp, and directly observed movement cue;
* curator-authored claims: sets, repetitions, rest, block structure, duration, goals, difficulty classification, and programming notes.

The specification may be imported while its lifecycle is `proposed`; import and Qwen review grant no publication authority. The specification must identify the curator, record an opaque request reference, state the intended generally healthy adult audience, exclude personalized suitability and medical claims, and disclose that it is not the video creator's prescription. Hui approves the exact authored programming only through the production-faithful preview approval established by ADR 0019, whose digest binds the specification, reviewed draft, images, order, and renderer.

Routine schema version 3 will require a `contentAuthority` discriminator with `source_evidenced` and `curator_authored` modes. Existing published routines will migrate to `source_evidenced` without changing their exercise meaning. Curator-authored records will bind their author, Hui authorization, approved specification hash, and disclosure. Review metadata will distinguish source-evidence approval from curator-specification consistency approval. Catalog version 4 will carry this discriminator to the static client.

A dedicated deterministic curator importer will create the draft from the approved specification. Qwen may then read exactly the approved specification and imported draft for one read-only consistency review covering faithful mapping, authority disclosure, unsupported source attribution, internal programming consistency, and prohibited medical or personalized claims. Qwen cannot approve the specification, alter files, or publish. The run permits one semantic review and at most two prompt-only mechanical contract repairs; it does not permit repeated semantic sampling.

Dedicated deterministic acceptance and promotion commands will verify the exact targets, hashes, review kind, source registration, lifecycle, and collisions. Source-evidenced commands must reject curator-authored records, and curator commands must reject source-evidenced records. An approved demonstration source remains required for embedding, attribution, timestamp links, and frame reuse. Media capture, the one-plus-two recapture cap, production preview, direct Hui approval, and joint promotion follow ADR 0019's shared bounded, hash-verified behavior.

The public catalog and detail page must visibly say `Curator-authored routine`, name the programming author, and label YouTube as an exercise-demonstration source. They must not imply that the creator supplied the curator's prescriptions or duration. The application remains static with no runtime AI, account, database, or backend. Git shipping and deployment remain separately authorized.

### Consequences

* Good, because six source-observed movements can support an honestly labelled original routine without fabricating source facts.
* Good, because exact-source evidence review keeps its existing fail-closed semantics and no-human-fallback rule.
* Good, because the private specification, Hui approval, Qwen review, and deterministic commands have distinct, hash-bound authority.
* Good, because users can see who authored the programming and what role the source video actually plays.
* Bad, because schema version 3 and catalog version 4 require migration of every published routine and coordinated client changes.
* Bad, because Hui must inspect and approve each complete production-faithful curator preview before publication.
* Bad, because Qwen consistency review does not certify personalized safety or the effectiveness of the programming.
* Bad, because a second publication path increases test, documentation, and operational complexity.

## Confirmation

`tests/integration/decision-records.test.js` verifies the accepted authority boundary and lifecycle. `tests/unit/routine-data.test.js` verifies the schema-version-3 discriminator and incompatible-field rejection. New curator pipeline integration tests verify exact specification approval, hashes, bounded Qwen review, cross-mode rejection, deterministic promotion, and stable catalog generation. Detail and E2E tests verify visible authorship and demonstration-source disclosure. Run `npm run content:validate`, two unchanged `npm run catalog:build` executions, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e` before handoff.

## More Information

* [TDD delivery plan](../../.codex/tdd-guardian/plan-20260831-090507.md)
* [Content workflow](../content-workflow.md)
* [ADR 0002: Build the public catalog deterministically from reviewed JSON](0002-build-catalog-from-reviewed-json.md)
* [ADR 0004: Enforce source, rendering, and embed security boundaries](0004-enforce-source-and-embed-security-boundaries.md)
* [ADR 0007: Preserve source-unknown exercise prescriptions](0007-preserve-source-unknown-prescriptions.md)
* [ADR 0016: Bound Qwen evidence reviews and contract-only repairs](0016-bound-qwen-reviews-and-contract-repairs.md)
* [ADR 0019: Require a production-faithful preview before promotion](0019-require-production-faithful-preview-before-promotion.md)
