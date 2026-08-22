# JTBD Published Routine Experience — Worktree Implementation Plan

**Plan status:** Ready for execution in a separate worktree after the repository has a base commit.

## 1. Outcome

Improve the routine detail experience so a user can understand what to do and jump to the matching source demonstration without searching through the whole video.

The Job to Be Done is:

> When I find a workout video, I want a simple plan that tells me what to do, how long to do it, and where to watch the movement, so I can start quickly and exercise without guessing.

This is a software and content-contract experiment. It does not authorize source extraction, publication of a routine, deployment, or use of unapproved video frames.

## 2. Decisions and boundaries

- Keep routine schema version 2. The existing `exercise.notes` and `exercise.evidence` fields already carry short source-grounded cues and timestamps.
- Do not add exercise screenshots or a visual-asset field in this experiment.
- Build all YouTube links from a validated 11-character video ID and validated integer timestamp. Routine data must not control a link origin.
- Treat exercise notes as untrusted text and render them only through text-safe DOM APIs.
- Keep the extractor read-only and draft-only. Qwen evidence review plus deterministic acceptance remains responsible for every published cue and timestamp.
- Preserve the read-only extraction boundary retained by ADR-0006 and the source/embed security boundary in ADR-0004.
- Add no runtime dependency, backend, account, database, or AI call.

## 3. Non-goals

- Extracting `https://www.youtube.com/watch?v=mzLUHqZ6YFE` or any other source.
- Creating fake, demo, reviewed, or published routine content.
- Downloading, caching, or displaying video frames as exercise images.
- Adding workout tracking, personalization, medical advice, or automatic form coaching.
- Committing, deploying, publishing, or changing the content-launch target.

## WI-J1 — Add safe exercise timestamp links

**Status:** DONE — 2026-08-21
**Changed:** src/detail.js, tests/unit/detail.test.js
**Verified:** npm run test:unit:coverage (86 passed; lines 97.36%, branches 89.09%, functions 96.61%, statements 97.36%)

Use red-green-refactor in `tests/unit/detail.test.js` and `src/detail.js`.

### Requirements

- Export a helper that returns a canonical YouTube watch URL only when both inputs are valid:
  - `videoId` matches the existing 11-character allowlist.
  - `startSeconds` is an integer from 0 through 86400.
- Construct the URL from those validated values; do not reuse an arbitrary URL from routine data.
- For each exercise with valid evidence, render one link named `Watch demonstration at MM:SS` or `Watch demonstration at H:MM:SS`.
- Open the timestamp link in a new tab with `rel="noopener noreferrer"`.
- Omit the link when evidence is `null`, the timestamp is `null`, or either input is invalid.
- Preserve exercise order, prescription, rest, and note rendering.

### Acceptance criteria

- Unit tests cover timestamp zero, a normal minute value, an hour value, invalid video IDs, negative values, non-integers, values above 86400, and missing evidence.
- A malicious source URL or exercise string cannot change the generated link origin or create markup.
- The existing routine-detail unit suite remains green.

## WI-J2 — Make short exercise cues useful and source-grounded

**Status:** DONE — 2026-08-21
**Changed:** .codex/agents/routine-extractor.toml, docs/content-workflow.md, src/detail.js, tests/integration/agent-contract.test.js, tests/unit/detail.test.js
**Verified:** npm run test:unit:coverage (86 passed; lines 97.36%, branches 89.09%, functions 96.61%, statements 97.36%); npm run test:integration:coverage (25 passed; lines 93.43%, branches 86.20%, functions 100%, statements 93.43%)

Use red-green-refactor in `tests/integration/agent-contract.test.js`, `.codex/agents/routine-extractor.toml`, `docs/content-workflow.md`, `src/detail.js`, and the relevant unit tests.

### Requirements

- Label a non-null exercise note `How to move` so users know it is a movement cue rather than another prescription.
- Keep the cue short enough for the existing 300-character schema limit.
- Update the extractor contract so a cue may contain only source-supported information about:
  - starting position;
  - the main movement;
  - a side change, equipment position, caution, or modification explicitly present in the authorized input.
- Require `notes: null` when the authorized input does not support a useful cue.
- Explicitly forbid invented benefits, injury-prevention claims, diagnoses, and personalized advice.
- Update the Qwen review contract to compare every non-null cue with the authorized source and reject unsupported coaching language.

### Acceptance criteria

- Integration tests prove the extractor and Qwen reviewer contracts contain the cue boundary and null fallback.
- Unit tests prove the `How to move` label appears only when a note exists and untrusted note text remains literal text.
- No sentence-count parser or other brittle natural-language heuristic is added.

## WI-J3 — Prove the complete routine-detail journey

**Status:** DONE — 2026-08-21
**Changed:** tests/e2e/accessibility.spec.js, tests/e2e/detail.spec.js, tests/integration/build-artifacts.test.js
**Verified:** npm run test:unit:coverage (86 passed); npm run test:integration:coverage (25 passed); npm run test:e2e (10 passed); npm run content:validate (0 reviewed routines valid); npm run build (production build passed)

Use red-green-refactor in `tests/e2e/detail.spec.js`, `tests/e2e/accessibility.spec.js`, and CSS only when the browser evidence requires a layout change.

### Requirements

- Extend the published-routine browser fixture to show one reviewed cue and one valid evidence timestamp.
- Verify that a user can see the cue, open a safe timestamp link, and still use the original-video link.
- Verify that missing evidence produces no demonstration link and does not leave an empty label or control.
- Verify that embedding-disabled fallback behavior remains intact.
- Keep the exercise detail readable at 390 CSS pixels without page-level horizontal overflow.
- Keep serious and critical automated accessibility violations at zero for the changed detail state.

### Acceptance criteria

- The focused detail browser tests pass against the production build.
- `npm run test:unit:coverage`, `npm run test:integration:coverage`, `npm run test:e2e`, `npm run content:validate`, and `npm run build` pass with nonzero relevant tests.
- No screenshot, downloaded media, source transcript, private input, draft, generated catalog, or browser test artifact enters the production build.

## 4. Final gap audit

After all work items pass, compare the implementation with `docs/jtbd-published-routine-guide.html`, ADR-0004, ADR-0006, and every acceptance criterion above.

Report and fix any of these gaps:

- A cue can be published without a source-grounding rule or a matching Qwen evidence-review record.
- A timestamp link can use an unapproved origin or invalid time.
- A missing cue or timestamp leaves confusing empty UI.
- The implementation introduces screenshots, fake routine content, or a new runtime dependency.
- The source link, embed fallback, safe text rendering, responsive layout, or accessibility behavior regresses.

## 5. Delegation input

After the separate worktree is ready, delegate exactly:

```text
Plans: plans/jtbd-published-routine-plan.md
Audit-fix rounds: 1
```
