# TDD Plan: Simplify the exercise spike

## WI-1: Keep the exercise browser and remove premature planning controls

Acceptance criteria:
- [x] Remove the session builder, saved-workout UI/navigation, Add to workout actions, and mobile session link.
- [x] Remove the equipment selector and its Clear filters row from the exercise view.
- [x] Keep muscle-group multi-selection, text search, source notes, demonstration links, and approved images.
- [x] Use the full page width and a responsive card grid. Existing #workouts links fall back to the exercise library.
- [x] Do not read, rewrite, or delete saved browser workouts. Retain the dormant plan model for later work.
- [x] Update the local preview and verify desktop/390px behavior in Ego Browser; keep Hui's preview available.

Required tests: real DOM positive browser interactions and negative assertions for removed controls (unit, levels 1 and 2); saved-storage byte parity (unit/jsdom, level 2); existing content/build regression gates (integration, level 3); responsive browser QA.

## Test Matrix

### Case: Browse without planning or equipment controls
- Category: success/state/guard.
- Lane: unit/jsdom.
- Input: published source fixtures, classification metadata, DOM clicks and search input.
- Expected output: no session builder, workout actions, equipment selector, or reset row; correct exercise cards remain searchable and filterable by multiple muscle groups.
- Observable side effect: rendered cards and source links.
- Assertion strategy: levels 1 and 2, exact visible names/counts/URLs and absence of removed UI.
- Mock boundary: none; real DOM and source derivation.
- Paired integration test: not needed.

### Case: Preserve saved plans and source fallbacks
- Category: boundary/guard/failure.
- Lane: unit/jsdom.
- Input: saved workout bytes, missing cues/images, unsafe literal text, image error, old workouts view.
- Expected output: storage bytes unchanged, usable source cards, text-safe rendering, image placeholder, exercise-library fallback.
- Observable side effect: unchanged localStorage and useful rendered source information.
- Assertion strategy: levels 1 and 2.
- Mock boundary: none.
- Paired integration test: not needed.

## Deferred

Workout planning, equipment filtering, storage migration, new content, public contract/architecture adoption, Git shipping, and deployment.
