# Gym Coach Routine Library — Pressure-Tested MVP Plan

**Plan status:** Revision 4, approved for implementation on 2026-08-24. Each future single-source publication begins with one explicit `$publish-routine` request; batch model use, Git shipping, and deployment remain separately gated.

## 0. What the Pressure Test Changed

The first draft had several hidden weaknesses. This revision fixes them explicitly:

- Separates **feature readiness** from **content-launch readiness**; the website can be proven with three reviewed routines before scaling to the proposed 20-routine launch catalog.
- Adds a deterministic build step because a browser cannot discover a directory of individual JSON files by itself.
- Replaces the too-simple sets/reps model with structures that can represent straight sets, circuits, supersets, timed intervals, AMRAP, EMOM, and follow-along workouts.
- Makes the extraction subagent read-only. It returns a candidate draft; a deterministic importer validates and writes the file.
- Adds provenance without storing full transcripts in the repository.
- Avoids presenting edited source-video length as routine duration.
- Adds safe-rendering and YouTube URL allowlist requirements for untrusted catalog data.
- Replaces the arbitrary “20 means complete” rule with two explicit milestones and a recorded launch target.
- Records the accepted implementation decisions from an independent Qwen review: strict extraction envelopes, deterministic uncommitted catalog output, input-hash verification during promotion, explicit format configuration, CSP, and measured scaling gates.

## 1. Product Goal

Build a responsive static website where a user can browse, search, filter, and open gym workout routines. Every published routine must have an attributed source, structured workout data, provenance, and a matching Qwen evidence-review record.

### Feature-ready milestone

The software is feature-ready when:

- Three reviewed routines representing at least three workout structures render correctly.
- Keyword search, filters, URL restoration, and routine details behave as specified.
- The example video `https://www.youtube.com/watch?v=mzLUHqZ6YFE` has either a verified routine or a truthful `NEEDS_TRANSCRIPT` blocker; unavailable source input does not become invented content.
- All configured test lanes run nonzero tests and pass.
- The production build works from a local static server without a backend, user account, database, or runtime AI key.

### Content-launch milestone

The catalog is launch-ready when:

- The launch target recorded in `content/catalog-policy.json` is reached. Twenty routines remain a proposal, not an engineering assumption; Hui must confirm or change it after the pilot review-time measurement and before batch content work.
- Published routines cover the category minimums recorded in the same policy file.
- Every routine passes source, schema, provenance, review, duplicate, and discoverability checks.

Passing the feature-ready milestone must never be reported as passing the content-launch milestone.

## 2. Users and Core Jobs

### Primary user

A gym user who knows a goal or constraint, such as “beginner legs,” “dumbbell workout,” or “no-equipment cardio,” and wants to inspect a suitable routine quickly.

### Evidence reviewer

Qwen through `cc-suite` compares an imported draft with exactly its authorized source input. The deterministic review importer, source registry, and promotion command decide whether publication gates pass.

### Core journeys

1. Browse all published routines.
2. Search by ordinary terms, including exercise, goal, equipment, muscle, and source.
3. Combine search with filters.
4. Open a routine and inspect its structure, prescription, source, and review state.
5. Watch or open the original source video.

The MVP does not claim that a routine is personally suitable for a user; it helps the user inspect and choose from source-attributed general routines.

## 3. Architecture and Data Flow

### Application architecture

- Frontend: semantic HTML, CSS, and modular vanilla JavaScript.
- Build tooling: Vite with vanilla HTML, CSS, and JavaScript; record the supported Node version during implementation preflight.
- Source of truth: one reviewed JSON file per routine under `data/routines/`.
- Generated browser data: `scripts/build-catalog.mjs` validates and compiles published routines into `public/data/catalog.json` before development and production builds.
- Search: deterministic client-side search over the generated catalog.
- Content ingestion: a read-only project-local Codex subagent plus deterministic validation/import scripts.
- Hosting: any static host. Deployment is a separate, explicitly authorized action and is not included here.

### Data flow

```text
authorized transcript or review notes
  → read-only extraction subagent
  → candidate JSON returned to parent
  → deterministic draft importer
  → data/drafts/<video-id>--<routine-id>.json
  → read-only Qwen evidence review
  → data/reviews/<video-id>--<routine-id>.json
  → data/routines/<routine-id>.json
  → validator and catalog builder
  → public/data/catalog.json
  → static website
```

### Repository boundaries

- `private-inputs/` holds locally supplied transcripts or notes and must be ignored by Git and excluded from builds.
- `data/drafts/` holds unpublished derived drafts and must be ignored by Git and excluded from builds.
- `data/reviews/` holds Qwen approval records and must be ignored by Git and excluded from builds.
- `data/routines/` contains only published records intended for version control.
- `content/sources.json` stores non-secret source approvals and status: canonical video ID/URL, approver, approval date, and an opaque evidence reference. Sensitive authorization evidence is never copied into the repository.
- `content/catalog-policy.json` records the confirmed launch count and category minimums.
- `public/data/catalog.json` is always rebuilt and never committed. `predev`, `prebuild`, and verification commands regenerate it from published source records.
- The catalog envelope is `{ "catalogVersion": 3, "schemaVersion": 2, "count": <integer>, "routines": [...] }`. The builder uses stable object-key and routine ordering and omits volatile timestamps so unchanged inputs produce byte-identical output.
- `src/router.js` owns parsing, canonicalization, history updates, and catalog/detail state restoration.

### Why extraction is offline

The public website never calls an AI model or caption service. Offline extraction creates a candidate only. A separate read-only Qwen review checks agreement with the source, while deterministic commands verify boundaries and hashes. None substitutes for source approval.

## 4. YouTube and Source Boundary

- Use the official YouTube embedded player for playback and keep original attribution visible.
- Do not download, cache, or redistribute YouTube video or audio.
- The official caption download endpoint requires authorization and permission to edit the video. Accept only creator-authorized captions or a transcript/notes file Hui is authorized to use.
- When authorized input is absent, return `NEEDS_TRANSCRIPT`. Do not fall back to an unofficial transcript scraper.
- One explicit `$publish-routine` request authorizes one complete local publication run without later permission questions for its canonical video ID. When visual facts are needed, the run includes one bounded Ego Browser observation session that plays the video from start to finish and records timestamped factual `manual_observation` notes under ignored `private-inputs/`. It also permits one initial frame-capture run, at most two named recapture passes, and cto hash-bound approval recorded as `cto under Hui publication delegation`. This is operational authorization, not a copyright or licensing claim; it does not authorize another source, another observation session, downloads, retained observation screenshots, Git shipping, or deployment.
- Do not publish full transcripts or long source quotations.
- Store source timestamps and short factual verification notes only when needed to audit an extracted exercise.
- A removed, private, age-restricted, or embedding-disabled video must not break the routine page. Show attribution and a direct source link with an availability notice.
- Production HTML must use a Content Security Policy that permits application resources from the same origin and YouTube frames only from `https://www.youtube.com`; routines cannot add origins or executable markup.

Current platform references:

- [YouTube caption download authorization](https://developers.google.com/youtube/v3/docs/captions/download)
- [YouTube embedded player requirements](https://developers.google.com/youtube/player_parameters)
- [YouTube API data and content policies](https://developers.google.com/youtube/terms/developer-policies)

## 5. Information Architecture

### Catalog page

- Product name and short explanation.
- Visible search label, input, and clear action.
- Filters for goal, muscle group, equipment, difficulty, and workout structure.
- Active-filter summary and “Clear all” action.
- Result count announced accessibly after changes.
- Routine cards with title, summary, difficulty, goal, muscles, equipment, and structure.
- Distinct loading, data-error, unexpected-error, and no-results states.

### Routine detail page

- Title, summary, difficulty, workout type, goals, muscles, and equipment.
- Ordered warm-up, main, and cool-down blocks when provided.
- Accurate rendering for repetitions, holds, timed intervals, distance, sets, rounds, rest, per-side work, and block formats.
- Source title, channel, source-check date, direct link, availability notice, and responsive embed when allowed.
- Qwen-review date and a concise source/provenance statement.
- Safety notice before workout instructions: stop for pain, dizziness, or unusual symptoms and seek qualified help for medical or injury-related needs.

### URL behavior

- `/` displays the catalog.
- `/?q=dumbbell&difficulty=beginner` restores catalog search and filters.
- `/?routine=<routine-id>` opens a shareable detail state.
- Entering and leaving detail view preserves the prior catalog query/filter state.
- Back, Forward, reload, repeated parameters, unknown filters, and malformed values have deterministic behavior.
- The app canonicalizes valid query parameters in a stable order and ignores unsupported values without executing or rendering them.
- Repeated filter values are deduplicated and sorted; repeated free-text `q` values use the first non-empty value.

## 6. Search and Filter Contract

### Searchable fields

- Routine title and summary.
- Goal, workout type, and structure.
- Muscle groups and equipment.
- Exercise names and approved aliases.
- Source channel and source video title.

### Normalization

- Trim leading/trailing whitespace.
- Compare case-insensitively.
- Collapse repeated whitespace.
- Ignore common punctuation and diacritic differences.
- Use a versioned, reviewable alias file; do not call AI at search time.
- Do not index or infer routine duration from edited source-video length.
- Ignore generic request words such as `workout` and `routine` when evaluating relevance; a generic-only query returns the filtered catalog rather than creating a false match.
- Prefer routines matching every meaningful term. When none exist, show routines matching at least one meaningful term as explicitly labelled closest matches.

### Ranking

For a non-empty query, sort deterministically by:

1. Exact routine-title match.
2. Routine-title prefix match.
3. All remaining text tokens present in the title.
4. All meaningful terms matched across exercise, goal, muscle, equipment, structure, or source fields.
5. For closest matches only, more matching terms, then more title-term matches.
6. Alphabetical title, then stable routine ID, as tie-breakers.

### Filter combination

- Multiple values within one filter category use OR logic.
- Different filter categories use AND logic.
- Search and filters combine with AND logic.
- Selected filters remain exact constraints even when free-text search falls back to closest matches.
- No search or filters returns all published routines in alphabetical order.
- Draft, reviewed-but-unpublished, rejected, and `needs_transcript` records never enter the public catalog.

## 7. Routine Data Contract

Each routine uses JSON Schema version 2. The example below is valid JSON, not enum documentation:

```json
{
  "schemaVersion": 2,
  "id": "full-body-dumbbell-circuit",
  "status": "draft",
  "title": "Full-Body Dumbbell Circuit",
  "summary": "A three-round dumbbell circuit.",
  "durationMinutes": 30,
  "difficulty": {
    "level": "beginner",
    "basis": "reviewer_rubric",
    "notes": "Uses basic movement patterns and controlled transitions."
  },
  "workoutType": "full-body",
  "goals": ["strength"],
  "muscleGroups": ["quadriceps", "glutes", "shoulders"],
  "equipment": ["dumbbell"],
  "blocks": [
    {
      "order": 1,
      "name": "Main circuit",
      "phase": "main",
      "format": "circuit",
      "repeatCount": 3,
      "durationSeconds": null,
      "restBetweenRoundsSeconds": 60,
      "formatConfig": {
        "kind": "circuit",
        "rounds": 3
      },
      "exercises": [
        {
          "order": 1,
          "name": "Goblet squat",
          "prescription": {
            "mode": "reps",
            "value": 10,
            "unit": "reps",
            "sets": null,
            "perSide": false
          },
          "restAfterSeconds": 60,
          "notes": null,
          "evidence": {
            "startSeconds": 120,
            "endSeconds": 180,
            "confidence": "high"
          }
        }
      ]
    }
  ],
  "source": {
    "platform": "youtube",
    "videoId": "mzLUHqZ6YFE",
    "url": "https://www.youtube.com/watch?v=mzLUHqZ6YFE",
    "videoTitle": "Original title",
    "channelName": "Original channel",
    "availability": "unknown",
    "checkedAt": "2026-08-20"
  },
  "provenance": {
    "inputType": "authorized_transcript",
    "inputSha256": "0000000000000000000000000000000000000000000000000000000000000000",
    "extractorVersion": "routine-extractor-v1",
    "extractedAt": "2026-08-20T00:00:00+08:00",
    "warnings": []
  },
  "review": null
}
```

### Enumerations

- Status: `draft`, `reviewed`, `published`, `rejected`, `needs_transcript`.
- Difficulty: `beginner`, `intermediate`, `advanced`; basis is `source_stated` or `reviewer_rubric`.
- Block format: `straight_sets`, `circuit`, `superset`, `interval`, `emom`, `amrap`, `follow_along`, `other`.
- Prescription mode: `reps`, `time`, `hold`, `distance`, `source_only`.
- Provenance input: `authorized_caption`, `authorized_transcript`, `authorized_notes`, `manual_observation`.
- Source availability: `available`, `unavailable`, `embedding_disabled`, `unknown`.
- Evidence confidence: `high`, `medium`, `low`.

Exact `formatConfig` shapes are declared in `schema/supported-formats.json` and enforced conditionally by the routine schema. Circuits and supersets declare their rounds; intervals declare work, rest, and round timing; EMOM declares its minute count and per-minute assignments; AMRAP declares its time cap; follow-along blocks declare their total duration. Unsupported or contradictory combinations fail instead of being inferred.

### Review and lifecycle shape

A published record replaces `review: null` with:

```json
{
  "reviewedBy": "Qwen through cc-suite",
  "reviewedAt": "2026-08-21T23:30:00+08:00",
  "sourceMatch": "verified",
  "availabilityWarningAcknowledged": false,
  "notes": "Qwen evidence review qwen-review-example approved this draft against the authorized input."
}
```

Allowed lifecycle transitions are `draft → needs_transcript`, `draft → rejected`, `draft → reviewed`, `reviewed → draft`, and `reviewed → published`. Only deterministic commands may create reviewed or published records, and they must refuse every missing gate rather than silently repairing data. `scripts/import-qwen-review.mjs` accepts only a complete exact-target Qwen approval, binds it to the source and draft hashes, and changes the ignored draft to `reviewed`. `scripts/promote-routine.mjs --input <private-input-path> --review <review-path> <draft-path>` verifies that record, writes a `published` copy under `data/routines/`, and rereads the output before reporting success.

### Contract rules

- Use `null` for an unsupported numeric value; never infer a number.
- Conditional schema rules enforce the fields allowed for each prescription mode.
- `source_only` is allowed in a published routine when Qwen verifies that the authorized source establishes the exercise but does not state a numeric target; it must never be silently replaced with an inferred number.
- Difficulty requires a basis and short rationale; do not present it as a medical suitability assessment.
- Block and exercise order must be unique and sequential.
- The source URL and video ID must agree; accept only allowlisted YouTube host forms and an 11-character video ID.
- A published routine requires at least one exercise, completed review fields, valid provenance, a source-registry approval, and valid evidence timestamps when timestamps are claimed.
- Publication requires source availability `available` or `embedding_disabled`. The latter requires `review.availabilityWarningAcknowledged: true`; `unknown` and `unavailable` block promotion.
- Duplicate routine IDs fail the catalog. Duplicate published video IDs fail unless `content/sources.json` records an approved one-video/multiple-routine exception.
- Free-text fields have length limits and are rendered as text, never trusted HTML.
- Canonical tags are English and come from controlled vocabulary files; UI localization is deferred.

## 8. Extraction and Review Contract

Create `.codex/agents/routine-extractor.toml` using the repository's existing agent format, but set its sandbox to read-only and verify the configuration against the installed Codex version during implementation.

### Input

```text
Video URL: <YouTube URL>
Authorized input: <repository-relative path under private-inputs/>
Input type: authorized_caption | authorized_transcript | authorized_notes | manual_observation
```

`manual_observation` requires reviewer-authored timestamped notes under `private-inputs/`; a bare claim that the video was watched is not acceptable evidence. Notes created by cto through an explicitly authorized exact-video Ego Browser run must record the canonical URL and video ID, `cto through Ego Browser`, an opaque authorization reference, the observation date, start-to-finish coverage, and timestamped factual observations.

### Output

The subagent returns exactly one JSON envelope and no surrounding prose or Markdown fences. It does not write a repository file. The envelope shape is `{ "status": <status>, "candidate": <draft-or-null>, "warnings": [...] }`; fenced, prefixed, suffixed, duplicated, or otherwise non-envelope output is rejected as `INVALID_ENVELOPE` by the deterministic boundary.

- `READY_FOR_REVIEW`: candidate satisfies extraction-output shape.
- `NEEDS_TRANSCRIPT`: authorized input is missing or insufficient.
- `INVALID_SOURCE`: source URL or identity is invalid.
- `SCHEMA_FAILED`: candidate cannot satisfy the draft schema.
- `INVALID_ENVELOPE`: output is not exactly one valid response envelope.

### Responsibilities

1. Validate and canonicalize the source URL/video ID.
2. Read the schema, controlled vocabularies, and supplied authorized input.
3. Extract only supported facts.
4. Preserve timestamps when available.
5. Use `null`, confidence, and warnings for uncertainty.
6. Return draft status only; never return `published`.
7. Keep transcript text and long quotations out of its response.

### Deterministic import

`scripts/import-draft.mjs` accepts exactly one strict response envelope on standard input, requires `READY_FOR_REVIEW` plus a draft candidate, validates it, derives `data/drafts/<video-id>--<routine-id>.json` from validated identifiers, refuses an existing destination unless `--replace` is explicitly supplied for that exact pair, and rereads the saved file for equality. Callers cannot supply an arbitrary output path. The importer—not the model—owns file writing.

### Evidence review checklist

- Confirm source approval, video ID, title, channel, link, and availability.
- Explicitly acknowledge the fallback warning before publishing an embedding-disabled source.
- Compare exercise order and evidence timestamps with the source.
- Verify every set, rep, round, interval, hold, distance, rest, and side.
- Preserve source-unknown values as `null`; approve `source_only` only when the authorized evidence and Qwen support that absence.
- Apply controlled exercise names and tags without changing meaning.
- Apply the documented difficulty rubric and record its basis.
- Remove medical, calorie-burn, injury-treatment, or personalized suitability claims.
- Promote to `published` only through the promotion command after every check passes.

## 9. Implementation Work Items

### WI-0: Bootstrap tooling and TDD gates

- **Description:** Establish the vanilla project, test runners, ignore rules, and quality-gate configuration before product behavior.
- **Dependencies:** None.
- **Expected files:** `package.json`, Vite configuration if needed, `.gitignore`, `src/router.js`, `.codex/tdd-guardian/config.json`.
- **Acceptance criteria:**
  - [ ] The project uses semantic HTML, CSS, and modular vanilla JavaScript without a UI framework.
  - [ ] Scripts exist for development, production build, unit tests, and browser tests; WI-1 adds the schema, import, and catalog commands after their first failing tests.
  - [ ] `private-inputs/`, `data/drafts/`, local TDD state, secrets, and backups are excluded from Git and production assets.
  - [ ] `$tdd-guardian init` runs only after test tools exist; its diff is reviewed, and enforcement switches start off. Enabling them is a later explicit, evidence-based decision after all configured lanes are stable.
  - [ ] New behavior begins with a meaningful failing test.
- **Required tests:**
  - Unit runner collection probe discovers nonzero intended tests once the lane is populated — assertion level: Level 1 output verification.
  - Browser runner lists its project without deploying or contacting production — assertion level: Level 1 output verification.

### WI-1: Implement schema, source registry, importer, and catalog builder

- **Description:** Make routine data expressive, safe, review-gated, and loadable by a static browser.
- **Dependencies:** WI-0.
- **Expected files:** `schema/routine.schema.json`, `schema/supported-formats.json`, `content/sources.json`, `content/catalog-policy.json`, controlled vocabulary files, `scripts/import-draft.mjs`, `scripts/promote-routine.mjs`, `scripts/validate-routines.mjs`, `scripts/build-catalog.mjs`, fixtures.
- **Acceptance criteria:**
  - [ ] Schema version 2 and conditional prescription rules cover every format in Section 7.
  - [ ] Importer accepts one strict response envelope on standard input, accepts `READY_FOR_REVIEW` drafts only, derives its confined destination from the validated video and routine IDs, handles exact-pair collision policy, and verifies the saved bytes/content.
  - [ ] Promotion accepts reviewed drafts only, recomputes the authorized input hash, refuses every missing source/review/provenance/availability gate, writes published records only under `data/routines/`, and verifies the saved output.
  - [ ] Validator checks schema, IDs, sources, provenance, review state, timestamps, duplicates, vocabulary, and policy counts.
  - [ ] Catalog builder includes all and only published records in the documented envelope and deterministic, stably sorted browser file.
  - [ ] Repeated builds from unchanged inputs are byte-identical.
  - [ ] Validation errors name the file and failing field without revealing transcript contents.
- **Required tests:**
  - Valid fixtures for straight sets, circuits, supersets, intervals, AMRAP, and EMOM return exact normalized results — assertion level: Level 1 output verification.
  - Invalid conditional fields, URLs, IDs, timestamps, order, provenance, review state, duplicates, and path traversal fail with exact errors — assertion level: Level 1 output verification.
  - Importer writes and rereads one draft in a temporary directory and changes no other file — assertion level: Level 2 side-effect verification.
  - Promotion accepts a fully reviewed fixture and rejects draft, missing-review, bad-source, and unexpected-destination cases — assertion level: Level 2 side-effect verification.
  - Two builds from identical fixtures have identical SHA-256 values — assertion level: Level 1 output verification.

### WI-2: Build the catalog page

- **Description:** Load the generated catalog and render all and only published routines as responsive, accessible cards.
- **Dependencies:** WI-1.
- **Expected files:** `index.html`, `src/styles.css`, `src/app.js`, `src/catalog.js`.
- **Acceptance criteria:**
  - [ ] The browser fetches the single generated catalog path; it does not attempt directory discovery.
  - [ ] Initial load shows each published routine once in stable alphabetical order.
  - [ ] Cards expose summary fields and an accessible detail action.
  - [ ] Loading, data-error, unexpected-error, and no-results states are distinct.
  - [ ] The page has no horizontal scroll at 360 px and remains readable through 1440 px.
- **Required tests:**
  - Catalog renderer returns exact card IDs/order from a real fixture catalog — assertion level: Level 1 output verification.
  - Unpublished fixtures never reach the generated file or rendered cards — assertion level: Level 1 output verification.
  - Browser test verifies keyboard navigation, focus visibility, and result-count announcements — assertion level: Level 3 real integration.

### WI-3: Implement deterministic search, filters, and URL state

- **Description:** Add keyword search, ranking, filters, canonical query state, and reset behavior.
- **Dependencies:** WI-2.
- **Expected files:** `src/search.js`, `src/filters.js`, `src/router.js`, alias/vocabulary data, related tests.
- **Acceptance criteria:**
  - [ ] Search follows every normalization, mixed-query, ranking, remaining-token AND, and tie-break rule in Section 6.
  - [ ] Filters use OR within a category and AND across categories.
  - [ ] Valid state survives reload, Back, Forward, and detail navigation.
  - [ ] Unknown or malformed query values are ignored safely and canonicalized consistently.
  - [ ] Clearing all controls restores the full alphabetical catalog.
- **Required tests:**
  - Title, prefix, token, tag, alias, punctuation, case, and diacritic cases return exact ordered IDs — assertion level: Level 1 output verification.
  - Same-category OR and cross-category AND combinations return exact IDs — assertion level: Level 1 output verification.
  - Empty, repeated, unknown, malicious-looking, and malformed query values return safe deterministic state — assertion level: Level 1 output verification.
  - Browser test verifies reload and history restoration — assertion level: Level 3 real integration.

### WI-4: Implement routine details and safe YouTube playback

- **Description:** Render every workout structure accurately with source attribution and safe external content handling.
- **Dependencies:** WI-2.
- **Expected files:** `src/detail.js`, related markup, styles, and tests.
- **Acceptance criteria:**
  - [ ] Detail output distinguishes reps, time, hold, distance, rest, rounds, and per-side work.
  - [ ] `null` values are omitted rather than rendered as zero or guessed text.
  - [ ] All catalog strings render via text-safe DOM APIs; no routine data enters `innerHTML`.
  - [ ] Embed URLs are constructed only from validated video IDs and an allowlisted YouTube embed origin.
  - [ ] External source links use a safe new-tab relationship or same-tab navigation; they cannot retain opener access.
  - [ ] Source attribution, availability, review date, provenance summary, and safety notice are visible.
  - [ ] An unavailable or embed-disabled source omits the iframe and shows an availability message plus direct link; an unknown routine shows a not-found message plus catalog link.
- **Required tests:**
  - Each supported block/prescription fixture produces exact visible labels and order — assertion level: Level 1 output verification.
  - HTML/script-like fixture strings render as literal text and do not create executable DOM — assertion level: Level 3 real integration.
  - Invalid video IDs cannot produce an iframe URL — assertion level: Level 1 output verification.
  - Browser test verifies catalog-detail-back navigation and source link behavior — assertion level: Level 3 real integration.

### WI-5: Create and evaluate the read-only extraction subagent

- **Description:** Add the project-local agent contract and prove the deterministic validation/import boundary around its nondeterministic output.
- **Dependencies:** WI-1.
- **Expected files:** `.codex/agents/routine-extractor.toml`, `docs/content-workflow.md`, prompt-evaluation fixtures, validator/importer tests.
- **Acceptance criteria:**
  - [ ] Agent configuration is read-only and cannot claim publishing authority.
  - [ ] Agent accepts only the documented inputs and returns one documented status plus a draft candidate.
  - [ ] Missing or insufficient input returns `NEEDS_TRANSCRIPT` and no publishable output.
  - [ ] Output is exactly one strict JSON envelope; fences and surrounding prose fail closed.
  - [ ] Unsupported values remain `null`; ambiguity is captured in warnings/confidence.
  - [ ] The deterministic importer rejects published status, bad schema, traversal, unexpected destination, and accidental overwrite.
  - [ ] One explicit exact-source publication request authorizes one bounded extraction and exactly one read-only Qwen review; neither is auto-retried.
- **Required tests:**
  - Static inspection verifies read-only sandbox and draft-only instructions — assertion level: Level 1 output verification.
  - Deterministic tests cover all importer accept/reject paths — assertion level: Level 1 output verification.
  - Reviewed prompt-evaluation fixtures cover complete, missing, ambiguous, unsupported-number, and invalid-source inputs — assertion level: non-mechanical inspection evidence unless a live run is explicitly authorized.

### WI-6: Run the example-video pilot

- **Description:** Prove the complete content workflow with `https://www.youtube.com/watch?v=mzLUHqZ6YFE` when authorized input exists.
- **Dependencies:** WI-5 and authorized transcript/notes supplied by Hui or the creator.
- **Expected files:** one draft, one reviewed routine, a source-registry entry, and a concise review record; no transcript is committed.
- **Acceptance criteria:**
  - [ ] Canonical video ID is `mzLUHqZ6YFE`.
  - [ ] Without authorized input, the item remains truthfully blocked as `NEEDS_TRANSCRIPT` and independent software work continues.
  - [ ] With authorized input, the read-only extractor returns a candidate and the importer creates only the expected draft.
  - [ ] Qwen verifies every exercise and prescription against the exact authorized source input.
  - [ ] The review record captures elapsed review minutes and corrected-field count so batch size and launch policy can be based on measured effort.
  - [ ] The promoted record passes validator, build, search, and detail checks.
- **Required tests:**
  - Validator and catalog builder accept the reviewed pilot record — assertion level: Level 1 output verification.
  - Browser test finds the pilot through title, exercise, tag, and source behavior — assertion level: Level 3 real integration.
  - Qwen evidence review maps every claimed exercise to evidence or explicitly supports an absent timestamp; the importer verifies the matching approval record.

### WI-7: Build the feature-validation catalog

- **Description:** Add enough reviewed content to test materially different workout structures without pretending the launch catalog is complete.
- **Dependencies:** WI-1; authorized source-candidate collection starts on day zero in parallel, and WI-6 may supply one record but is not required when its input is blocked.
- **Expected files:** at least three reviewed routines under `data/routines/` from approved sources.
- **Acceptance criteria:**
  - [ ] Three published routines represent at least three distinct block formats, including one rep-based and one time-based routine.
  - [ ] Each source appears in the approved source registry and uses an authorized input route.
  - [ ] Every record passes schema, provenance, review, duplicate, build, and discoverability checks.
  - [ ] These three records satisfy feature validation only; UI copy or reports do not describe them as the full launch catalog.
- **Required tests:**
  - Validation reports exact count and format coverage — assertion level: Level 1 output verification.
  - Each routine is discoverable by title and one primary tag — assertion level: Level 1 output verification.
  - Browser smoke test opens all three and renders their distinct structures — assertion level: Level 3 real integration.

### WI-8: Complete feature-level quality and documentation

- **Description:** Prove the static application and document safe local use and content maintenance.
- **Dependencies:** WI-3, WI-4, and WI-7.
- **Expected files:** `README.md`, final accessibility/browser tests, content workflow documentation.
- **Acceptance criteria:**
  - [ ] Controls have accessible names, keyboard operation, visible focus, and appropriate result announcements.
  - [ ] Color contrast meets WCAG 2.2 AA.
  - [ ] Automated scanning reports no serious or critical accessibility violations on catalog, empty, error, and detail states.
  - [ ] Production build succeeds and functions from a local static server.
  - [ ] README documents setup, commands, generated-data policy, search semantics, source policy, review flow, and milestone distinction.
  - [ ] Built assets contain no secrets, private inputs, drafts, backups, or local TDD state.
  - [ ] CSP permits same-origin application resources and frames only from the exact YouTube embed origin.
- **Required tests:**
  - Every configured lane passes with nonzero test counts — assertion level: Level 1 output verification.
  - Production-build browser test loads catalog, search, and one routine from built assets — assertion level: Level 3 real integration.
  - Accessibility tests inspect real rendered states — assertion level: Level 3 real integration.
  - Build-artifact inspection proves excluded paths/content are absent — assertion level: Level 1 output verification.


### WI-15: Preserve source-unknown prescriptions and correct the pilot exercise list

- **Description:** Allow a Qwen-supported routine to keep target repetitions or sets blank when the authorized evidence does not state them, and add Hui's visually verified final arm curl to the example-video draft.
- **Dependencies:** WI-6.
- **Expected files:** `scripts/lib/routine-data.mjs`, publication and contract tests, extraction/review documentation, one new accepted ADR, and the ignored evidence/draft pair for `mzLUHqZ6YFE`.
- **Acceptance criteria:**
  - [ ] Publication accepts schema-valid `null` prescription values, including `source_only`, when the exact authorized evidence and Qwen approval support that absence.
  - [ ] No extractor, reviewer, or deterministic command invents target repetitions or sets.
  - [ ] The page omits unknown prescription text rather than displaying zero, a guess, or an empty label.
  - [ ] The pilot draft contains the final arm curl in source order, with unknown target repetitions and sets left `null`.
  - [ ] Qwen reviews only the revised authorized evidence and revised draft; a non-approval leaves the routine as `draft`.
- **Required tests:**
  - Unit validation accepts a published fixture whose prescription is valid but source-unknown, while still requiring `published` status - assertion level: Level 1 output verification.
  - Integration tests prove the extractor, Qwen prompt, and workflow preserve supported absence as `null` - assertion level: Level 1 output verification.
  - Decision-record tests prove the new public-content contract is recorded without rewriting accepted history - assertion level: Level 1 output verification.

### WI-16: Publish the Qwen-reviewed pilot without an approval-basis field

- **Description:** Treat Hui's explicit instruction to publish this exact source as the source-registry decision, record no separate `approvalBasis` field, and promote the already hash-bound Qwen-reviewed routine.
- **Dependencies:** WI-15.
- **Expected files:** `content/sources.json`, publication-policy documentation, one accepted ADR, contract tests, and `data/routines/my-biggest-battle-big-back-day.json`.
- **Acceptance criteria:**
  - [ ] The source registry identifies the exact canonical YouTube source, records Hui and the authorization date, and omits `approvalBasis`.
  - [ ] Basis-free approval does not bypass Qwen approval, input/draft hashes, schema, availability, or safe-source checks.
  - [ ] Deterministic promotion creates exactly one published routine whose sixth exercise is `Arm curl` with target sets and repetitions `null`.
  - [ ] Content validation, catalog generation, production build, and the browser journey pass with the published pilot.
- **Required tests:**
  - Integration contract tests prove the standing policy and accepted MADR do not require `approvalBasis` - assertion level: Level 1 output verification.
  - Integration pipeline tests prove a registry entry without `approvalBasis` can support promotion while an absent or unapproved entry still fails - assertion level: Level 2 side-effect verification.
  - Browser tests find and open the published pilot from the generated catalog - assertion level: Level 3 real integration.

### WI-9: Scale to the confirmed content-launch target

- **Description:** Repeat the reviewed workflow until `content/catalog-policy.json` is satisfied.
- **Dependencies:** WI-8, measured pilot review effort, and Hui's confirmation of the source list, launch count, category minimums, and batch size.
- **Expected files:** the confirmed number of reviewed routine files and updated source registry.
- **Acceptance criteria:**
  - [ ] Published count equals or exceeds the confirmed target; the target is chosen after reviewing pilot effort rather than inherited from the proposal.
  - [ ] Confirmed workout-type and equipment-category minimums are satisfied.
  - [ ] Every routine remains valid, reviewed, attributed, discoverable, and unique under the approved exception rules.
  - [ ] No batch extraction, paid API use, or retry occurs without the authorization required at execution time.
  - [ ] Full launch catalog passes build and browser sampling before any deployment request.
- **Required tests:**
  - Policy validator reports exact counts and category coverage — assertion level: Level 1 output verification.
  - Every routine is discoverable by title and primary tags — assertion level: Level 1 output verification.
  - Deterministic sampling opens at least one routine from every required category and structure — assertion level: Level 3 real integration.

## 10. Dependency and Execution Order

```text
WI-0 → WI-1 → WI-2 → WI-3
             ↘ WI-4
       WI-1 → WI-5 → WI-6 → WI-15 → WI-16
       WI-1 → WI-7
WI-3 + WI-4 + WI-7 → WI-8 → WI-9
```

Authorized source-candidate collection begins alongside WI-0 without downloading or extracting content. WI-6 may proceed when its authorized input is available. Its absence blocks only that pilot, not independent UI and fixture work. Implement one work item at a time within each dependency lane. For new behavior: first run a meaningful failing test, implement the smallest complete change, rerun the narrow test, then run the applicable broader lane.

## 11. Risks and Controls

| Risk | Control |
|---|---|
| Authorized transcript/notes are unavailable | Return `NEEDS_TRANSCRIPT`; continue independent software work and never substitute scraping. |
| AI invents workout facts | Read-only draft agent, `null` for unsupported values, exact-target Qwen evidence review, hash binding, and deterministic validation. |
| Agent writes or publishes unexpectedly | Read-only sandbox; parent-owned importer; pre/post worktree inspection; no model publishing authority. |
| Routine model cannot represent real workouts | Tagged prescription and block formats plus fixtures for materially different structures. |
| Individual JSON files are not browser-loadable | Deterministic catalog generator produces one documented static asset. |
| Untrusted data injects markup or bad embeds | Length/schema limits, text-safe DOM rendering, video-ID validation, and allowlisted embed origin. |
| Difficulty label implies suitability | Require source/rubric basis and state that difficulty is descriptive, not medical advice. |
| Feature completion is confused with content readiness | Separate feature-ready and launch-ready milestones with distinct counts and reports. |
| Video disappears or disables embedding | Track availability and checked date; show direct attribution/link fallback. |
| Catalog/search rules drift | Versioned vocabulary/aliases, deterministic ranking, expected-ID regression fixtures. |
| Batch review cost is guessed | Measure pilot review time and correction count before setting batch size or final launch target. |
| Catalog size eventually harms client performance | Record generated byte size and measured browser timings; set a threshold from observed data before adding pagination or server search. |

## 12. Deferred / Out of Scope

- User accounts, favorites, workout history, timers, reminders, and personalized recommendations.
- Medical, rehabilitation, nutrition, injury-specific, or calorie-burn advice.
- Camera-based exercise-form grading.
- Runtime AI search, semantic/vector search, or chatbot features.
- Scraping/downloading YouTube media or arbitrary public captions.
- Admin dashboard; review is file/command based for the MVP.
- Localization beyond English canonical data.
- Deployment, domain purchase, analytics, advertising, and monetization.

## 13. Decisions Required Before Implementation or Batch Work

Defaults may guide planning, but the decision must be recorded before its dependent work:

1. **Recorded for WI-0:** use vanilla HTML/CSS/JavaScript with Vite.
2. **Recorded for WI-1:** always rebuild `public/data/catalog.json` and never commit it.
3. **Before WI-6:** supply or identify authorized input for `mzLUHqZ6YFE`; otherwise accept `NEEDS_TRANSCRIPT` for the pilot.
4. **Before WI-9:** review the measured pilot effort, then confirm the launch target, category minimums, and batch size. Twenty routines, four workout types, and three equipment categories including `none` remain proposals only.
5. **Before any live model batch:** approve the exact source list and run count; no automatic retry.

## 14. Definition of Done

### Feature-ready

WI-0 through WI-8 are verified except that WI-6 may remain blocked solely by missing authorized input when three other reviewed routines satisfy WI-7. Every configured check must pass; a build alone is insufficient.

### Content-launch ready

Feature-ready is verified, WI-6 is either verified or explicitly removed from the launch requirement by Hui, WI-9 is verified against the confirmed policy, and no required source, review, test, accessibility, or build item remains unfinished.

Neither milestone authorizes deployment or publication. Those remain separate gated actions requiring explicit target-specific approval.
