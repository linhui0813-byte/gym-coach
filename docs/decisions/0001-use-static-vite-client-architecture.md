---
status: accepted
date: 2026-08-21
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
partially-superseded-by: 0029-sync-private-workouts-with-google-and-firebase.md
---

# Use a static Vite and vanilla JavaScript client architecture

## Context and Problem Statement

Ratified retrospectively. The MVP needs to browse, search, filter, and display reviewed routines without accounts, personalized data, or runtime AI. The implementation must run from static hosting and keep operational complexity low.

## Considered Options

* Static Vite application using semantic HTML, CSS, and modular vanilla JavaScript
* Client framework application
* Backend-rendered or full-stack application

## Decision Outcome

Chosen option: "Static Vite application using semantic HTML, CSS, and modular vanilla JavaScript", because the product requirements fit deterministic client behavior and do not justify a backend or framework lifecycle.

Search, filters, and canonical URL state run in the browser as consequences of this choice. Reconsider them through a new ADR if measured catalog size or a new product requirement creates a real server-search or routing decision.

### Consequences

* Good, because deployment requires only static assets and no runtime database, account service, or AI credential.
* Good, because the application remains inspectable and testable with a small dependency surface.
* Bad, because browser memory and bundle size become scaling constraints for a substantially larger catalog.
* Bad, because rich server features require a future architectural decision rather than an incremental hidden change.

## Confirmation

`npm run build` and `npm run test:e2e` verify the static production artifact and client journeys. `tests/integration/bootstrap.test.js` verifies the project commands and runtime contract.

## More Information

* [Architecture and data flow](../../plans/gym-coach-mvp-plan.md#3-architecture-and-data-flow)
