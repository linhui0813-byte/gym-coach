---
status: accepted
date: 2026-09-01
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
partially-superseded-by: 0021-correct-one-captured-frame-semantic-mismatch.md, 0023-amend-one-rejected-preview-after-bounded-reobservation.md, 0025-amend-one-rejected-preview-with-missing-leading-exercise.md
---

# Require a production-faithful preview before local routine promotion

## Context and Problem Statement

The publication workflow currently promotes a routine before capturing and approving its exercise images. Its final browser QA can verify a published local result, but Hui cannot inspect the actual image bytes in the exact public routine layout before promotion. A separate mock HTML page is also insufficient because its components, CSS, image sizing, content mapping, and responsive behavior can drift from production. The decision is how to add one truthful pre-publication visual approval without weakening evidence review, deterministic promotion, capture caps, static delivery, or external-action boundaries.

## Considered Options

* Keep delegated cto image approval and post-promotion browser QA
* Show an independently authored mock HTML page before promotion
* Promote to a reversible staging lifecycle and ask Hui to inspect it afterward
* Capture from the reviewed draft, build the real application privately, bind its exact inputs and output, and require one direct Hui approval before promotion

## Decision Outcome

Chosen option: "Capture from the reviewed draft, build the real application privately, bind its exact inputs and output, and require one direct Hui approval before promotion", because it makes Hui's reviewed page the same product presentation that deterministic promotion is allowed to finalize.

The preview and its exact Hui approval are required before local promotion.

The ordered local workflow becomes: accepted review and reviewed draft; bounded exercise-image capture; deterministic private production preview; one Hui approval checkpoint; atomic routine and media promotion; final validation and QA. `npm run media:capture` reads the exact reviewed input or curator specification, reviewed draft, and accepted review record rather than an existing file under `data/routines/`. The absolute run cap remains one initial capture and at most two named recapture passes.

Preview preparation uses the production Vite build, application components, CSS, image rendering, catalog contract, and exact candidate image bytes. It must not substitute a handwritten mock page or Vite development server. The preview stays under ignored `private-inputs/`, and the served directory contains only the isolated built site. Preparing it writes no published routine, approved-media registry entry, approved asset, generated public catalog, or production artifact.

One canonical preview manifest binds the authorized input or curator specification SHA-256, reviewed draft SHA-256, accepted review SHA-256, ordered `(block order, exercise order, image SHA-256, crop descriptor)` entries, production-renderer input SHA-256, and a sorted manifest of built client file paths and hashes. Its composite SHA-256 is the approval identity. The renderer input deliberately includes the application source, HTML, Vite configuration, dependency lockfile, and other declared build inputs; over-invalidation is safer than approving presentation drift.

After deterministic desktop and 390-pixel checks, cto hands the isolated Ego Browser task space to Hui and records the nonterminal state `AWAITING_HUI_PREVIEW_APPROVAL`. This is the one designated human checkpoint in the otherwise delegated local run. Hui may approve the exact composite digest or request changes. Approval uses `approvalMode: direct_hui`; `delegated_cto` cannot satisfy the gate. cto may still recompute hashes and diagnose candidates but cannot approve the assembled preview for Hui.

A named image recapture consumes one of the existing two recapture passes, preserves every unnamed candidate, rebuilds the preview, and makes any prior approval unusable because the composite digest changes. Presentation-only copy or renderer changes also require a new preview and approval. A change to reviewed fitness content returns to its applicable deterministic and Qwen review boundary; review budgets do not reset, and an ineligible correction stops the run. Capture-cap exhaustion without approval leaves the routine as a draft and fails closed.

When Hui directly supplies exact PNG files and names their exercise targets at this checkpoint, `npm run media:replace-supplied` may atomically replace only that explicit batch. The command copies the supplied bytes without resizing or re-encoding, records their real dimensions, hashes, center-cover crop descriptor, and `direct_hui_supplied` provenance, preserves unnamed candidates, and retains the prior candidate directory as a private rollback. Because Hui supplies finished bytes and no browser capture occurs, this path does not consume another browser-capture invocation. It does not authorize cto to search for, download, extract, or choose additional files. The changed manifest and pixels require a new deterministic preview and another inspection before approval.

Promotion re-reads and recomputes every bound input before any tracked or public-content write. A missing, delegated, malformed, wrong-routine, wrong-target, changed-byte, changed-order, changed-crop, changed-review, or changed-renderer approval fails before writing. After the gate passes, one deterministic operation promotes the routine and the exact approved media set together so neither can be left published without the other. The resulting catalog must preserve the approved exercise order and image hashes.

The explicit publication request continues to authorize source registration, evidence work, bounded Qwen review, capture, recapture, deterministic preparation, promotion, and verification without repeated permission questions. This decision narrows that standing delegation with exactly one expected Hui checkpoint. It does not authorize another source or extra capture invocations. Commit, push, pull request, merge, and deployment remain separately authorized; this is not a copyright or licensing claim.

This decision is cross-cutting. Exact-source and curator-authored routines use the same preview gate. It does not supersede ADR 0016's Qwen budgets or evidence rules; it replaces only the carried-forward ordering and delegated final-media approval boundary for future promotions.

### Consequences

* Good, because Hui sees the actual exercise images in the actual responsive routine page before any local publication.
* Good, because one composite digest makes routine, review, media, order, crop, and renderer drift mechanically visible.
* Good, because the same gate works for source-evidenced and curator-authored routines without adding a public staging lifecycle.
* Good, because promotion becomes fail-before-write and cannot leave a routine published without its approved images.
* Good, because Hui can replace an unsatisfactory exhausted-cap frame with exact supplied bytes without weakening hash binding or misrepresenting it as a new browser capture.
* Bad, because every publication now pauses once for Hui, even when cto's delegated inspection would have been acceptable.
* Bad, because preview preparation requires a real production build and a second unchanged build for determinism.
* Bad, because harmless renderer or copy changes can invalidate approval and require another preview.
* Bad, because capture, direct-supplied replacement, and promotion commands must be refactored around reviewed drafts and a joint transaction.

## Confirmation

`tests/integration/prepublish-workflow-contract.test.js` verifies the decision, workflow, and skill order. New preview-pipeline tests verify real production-build assembly, exact manifest hashes, `direct_hui`, atomic `direct_hui_supplied` replacement, recapture invalidation, unchanged-build determinism, and fail-before-write promotion. Capture integration tests verify reviewed-draft input and the one-plus-two cap. Unit and E2E tests verify the public renderer, exact exercise/image order, desktop and 390-pixel behavior, lightbox interaction, and authorship disclosure. Run the Skill Creator validator, `npm run content:validate`, two unchanged preview builds, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e` before handoff.

## More Information

* [Curator-authored routine path](0018-add-curator-authored-routine-publication-path.md)
* [Bounded Qwen reviews](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Standing publication delegation](0014-complete-publish-routine-under-standing-delegation.md)
* [Order-bound exercise stills](0012-bind-exercise-stills-by-order.md)
* [Content workflow](../content-workflow.md)
