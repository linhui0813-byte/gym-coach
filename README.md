# Gym Coach Routine Library

Gym Coach is a static, responsive routine catalog built with vanilla HTML, CSS, JavaScript, and Vite. Users can browse reviewed routines, search with ordinary keywords and duration phrases, combine filters, and open source-attributed routine details.

The software is implemented, but the public catalog is intentionally empty until authorized source material has been extracted, human-reviewed, and promoted. An empty catalog is not a launch-ready catalog.

## Requirements and setup

- Node.js `^20.19.0` or `>=22.12.0`
- npm
- A locally installed Chromium-based Chrome channel for Playwright tests

```sh
npm install
npm run dev
```

The development server rebuilds `public/data/catalog.json` before it starts. The terminal prints the local URL.

## Commands

```sh
npm run build
npm run preview
npm run test:unit:coverage
npm run test:integration:coverage
npm run test:e2e
npm run content:validate
npm run catalog:build
```

Content-maintenance commands are described in [docs/content-workflow.md](docs/content-workflow.md):

```sh
npm run draft:import < /path/to/local-envelope.json
npm run routine:promote -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json
```

## Generated data

Reviewed routine files under `data/routines/` are the public-content source of truth. `npm run catalog:build` validates and compiles them into `public/data/catalog.json`. That generated file is ignored by Git and is rebuilt before development and production builds. Unchanged inputs must produce byte-identical output.

`private-inputs/`, `data/drafts/`, test output, coverage output, local TDD state, environment files, and backups are ignored and must never enter production assets.

## Search semantics

Search is deterministic and runs entirely in the browser. It covers routine titles and summaries, goals, workout types, structures, muscles, equipment, exercises and approved aliases, source channels, and video titles.

- Search ignores case, common punctuation, repeated whitespace, and diacritic differences.
- Duration phrases such as `20 min`, `under 30 min`, and `30 min or more` become numeric constraints.
- Every remaining search token must match at least one searchable field.
- Multiple choices inside one filter use OR; different filter groups and search use AND.
- Query and filter state is stored in the URL and restored across reload, Back, Forward, and detail navigation.

## Source and review policy

Only approved YouTube sources with authorized captions, transcripts, or reviewer-authored timestamped notes may enter the workflow. The project does not download video or audio, scrape unofficial captions, or call AI at website runtime.

The project-local `routine_extractor` agent is read-only. It returns one untrusted draft envelope and cannot write or publish files. Unsupported facts remain `null`. A deterministic importer validates the envelope, then Hui or a trusted reviewer checks every exercise and prescription against the authorized source. Only the promotion command may create a published record.

The example video remains `NEEDS_TRANSCRIPT` until authorized source input is supplied. Do not replace missing evidence with invented workout details.

## Readiness milestones

### Feature-ready

Feature-ready requires all software checks plus three human-reviewed routines representing at least three workout structures. It proves catalog, search, filters, URL restoration, detail rendering, accessibility, and static production behavior.

### Content-launch-ready

Content-launch-ready additionally requires a launch target and category minimums confirmed by Hui after measuring pilot review effort. The proposed 20-routine target is not yet approved. Neither milestone authorizes deployment or publication to a hosting provider.

See [plans/gym-coach-mvp-plan.md](plans/gym-coach-mvp-plan.md) for the complete acceptance criteria and safety boundaries. Architecture rationale and decision history are recorded in [docs/decisions/README.md](docs/decisions/README.md).
