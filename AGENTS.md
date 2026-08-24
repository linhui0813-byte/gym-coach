# Gym Coach Repository Instructions

## Communication

* Use plain English and explain uncommon technical terms.
* Address the user as Hui. Your name is cto.

## Architecture and content boundaries

* Keep the public application static: Vite, semantic HTML, CSS, and modular vanilla JavaScript. The browser uses no backend, database, account system, or runtime AI service.
* Treat published files under `data/routines/` as the public-content source of truth. Regenerate `public/data/catalog.json`; never edit or commit it as source data.
* Keep `private-inputs/`, `data/drafts/`, and `data/reviews/` outside Git and production builds.
* Keep fitness extraction draft-only. The read-only extractor returns one candidate envelope; deterministic import, Qwen evidence review, and promotion control publication.
* When Hui requests extraction for an exact source, import a valid candidate and then send exactly the authorized input and imported draft to Qwen through `cc-suite` for one read-only review. This authorizes no other files, retries, or publication.
* Accept a Qwen approval only through `npm run review:accept`. The command must verify the completed job, exact read targets, strict review output, source evidence, and content hashes.
* If Qwen rejects, escalates, is unavailable, reads an unexpected target, or cannot support every claimed fact or supported absence, keep the routine as `draft`. Do not use a human reviewer as a fallback.
* Publish only source-approved, schema-valid routines bound to a completed Qwen approval record. Unknown target sets or repetitions remain `null` and may pass only when the exact evidence and Qwen support that absence; never invent them. Missing authorized input remains `NEEDS_TRANSCRIPT`.
* Hui's explicit instruction to publish an exact source is sufficient for the source-registry decision. Record the exact canonical identity, `status: approved`, Hui, the date, and an opaque evidence reference; do not require an `approvalBasis` field. Extraction or Qwen review alone never implies publication approval.
* When Hui explicitly asks to add, onboard, or publish one exact YouTube workout, route the request through `$publish-routine`. The skill coordinates the commands below and does not expand source, Qwen, media, Git, or deployment authority.
* Automatic exercise-still capture is an offline maintenance operation. It requires Hui's explicit frame-reuse permission for one exact published routine and one run, writes candidates only under ignored `private-inputs/`, and never approves or publishes them. The static public application never captures video frames.
* Keep feature readiness separate from content-launch readiness. Neither state authorizes deployment.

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

* Use the in-app browser for interactive and visual verification when it is available.
* When the in-app browser reports that it is unavailable, use OpenCLI through its Browser Bridge as the browser-testing fallback. Run `opencli doctor` first and proceed only when the daemon, extension, and connectivity checks pass.
* Use an isolated OpenCLI session for each task. Verify the rendered page state, capture desktop and mobile screenshots, test the requested interactions, inspect `console --level error`, and release the session with `opencli browser <session> close` when finished.
* Treat OpenCLI as a replacement for the testing workflow, not as a repair for the OpenAI in-app browser. Keep `OPENCLI_PROFILE`, cookies, and browser credentials out of command output and reports.

## Build and verification

```sh
npm install
npm run dev
npm run build
npm run test:unit:coverage
npm run test:integration:coverage
npm run test:e2e
npm run content:validate
npm run review:accept
```

Use the project-local TDD Guardian for code behavior changes. Start with a failing test, run the narrowest proving lane, and keep its enforcement switches off unless Hui explicitly enables them.
