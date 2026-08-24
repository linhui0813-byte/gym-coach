---
status: superseded
date: 2026-08-23
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
superseded-by: 0011-capture-exercise-still-candidates-automatically.md
---

# Publish approved local still images for individual exercises

## Context and Problem Statement

The routine detail page currently presents each exercise as text plus a timestamped link to its source video. Hui wants one representative screenshot for each exercise so a reader can recognize the movement before opening the video. The implementation must preserve the static application, keep reviewed fitness facts separate from presentation media, bind every still to its exact source and exercise, and avoid treating routine source approval as permission to republish a video frame.

## Considered Options

* Join explicitly approved, user-provided local still images into the generated catalog
* Add still-image fields directly to each Qwen-reviewed routine record
* Render a separate YouTube embed for every exercise timestamp
* Keep timestamped demonstration links without exercise images

## Decision Outcome

Chosen option: "Join explicitly approved, user-provided local still images into the generated catalog", because it adds the requested visual aid without changing reviewed routine facts, expanding Qwen's read scope, or adding runtime services and remote image origins.

Store user-provided source assets under `content/exercise-media-assets/<routine-id>/`; files in this source directory never enter production directly. Permit final PNG, JPEG, or WebP assets and exclude SVG. Record non-secret publication metadata in a versioned `content/exercise-media.json` registry. Each approved entry binds the exact source-asset SHA-256 to the routine ID, source video ID, block order, exercise order, capture timestamp, Hui's approval date, and an opaque evidence reference. Source approval and media approval remain separate decisions. Registry approval is a self-attested project record verified through Git review, not a mechanical proof of copyright ownership or capture provenance.

The deterministic catalog builder will fail closed unless the registry document and every entry are valid. It will include at most one image for each routine ID, block order, and exercise order; duplicate entries fail validation. The source video ID must match, the target block and exercise must exist, and the asset must stay within the matching routine's source-asset directory, use an allowed extension, and match the approved SHA-256.

Exercise evidence, `startSeconds`, and `endSeconds` must all be present integers for an approved still. `capturedAtSeconds` is an integer count from the start of the source video in the same coordinate system as the routine evidence and YouTube timestamp links. The inclusive condition `startSeconds <= capturedAtSeconds <= endSeconds` is required; missing, partial, or out-of-window evidence fails validation.

After all entries pass, the builder recreates `public/media/exercises/` from only the approved, hash-matching source assets. Unregistered files cannot remain in the generated directory or production build. It derives each confined same-origin output path from the validated routine and exercise identity; registry paths, approval dates, hashes, and evidence references never enter the public catalog. The generated catalog receives only the derived image path, the capture timestamp, and accessible text derived from the reviewed exercise name. `data/routines/` and its review hashes remain unchanged, `catalogVersion` advances for the public contract change, and the Content Security Policy remains unchanged.

The detail page will render the still lazily at a consistent aspect ratio and retain the timestamped demonstration link. Missing, invalid, or failed images fall back to the existing text presentation. The repository will not capture, download, or infer still images automatically; Hui supplies and explicitly approves each final asset.

### Consequences

* Good, because exercise lists become easier to scan while every image remains traceable to a reviewed exercise and evidence interval.
* Good, because media presentation cannot alter Qwen-reviewed routine facts or invalidate existing review hashes.
* Good, because same-origin local assets add no runtime image host, credential, or third-party request.
* Bad, because each image requires preparation, exact-file approval, validation, and repository storage.
* Bad, because replacing or optimizing an image changes its SHA-256 and requires a new exact-asset approval.
* Bad, because the catalog builder gains a second reviewed input for optional presentation media.
* Bad, because SHA-256 binding proves which approved bytes are served but cannot mechanically prove that the still came from the claimed video or timestamp; Hui's exact-asset approval remains the trust anchor.

## Confirmation

`tests/integration/content-pipeline.test.js` will verify registry validation, entry uniqueness, source and exercise binding, inclusive evidence-window checks, null-evidence rejection, confined asset paths, allowed file types, asset hashes, generated-output cleanup, and exclusion of unapproved media. `tests/integration/build-artifacts.test.js` will verify that production contains only registered exercise-media bytes. `tests/unit/detail.test.js` will verify image semantics and text fallback behavior. `tests/e2e/detail.spec.js` and `tests/e2e/accessibility.spec.js` will verify responsive rendering, derived accessible text, timestamp links, and failed-image fallback. Run `npm run content:validate`, `npm run catalog:build`, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e`.

## More Information

* [Catalog generation decision](0002-build-catalog-from-reviewed-json.md)
* [Source and embed security decision](0004-enforce-source-and-embed-security-boundaries.md)
* [Qwen evidence-review decision](0006-use-qwen-evidence-review-for-routines.md)
* [Routine-card thumbnail decision](0009-load-youtube-thumbnails-for-routine-cards.md)
* [Content workflow](../content-workflow.md)
