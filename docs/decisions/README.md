# Architecture Decision Records

This directory records why architecturally significant Gym Coach decisions were made. It uses a project-tailored version of the [MADR 4.0.0 minimal template](https://github.com/adr/madr/tree/4.0.0/template): the minimal decision sections plus lifecycle metadata and an optional confirmation section.

## Documentation boundaries

* `plans/` defines what will be built and in what order.
* `README.md` and workflow documents explain current operation.
* Decision records explain why a significant choice was made and which alternatives were rejected.
* Tests and commands confirm machine-checkable invariants.

## ADR triggers

Create a proposed ADR when a choice:

* Changes runtime architecture or a cross-component interface.
* Changes the reviewed source of truth, public data contract, or catalog-generation boundary.
* Changes AI authority, human-review requirements, or publication authority.
* Changes external-source trust, CSP, embed, or credential boundaries.
* Adds a dependency that changes runtime behavior, hosting, the content trust model, or coupling across components.
* Is costly to reverse or has alternatives likely to be reconsidered.

Use code, tests, commits, or operational documentation for styling, routine refactors, ordinary bug fixes, test organization, and minor field changes that do not cross a trigger.

## Lifecycle

1. Copy `adr-template.md` to the next `NNNN-short-title.md` filename.
2. Set status to `proposed`, name the decision maker, and record real alternatives and consequences.
3. Ask Hui to review the complete diff. AI may draft a proposal but cannot accept or reject it.
4. Set the result to `accepted` or `rejected` only after Hui decides.
5. Keep an accepted or rejected body unchanged. When the decision changes, create a replacement ADR and mark the old record `superseded` with a link.
6. Use `deprecated` when a decision is intentionally retired without a replacement.

Allowed lifecycle values are `proposed`, `accepted`, `rejected`, `deprecated`, and `superseded`.

For an existing decision, use the minimal sections, state `Ratified retrospectively` in the context, and avoid inventing historical alternatives or arguments. Confirmation is optional and applies only to machine-checkable invariants; prefer stable commands or test names over line-number links.

Keep at most three proposed ADRs awaiting review. Do not store transcripts, credentials, private authorization evidence, or other sensitive source material in an ADR.

## Decision index

| ADR | Status | Decision |
|---|---|---|
| [0000](0000-use-madr.md) | accepted | Use MADR 4.0.0 for significant decisions |
| [0001](0001-use-static-vite-client-architecture.md) | accepted | Use a static Vite and vanilla JavaScript client architecture |
| [0002](0002-build-catalog-from-reviewed-json.md) | accepted | Build the public catalog deterministically from reviewed JSON |
| [0003](0003-keep-fitness-extraction-read-only.md) | superseded | Keep fitness extraction read-only and draft-only |
| [0004](0004-enforce-source-and-embed-security-boundaries.md) | accepted | Enforce source, rendering, and embed security boundaries |
| [0005](0005-capture-official-youtube-transcripts-with-ego-browser.md) | proposed | Capture official YouTube transcripts with Ego Browser |
| [0006](0006-use-qwen-evidence-review-for-routines.md) | superseded | Use fail-closed Qwen evidence review instead of mandatory human routine review |
| [0007](0007-preserve-source-unknown-prescriptions.md) | accepted | Preserve source-unknown target repetitions and sets as blank values |
| [0008](0008-accept-explicit-publication-without-approval-basis.md) | accepted | Accept an exact publication instruction without an approval-basis field |
| [0009](0009-load-youtube-thumbnails-for-routine-cards.md) | accepted | Load unmodified YouTube thumbnails for routine cards |
| [0010](0010-publish-approved-local-exercise-stills.md) | superseded | Publish approved local still images for individual exercises |
| [0011](0011-capture-exercise-still-candidates-automatically.md) | superseded | Capture exercise-still candidates automatically from the official YouTube embed |
| [0012](0012-bind-exercise-stills-by-order.md) | superseded | Bind exercise stills to exercises by routine order without publication timestamps |
| [0013](0013-authorize-exact-video-visual-observation.md) | superseded | Authorize one exact-video visual observation as private evidence |
| [0014](0014-complete-publish-routine-under-standing-delegation.md) | superseded | Complete one publish-routine run under Hui's standing delegation |
| [0015](0015-publish-static-app-publicly-with-sites.md) | superseded | Publish the static app publicly with Sites and a custom domain |
| [0016](0016-bound-qwen-reviews-and-contract-repairs.md) | accepted | Bound Qwen evidence reviews and contract-only repairs |
| [0017](0017-publish-static-app-with-cloudflare-pages.md) | accepted | Publish the static app with Cloudflare Pages Git integration |
| [0018](0018-add-curator-authored-routine-publication-path.md) | accepted | Add a separately disclosed curator-authored routine publication path |
| [0019](0019-require-production-faithful-preview-before-promotion.md) | accepted | Require a production-faithful preview before local routine promotion |
| [0020](0020-bound-exact-source-evidence-recovery.md) | accepted | Bound exact-source evidence recovery without another Hui checkpoint |
| [0021](0021-correct-one-captured-frame-semantic-mismatch.md) | accepted | Correct one captured-frame semantic mismatch without expanding general retries |
| [0022](0022-repair-one-unaccepted-semantic-correction.md) | accepted | Repair one unaccepted semantic correction without erasing its rejected review |
| [0023](0023-amend-one-rejected-preview-after-bounded-reobservation.md) | accepted | Amend one rejected preview after bounded re-observation |
| [0024](0024-preserve-unrepresentable-source-goals.md) | accepted | Preserve unrepresentable source goals as empty controlled values |
| [0025](0025-amend-one-rejected-preview-with-missing-leading-exercise.md) | accepted | Amend one rejected preview with one missing leading exercise |
| [0026](0026-capture-reviewed-point-timestamps.md) | proposed | Capture reviewed point timestamps without inventing exercise ends |
| [0027](0027-use-grok-for-new-evidence-reviews.md) | proposed | Use Grok for new exact-source evidence reviews |
| [0028](0028-build-personal-workouts-from-source-exercises.md) | accepted | Build personal workouts from separately classified source exercises |
| [0029](0029-sync-private-workouts-with-google-and-firebase.md) | accepted | Sync private personal workouts with Google sign-in and Firebase |
| [0030](0030-allow-owner-confirmed-workout-deletion.md) | accepted | Allow owner-confirmed deletion of saved workouts |
| [0031](0031-allow-private-workout-ordering.md) | accepted | Allow private exercise and workout ordering without rewriting snapshots |
| [0032](0032-add-approved-exercise-illustrations.md) | accepted | Add separately approved exercise illustrations using existing workout IDs |

## Future decision triggers

Create a new ADR when the first breaking routine-schema migration, runtime or hosting architecture, server-side search, materially coupled dependency, or content-provenance/licensing strategy is actually proposed. Do not pre-write decisions before a concrete choice exists.
