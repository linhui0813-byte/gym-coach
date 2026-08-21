---
status: accepted
date: 2026-08-21
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
---

# Build the public catalog deterministically from reviewed JSON

## Context and Problem Statement

Ratified retrospectively. One reviewed JSON file per routine provides clear review ownership, but a static browser cannot discover a directory of files. The public catalog also needs a boundary that excludes drafts and produces reproducible assets.

## Considered Options

* Let the browser discover individual routine files
* Treat a manually maintained catalog file as the source of truth
* Treat reviewed routine files as source and generate the browser catalog deterministically

## Decision Outcome

Chosen option: "Treat reviewed routine files as source and generate the browser catalog deterministically", because it separates human-reviewed content from derived delivery data and allows validation before publication.

Files under `data/routines/` are the public-content source of truth. `scripts/build-catalog.mjs` validates and stably sorts published records into the ignored `public/data/catalog.json` artifact without volatile timestamps.

### Consequences

* Good, because drafts, rejected records, and unreviewed content cannot enter the catalog through ordinary builds.
* Good, because unchanged inputs produce byte-identical output that can be checked mechanically.
* Bad, because development and production builds must regenerate the catalog.
* Bad, because a schema change may require an explicit migration decision after published records exist.

## Confirmation

Run `npm run content:validate`, `npm run catalog:build`, and `npm run build`. `tests/integration/content-pipeline.test.js` verifies publication gates and deterministic hashes; `tests/integration/build-artifacts.test.js` verifies the production boundary.

## More Information

* [Generated-data policy](../../README.md#generated-data)
* [Content workflow](../content-workflow.md)
