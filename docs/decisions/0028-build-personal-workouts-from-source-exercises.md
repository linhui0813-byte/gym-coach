---
status: accepted
date: 2026-10-23
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors
partially-superseded-by: 0029-sync-private-workouts-with-google-and-firebase.md
---

# Build personal workouts from separately classified source exercises

## Context and Problem Statement

Ratified retrospectively after Hui reviewed the working card-selection and naming-dialog flow, approved it as version 2.0.0, and requested merging its branch. Hui wants to reuse individual movements from the video notebook to prepare a gym session. Routine-level tags cannot classify individual movements, and editing reviewed routines would mix new editorial judgments with historical source evidence. The decision concerns exercise identity, classification authority, and browser-local personal workouts.

## Considered Options

* Change reviewed routines to contain canonical movement identities and new classifications.
* Keep source demonstrations distinct, add separate editorial classifications, and save personal selections in the browser.
* Introduce accounts, a backend, and synchronized personal workouts.

## Decision Outcome

Chosen option: "Keep source demonstrations distinct, add separate editorial classifications, and save personal selections in the browser", because it supports Hui's approved workflow while retaining the static client and existing source-evidence boundaries.

Each exercise retains its routine ID, block order, and exercise order. Its exact source name binds the separate classification in `src/exercise-classifications.json`. Absent, stale, or invalid mappings render as Unclassified. Broad group and equipment labels are cto's editorial browsing labels; they do not claim that a video creator supplied those tags or prescribed a new program. Source-evidenced and curator-authored records retain their existing authority. Similar names do not automatically merge source demonstrations.

The static client derives its exercise list from the existing generated catalog and reuses approved demonstration images, source links, and cues. Reviewed routine files, the routine schema, catalog version, source reviews, media bytes/crops, and content-publication gates remain unchanged. The classification file is within the existing renderer-input directory so isolated builds copy it and existing renderer hashing covers it.

Hui's approved interaction is card selection, Save workout, a naming dialog, and My Workouts. Source-note controls and links act independently of selection. A successful browser-storage write creates a named snapshot, resets selection, and opens My Workouts. Cancel, Escape, invalid names, or a failed save retain the selection. The side builder, equipment selector, target editor, checklist, and import/export UI are outside this version.

Personal workouts reference source exercise entries in selection order. New entries have blank personal targets. Existing version-1 browser storage remains compatible with older private records and their authored values; source prescriptions remain attached to their source entries. Missing saved references render as unavailable exercises. Malformed saved data is preserved, and failed persistence never reports a successful named save.

The application remains static with no accounts, backend, runtime database, AI service, or automatic synchronization. Saved workouts belong to the current browser; clearing its storage can remove them. Public routine publication remains separate from saving a private personal workout. Hui's merge approval does not waive the existing confirmation before pushing `main` and deploying publicly.

### Consequences

* Good, because source evidence and attribution remain intact while individual exercises become reusable.
* Good, because classification uncertainty stays visible and future entries do not silently inherit whole-routine tags.
* Good, because the approved selection-and-save flow requires no service or new dependency.
* Bad, because similar demonstrations stay separate and editorial mappings need maintenance.
* Bad, because saved workouts remain browser-local and have no automatic device transfer or backup in this version.
* Bad, because source identity changes require handling older saved references explicitly.

## Confirmation

`tests/unit/exercise-library.test.js` verifies identity, classification binding, source preservation, and unknown fallbacks. `tests/integration/exercise-classifications.test.js` verifies current mappings against published source names. `tests/unit/workout-plan.test.js` verifies the private storage contract. `tests/unit/workout-card-flow.test.js` verifies selection, naming, persistence, old-record preservation, and failure behavior. Existing integration tests verify isolated builds and content-publication boundaries. Desktop and 390px Ego Browser verification is recorded in `.codex/tdd-guardian/verification-20261023-card-selection.md`.

## More Information

* [Version 2.0.0 release notes](../../CHANGELOG.md)
* [Exercise library delivery scope](../../plans/exercise-library-spike.md)
* [Static Vite client](0001-use-static-vite-client-architecture.md)
* [Catalog generated from reviewed JSON](0002-build-catalog-from-reviewed-json.md)
* [Source and rendering security](0004-enforce-source-and-embed-security-boundaries.md)
* [Unknown source targets](0007-preserve-source-unknown-prescriptions.md)
* [Curator-authored programming](0018-add-curator-authored-routine-publication-path.md)
