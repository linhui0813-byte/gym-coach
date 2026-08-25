---
status: superseded
date: 2026-08-23
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
supersedes: 0011-capture-exercise-still-candidates-automatically.md
superseded-by: 0014-complete-publish-routine-under-standing-delegation.md
---

# Bind exercise stills by routine order without publication timestamps

## Context and Problem Statement

ADR 0011 carries the capture timestamp into the approved-media registry and requires a final image to remain bound to an exercise evidence interval. Hui has clarified that the final images should instead be placed with the routine exercises in order and should not require source timestamps. The publication boundary therefore needs to support automatically captured images, manually adjusted images, and supplied local images through the same deterministic order-based approval contract.

## Considered Options

* Bind each final image to the routine ID, source video ID, block order, and exercise order, without a publication timestamp
* Keep the ADR 0011 timestamp-bound registry and require every adjusted image to retain capture timing
* Infer the exercise association from filenames or directory sorting alone
* Put image paths directly into the reviewed routine records

## Decision Outcome

Chosen option: "Bind each final image to the routine ID, source video ID, block order, and exercise order, without a publication timestamp", because order is the product relationship Hui wants while exact identity, hash, and approval checks can keep publication deterministic.

Each approved registry entry will identify one routine, its validated source video, one existing block order, and one existing exercise order. The placement keys are block order and exercise order. That tuple is the authoritative image-to-exercise binding. Filenames may mirror the orders for readability, but validation will use explicit registry fields rather than lexical filename order. Duplicate tuples, unknown exercises, source-video mismatches, unsafe paths, unsupported formats, and hash mismatches will fail closed.

The registry will keep the confined source-asset path, exact approved image SHA-256, `approvedBy`, `approvedAt`, and an opaque approval evidence reference. It does not require `capturedAtSeconds`, and the generated public `demonstrationImage` object will not expose one. The detail page will place each approved image with the matching exercise as the routine blocks and exercises are rendered in their declared order. Existing timestamped demonstration links remain derived from reviewed routine evidence and are independent of the image binding.

Automatic capture may continue using evidence timestamps privately to seek and diagnose the YouTube player. Those requested and reported positions may remain in ignored candidate manifests, but they are capture diagnostics only: promotion will neither require them nor copy them into the approved registry or public catalog. A manually adjusted candidate or a supplied local file can therefore be approved without reconstructing its source timestamp.

Publication still requires Hui to approve the exact final bytes. The deterministic approval operation will recompute each selected image hash, bind it to an explicit ordered exercise target, copy only approved bytes into `content/exercise-media-assets/<routine-id>/`, and update `content/exercise-media.json` atomically. Capture, normalization, filename order, routine source approval, and the existence of an image file never imply final media approval. Qwen remains outside the presentation-media approval path.

The static public application, same-origin generated media, generated-output cleanup, responsive rendering, and failed-image fallback remain unchanged. `data/routines/` remains the reviewed fitness-content source of truth, while `content/exercise-media.json` remains the separate presentation-media source of truth.

This decision supersedes ADR 0011. ADR 0011's bounded automatic-capture workflow remains valid, except that its timestamp-bound promotion and registry requirements are replaced by this order-bound contract.

### Consequences

* Good, because Hui can place the six inspected images with the six exercises by order without inventing or recovering source timestamps.
* Good, because automatic candidates, manually adjusted candidates, and supplied local images share one approval path.
* Good, because exact hashes and explicit routine/block/exercise fields still make the public result reproducible and prevent implicit filename-based association.
* Bad, because the approved registry no longer proves that an image came from the exercise's reviewed evidence interval.
* Bad, because Hui's exact-byte inspection and order assignment become the trust anchors for image relevance.
* Bad, because accepting the decision requires a registry-version and public-catalog contract change.

## Confirmation

`tests/integration/content-pipeline.test.js` will verify explicit order binding, duplicate and unknown-target rejection, exact hashes, atomic approval, generated-output cleanup, and the absence of `capturedAtSeconds` from registry and catalog output. `tests/unit/detail.test.js` and `tests/e2e/detail.spec.js` will verify that images render with their matching exercises in declared order while timestamped demonstration links remain unchanged. Run `npm run content:validate`, `npm run catalog:build`, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e`.

## More Information

* [Automatic exercise-still capture](0011-capture-exercise-still-candidates-automatically.md)
* [Approved local exercise stills](0010-publish-approved-local-exercise-stills.md)
* [Deterministic catalog generation](0002-build-catalog-from-reviewed-json.md)
* [Content workflow](../content-workflow.md)
