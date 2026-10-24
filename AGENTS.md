# Gym Coach Repository Instructions

## Communication

* Use plain English and explain uncommon technical terms.
* Address the user as Hui. Your name is cto.

## Versioning

* Give every upgrade a new `MAJOR.MINOR.PATCH` version before merging it into `main`. Use Hui's specified version; otherwise increment major for breaking changes, minor for new features, and patch for fixes.
* Keep `package.json` and both root version fields in `package-lock.json` synchronized. Record each version and its changes in `CHANGELOG.md`.

## Current reviewer selection (2026-09-08)

Hui selected Grok for new exact-source evidence reviews because Qwen quota is exhausted. For new review calls in this workflow, use `npm run --silent review:grok -- --input <authorized-input> --draft <imported-draft>` and `docs/grok-routine-review-prompt.md`. This replaces only the provider and transport in the Qwen-named instructions below: Grok receives exactly the same two documents inline with paths and hashes, has zero tools, and requires a verified local job record before `npm run review:accept` can accept its result.

Preserve completed Qwen approvals and their real reviewer identity. Keep the existing extraction, observation, review, correction, repair, capture, exact-preview, promotion, Git, and deployment limits unchanged. Legacy counters such as `totalQwenCompletions` count both providers. No fallback or extra completion is authorized by provider failure. Historical routes without a verified Grok boundary still fail closed. Curator-authored review remains a separate Qwen workflow. See proposed ADR 0027 for the implementation and its limits.

## Architecture and content boundaries

* Keep the public frontend static: Vite, semantic HTML, CSS, and modular vanilla JavaScript. ADR 0029 permits Firebase Authentication with Google and Cloud Firestore only for private personal workouts. Keep the reviewed public catalog separate, use per-user ownership rules, and add no runtime AI or custom application backend.
* Treat published files under `data/routines/` as the public-content source of truth. Regenerate `public/data/catalog.json`; never edit or commit it as source data.
* Keep `private-inputs/`, `data/drafts/`, and `data/reviews/` outside Git and production builds.
* Keep fitness extraction draft-only. The read-only extractor returns one candidate envelope; deterministic import, Qwen evidence review, and promotion control publication.
* Keep exact-source evidence recovery bounded and automatic. One run permits one transcript or caption extraction. Its exact `NEEDS_OBSERVATION` result may open the already-authorized observation and one observation-based extraction; this is not a general retry. If exact manual-observation evidence already exists, resume directly with that final extraction without recollecting the transcript or replaying the video. `INSUFFICIENT_EVIDENCE` after the final evidence blocks publication. Do not ask Hui for another permission during these transitions.
* When Hui requests extraction for an exact source, import a valid candidate and then send exactly the authorized input and imported draft to Qwen through `cc-suite` for one initial read-only Qwen review. Invoke every evidence review whose contract requires JSON with `--result-format json-object`. A completed, exact-target rejection may open one goal-only corrective review only when every non-metadata check and every exercise check is `supported` and the blocked reason identifies only unsupported goal values. Remove only those values, preserve the same authorized input and draft identity, re-import the exact pair, and send the same two targets for one final read-only review. Pass the verified first wrapper to final acceptance with `--goal-correction`; the accepted review must persist and count that earlier job. This permits at most two evidence-review calls and authorizes no other files, evidence changes, or correction fields.
* A semantically approved evidence result may open at most two contract-repair completions only when deterministic validation classifies every defect as mechanical. Each repair is prompt-only with zero tools and receives only the existing result, the version-2 review schema, and machine-readable failure signatures. The importer must preserve the evidence job, prove semantic equality, allow only rejected structural changes, and stop on an identical failure signature or any semantic delta. One run has an absolute maximum of four Qwen completions; its budgets never reset inside that run. The four-completion limit applies only to the exact-source evidence review and contract-repair run described here; it does not govern a separately invoked repository audit such as `$qwen-audit-fix`, whose independently confirmed call budget applies.
* Accept a Qwen approval only through `npm run review:accept`. The command must verify the completed evidence job, exact read targets, goal-only first wrapper when present, repair envelope when present, strict review output, source evidence, and content hashes. Target or hash mismatch, unexpected access, malformed output, unavailable Qwen, a broader semantic rejection, or exhausted budgets keeps the routine as `draft`; none qualifies for contract repair. Do not use a human reviewer as a fallback.
* A goal-only correction or eligible contract repair is part of the current authorized run, not a new requirement. Continue the workflow without asking Hui for another requirement.
* A Qwen-approved source-evidenced draft derived from `manual_observation` may enter one `captured_frame_semantic_correction` only when an exact candidate already bound in its reviewed capture manifest proves that one exercise identity, posture cue, or `perSide` value conflicts with the observation. `npm run semantic-correction:prepare` must bind that target, frame hash, and reported timestamp; archive the original input, draft, and review; replace exactly one observation statement; and change only that exercise's `name`, `notes`, and `prescription.perSide` plus the required lifecycle and provenance hash. Send exactly the corrected input and draft for the second evidence review and normally treat it as final. If that completed exact-target review rejects only because the correction left its own heading and corrected statement internally inconsistent, Hui's explicit factual direction may authorize `npm run semantic-correction:repair` to preserve the initial correction and rejected cc-suite wrapper, repair only that same heading-plus-statement pair, and open one third and final evidence-review call. Accept only with `npm run review:accept -- --semantic-correction`, retain the absolute maximum of four Qwen completions, and permit no second repair. Another target, broader rejection, earlier goal-only evidence review, wider change, or later rejection blocks publication.
* A handed-off preview that Hui rejects after that completed correction-and-repair chain may enter one `rejected_preview_evidence_amendment` only under accepted ADR 0023. The route requires Hui's explicit second bounded observation authorization for the same source from the named timestamp to the exact end, transient screenshots only, and no third observation. `npm run preview-amendment:prepare` archives the complete prior chain and may revise only target 1-4 to seated, append the one observed target 1-5, and make required aggregate/lifecycle changes. Send exactly the amended pair for one fourth and final evidence review and accept only with `npm run review:accept -- --preview-amendment`; no repair remains. `npm run preview-amendment:rebind` preserves targets 1-1 through 1-3, lets the exact Hui-supplied PNG fill 1-4 without capture use, and permits one target-only fifth capture for 1-5. The fifth capture closes the route on success or failure and is not a general retry.
* The exact `lfXhMCOfMqw` preview rejected for its missing 00:47 exercise may enter one `rejected_preview_leading_exercise_amendment` only under accepted ADR 0025. `npm run leading-exercise-amendment:prepare` must verify and archive the original manual observation, six-exercise reviewed draft and approval, version-3 direct-Hui media manifest plus its version-2 rollback, rejected preview digest, both supplied image identities, and the completed second observation. It may insert only Standing machine calf raise at 1-1, move Standing single-leg curl to 1-2 with its evidence start changed from 58 to 63 seconds, shift the other five exercises unchanged, and make required aggregate/lifecycle changes. Send exactly the amended pair for the second and final ordinary evidence review and accept only with `npm run review:accept -- --leading-exercise-amendment`. `npm run leading-exercise-amendment:rebind` must use Hui's exact calf PNG at 1-1, preserve the curl PNG at 1-2, shift every other candidate byte unchanged, and add no capture invocation. Another observation, extraction, semantic edit, exercise, image, or review retry blocks the route.
* Publish only source-approved, schema-valid routines bound to a completed Qwen approval record. Unknown target sets or repetitions remain `null`; unstated or stated but unrepresentable source goals remain `[]`. An unrepresentable goal requires explicit provenance. Any absence may pass only when the exact evidence and Qwen support it; never invent or select a contradictory value. Missing authorized input remains `NEEDS_TRANSCRIPT`.
* Hui's explicit instruction to publish an exact source is sufficient for the source-registry decision. Record the exact canonical identity, `status: approved`, Hui, the date, and an opaque evidence reference; do not require an `approvalBasis` field. Extraction or Qwen review alone never implies publication approval.
* When Hui explicitly asks to add, onboard, or publish one exact YouTube workout, route the request through `$publish-routine`. That exact-source request authorizes one complete local publication run with one designated production-faithful preview checkpoint for Hui. This is the only planned Hui checkpoint; every other safe in-scope recovery continues automatically. It does not authorize another source, Git shipping, or deployment.
* The publication authority includes one bounded Ego Browser observation run for the canonical video ID when visual facts are needed; play the exact video from start to finish and write timestamped factual notes to `private-inputs/<video-id>--manual-observation.md`, including `cto through Ego Browser`, an opaque authorization reference, and start-to-finish coverage. Transient rendered frames may be inspected only inside the authorized task space and must not be exported into repository or private evidence. The run does not authorize another source, a second observation session, video or audio download, or retained observation screenshots. Qwen evidence review remains required.
* The same publication authority permits frame reuse through one initial media-capture run and at most two named recapture passes. Capture from the reviewed draft and keep candidates under ignored `private-inputs/`. After an accepted `captured_frame_semantic_correction`, `npm run semantic-correction:rebind` must preserve every unaffected candidate and invalidate only the corrected target; that exact target may consume one conditional target-only fourth invocation, which closes the route even on failure. This does not authorize five general recaptures. Build a private preview with the production Vite renderer, components, CSS, exact exercise order, and actual candidate bytes. Verify desktop and 390-pixel rendering, hand the exact Ego Browser task space to Hui, and pause in `AWAITING_HUI_PREVIEW_APPROVAL`. If Hui directly supplies finished PNGs and exact target mappings at that checkpoint, a deterministic `direct_hui_supplied` batch may copy only those bytes, preserve a rollback, and rebuild the preview without consuming another browser-capture invocation; it authorizes no image search, download, extraction, or unlisted replacement. Only Hui's explicit approval of the exact composite preview digest may use `approvalMode: "direct_hui"` and permit joint routine/media promotion. Any changed routine, review, image byte, crop, order, or renderer input invalidates that approval. Run all other deterministic media and verification gates without another permission question. This is operational authorization, not a copyright or licensing claim. The static public application never captures video frames.
* Keep feature readiness separate from content-launch readiness. Neither state authorizes deployment.

## Public deployment

* The production website is deployed through Cloudflare Pages at `https://hui-gym-coach-routine.pages.dev/`.
* Cloudflare Pages automatically deploys every push to the production branch, `main`. After a commit succeeds and before pushing it to `main`, ask Hui whether to deploy that commit to the public website. After an authorized push succeeds, verify that Cloudflare deployed the exact pushed commit and that the public URL is available.

## Repository map

* `src/`: catalog, search, filters, URL state, and detail rendering.
* `schema/` and `content/`: routine contract, vocabularies, source approvals, and catalog policy.
* `scripts/`: deterministic import, promotion, validation, and catalog generation.
* `docs/content-workflow.md`: content-review operating procedure.
* `docs/decisions/`: accepted and proposed architecture decision records.
* `plans/`: delivery scope, ordering, and readiness criteria.

## Architecture decision records

* Read `docs/decisions/README.md` before architecture work. Read every accepted ADR affected by the proposed change before planning or editing architecture, content trust, public data contracts, cross-component interfaces, dependencies with architectural impact, or hosting.
* Create a proposed ADR when a decision changes one of those boundaries, is costly to reverse, or has alternatives likely to be reconsidered. Use `docs/decisions/adr-template.md` and the next four-digit number.
* Plans define what and when, operational documentation explains how, and ADRs explain why. Keep rationale in one place and link to it elsewhere.
* AI may draft a proposed ADR. Hui is the only person who may accept or reject an ADR.
* Treat accepted ADR bodies as immutable history. Create a new ADR that supersedes the old record; update only lifecycle metadata and supersession links on the old record.
* Use confirmation only for machine-checkable invariants. Link to stable commands or test names instead of line numbers.
* Keep routine implementation choices, styling changes, ordinary bug fixes, and minor schema-field edits in code, tests, commits, or operational documentation unless they cross an ADR trigger above.

## Browser verification

* Use Ego Browser for interactive and visual QA. Run browser operations through `ego-browser nodejs` and use one isolated Ego Browser task space named for the current QA task.
* At desktop and 390 CSS pixels, verify the rendered catalog and detail pages, test the requested interactions, capture desktop and mobile screenshots, and inspect console errors. Never print cookies, login state, or browser credentials.
* Treat a screenshot timeout or missing screencast frame as a `capture-only failure` only when that task space has already proved the exact page URL, a nonzero viewport, the semantic snapshot, requested interactions, preview assets, and console state. Close that agent-owned failed task space in a dedicated operation, create one fresh replacement task space in the same Ego Browser for the same preview URL, and repeat the complete desktop and 390 CSS-pixel QA from the beginning. This is the only automatic browser retry in one publication run.
* After an earlier Ego Browser operation confirms QA is complete, call `completeTaskSpace(task.id, { keep: false })` in a dedicated final Ego Browser operation, verify that it returns `done: true`, and close the preview server.
* On a second capture-only failure, return `BLOCKED` with both observed errors. User-controlled, inactive, or unassigned task spaces follow Ego Browser's explicit confirmation rules and never enter the automatic retry. Any other Ego Browser or task-space failure follows its existing gate. Use no other browser fallback and do not claim interactive QA passed.

## Build and verification

```sh
npm install
npm run dev
npm run build
npm run test:unit:coverage
npm run test:integration:coverage
npm run test:e2e
npm run content:validate
npm run review:accept -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json < /path/to/cc-suite-wrapper.json
```

Use the project-local TDD Guardian for code behavior changes. Start with a failing test, run the narrowest proving lane, and keep its enforcement switches off unless Hui explicitly enables them.
