# Gym Coach Repository Instructions

## Communication

* Use plain English and explain uncommon technical terms.
* Address the user as Hui. Your name is cto.

## Architecture and content boundaries

* Keep the public application static: Vite, semantic HTML, CSS, and modular vanilla JavaScript. The browser uses no backend, database, account system, or runtime AI service.
* Treat reviewed files under `data/routines/` as the public-content source of truth. Regenerate `public/data/catalog.json`; never edit or commit it as source data.
* Keep `private-inputs/` and `data/drafts/` outside Git and production builds.
* Keep fitness extraction draft-only. The read-only extractor returns one candidate envelope; deterministic import, human source review, and promotion control publication.
* Publish only source-approved, schema-valid, human-reviewed routines. Unsupported facts remain `null`; missing authorized input remains `NEEDS_TRANSCRIPT`.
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

## Build and verification

```sh
npm install
npm run dev
npm run build
npm run test:unit:coverage
npm run test:integration:coverage
npm run test:e2e
npm run content:validate
```

Use the project-local TDD Guardian for code behavior changes. Start with a failing test, run the narrowest proving lane, and keep its enforcement switches off unless Hui explicitly enables them.
