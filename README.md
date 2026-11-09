# Gym Coach Routine Library

Gym Coach is a static, responsive exercise and routine library built with vanilla HTML, CSS, JavaScript, and Vite. Browse individual exercises by muscle group, select cards, click **Save workout**, name the selection, and reopen it under **My Workouts**. Version 2.1.0 adds Google sign-in and private Firebase workout sync when configured. Guest saves remain local to the current browser. Existing local workouts move online only after an explicit import preview and confirmation.

The original video notebook remains available under **Video notes**, with reviewed source-attributed routines, keyword search, combined filters, and routine details. See [CHANGELOG.md](CHANGELOG.md) for upgrade versions and the [exercise-library guide](plans/exercise-library-spike.md) for the current workflow. Personal selections preserve the original exercise demonstrations and do not change source programming or content-publication gates.

## Requirements and setup

- Node.js `>=22.13.0`
- npm
- A locally installed Chromium-based Chrome channel for Playwright tests
- Java 21 or later for the Firebase Auth/Firestore emulator test lane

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
npm run test:firebase:coverage
npm run test:e2e
npm run content:validate
npm run catalog:build
npm run youtube:collect -- --url 'https://www.youtube.com/watch?v=<video-id>'
npm run media:capture -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --draft data/drafts/<video-id>--<routine-id>.json --permission-confirmed --authorization-ref <opaque-ref>
```

Browser tests create isolated production builds and use automatically assigned loopback ports. Each worker verifies its preview's session identity and closes its own server; failure evidence stays under `test-results/<run-id>/`. The on-demand CI command remains `npm run test:e2e`.

See [Google sign-in and workout sync](docs/google-workout-sync.md) for Firebase setup, emulator testing, account isolation, imports, and live-release checks. Public web configuration connects version 2.1.0 to the dedicated Spark project and Taiwan Firestore database. Google sign-in is enabled; the operating guide tracks live consent, device verification and deployment readiness.

For an interrupted exact-source publication, run `npm run --silent publication:resume -- --url '<exact-youtube-url>'`. It checks saved artifacts without writing or replaying external work and reports the next safe step. See the [resumption procedure](docs/content-workflow.md#12-resume-and-report-the-orchestrated-workflow) for bounded local continuation.

Content-maintenance commands are described in [docs/content-workflow.md](docs/content-workflow.md):

```sh
npm run draft:import < /path/to/local-envelope.json
npm run review:accept -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json < /path/to/cc-suite-wrapper.json
npm run prepublish:prepare -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --candidates private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json
npm run prepublish:approve -- --manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --digest '<manifest-composite-sha256>' --approval-ref '<opaque-reference>'
```

## Generated data

Reviewed routine files under `data/routines/` are the public-content source of truth. Exercise stills are bound by routine, block order, and exercise order in `content/exercise-media.json` and stored under `content/exercise-media-assets/<routine-id>/`. Before those sources can be written, the real Vite application builds an ignored private preview from the reviewed draft and exact candidate bytes; only Hui's matching `direct_hui` composite-digest approval permits joint routine/media promotion. `npm run catalog:build` validates the inputs, compiles catalog version 4 into `public/data/catalog.json`, and copies only approved hash-matching stills into `public/media/exercises/`. Both public paths are generated, ignored by Git, and rebuilt before development and production builds. Unchanged inputs must produce byte-identical output.

Routine or source approval alone never approves a still image. An explicit `$publish-routine` request authorizes one initial private capture plus two named recapture passes for that exact source. A manifest-bound frame that proves one reviewed exercise semantic is wrong may enter the single `captured_frame_semantic_correction` route: original bytes are archived, the corrected pair normally consumes the final evidence review, unaffected images are rebound unchanged, and only that target may use one conditional fourth capture. ADR 0022 permits one audited repair and third evidence review only when that correction's exact-target review rejects solely because its own exercise heading and posture sentence remain inconsistent. This does not authorize a second repair or five general recaptures. The production-faithful preview then pauses for Hui to inspect the exact assembled routine and image bytes. Hui may approve its digest, request an in-cap browser recapture, or directly supply finished replacement PNGs for exact targets; supplied bytes are copied without re-encoding and force a new digest. See the content workflow for timestamp overrides, SHA-256 binding, supplied-image replacement, preview approval, and rollback behavior.

`private-inputs/`, `data/drafts/`, `data/reviews/`, unregistered media, source still assets, test output, coverage output, local TDD state, environment files, and backups must never enter production assets.

## Search semantics

Search is deterministic and runs entirely in the browser. It covers routine titles and summaries, goals, workout types, structures, muscles, equipment, exercises and approved aliases, source channels, and video titles.

Routine cards derive an unmodified YouTube cover from each validated source video ID. Covers load lazily from the exact `https://i.ytimg.com` allowlist, request the 1280 by 720 max-resolution resource first, fall back to the medium 16:9 resource, and finally fall back to the complete text card when unavailable; no thumbnail files are stored in the project.

- Search ignores case, common punctuation, repeated whitespace, and diacritic differences.
- Edited source-video length is not treated as routine duration, so duration is not displayed, searched, or filtered.
- Generic request words such as `workout` and `routine` do not create false matches by themselves.
- Full-term matches are preferred. When none exist, routines matching at least one meaningful term are shown as clearly labelled closest matches.
- Multiple choices inside one filter use OR; different filter groups and search use AND.
- Selected filters remain exact constraints and are never relaxed to manufacture a result.
- Query and filter state is stored in the URL and restored across reload, Back, Forward, and detail navigation.

## Source and review policy

Only approved YouTube sources with authorized captions, transcripts, or reviewer-authored timestamped notes may enter the workflow. For the exact source named in an explicit `$publish-routine` request, the optional Ego Browser collector can save the official transcript shown on the YouTube page under ignored `private-inputs/`. The same request authorizes one bounded observation session in which cto plays that video from start to finish and records private timestamped `manual_observation` notes when visual facts are needed. Transient observation frames stay inside the task space, though browser execution logs may retain pixels. One initial capture plus two named recapture passes may write private frame candidates for the exact source. The one semantic-correction route may add only one target-specific fourth capture after another Qwen approval; it adds no general recapture. This operational authority is not a copyright or licensing claim and does not extend to another source, another observation session, downloads, retained observation screenshots, Git shipping, or deployment. The project does not download or store video or audio, scrape unofficial captions, or call AI at website runtime; the static public application never captures frames.

The project-local `routine_extractor` agent is read-only. It returns one untrusted draft envelope and cannot write or publish files. Unsupported target sets or repetitions remain `null` and render as omitted text; no extractor or reviewer may invent them. After deterministic import, Codex sends exactly the authorized input and imported draft to Qwen through `cc-suite` for one read-only evidence review. No human routine review is required.

The deterministic review importer accepts only a completed, exact-target Qwen approval in which every required check and exercise is supported. A permitted goal-only correction must also supply its preserved first rejection wrapper with `--goal-correction`, so the accepted record counts both evidence reviews and closes the separate semantic-correction route. Rejection, escalation, malformed output, unavailable Qwen, or unexpected file access leaves the routine as `draft`. Source approval remains separate, and only the promotion command may create a published record that matches its Qwen review record.

The example video's transcript, timestamped observation, draft, and Qwen review remain private until every publication gate passes. Qwen approval alone does not approve the source or publish the routine. Do not replace missing evidence with invented workout details.

## Readiness milestones

### Feature-ready

Feature-ready requires all software checks plus three Qwen-approved routines representing at least three workout structures. It proves catalog, search, filters, URL restoration, detail rendering, accessibility, and static production behavior.

### Content-launch-ready

Content-launch-ready additionally requires a launch target and category minimums confirmed by Hui after measuring pilot review effort. The proposed 20-routine target is not yet approved. Neither milestone authorizes deployment or publication to a hosting provider.

See [plans/gym-coach-mvp-plan.md](plans/gym-coach-mvp-plan.md) for the complete acceptance criteria and safety boundaries. Architecture rationale and decision history are recorded in [docs/decisions/README.md](docs/decisions/README.md).

The Exercises library production integration is documented in [docs/exercise-illustrations.md](docs/exercise-illustrations.md). Its initial eleven illustrations were bound to Hui's approved preview and accepted ADR 0032; generation and review records remain private. Cards appear in case-insensitive English A–Z order in All, every body region and every muscle subgroup. Browsing order does not change the order of exercise selections or saved workouts.
