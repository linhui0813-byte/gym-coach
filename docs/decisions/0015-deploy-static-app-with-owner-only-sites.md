---
status: proposed
date: 2026-08-25
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Deploy the static app with owner-only Sites hosting

## Context and Problem Statement

The reviewed static application needs a production deployment while its GitHub repository remains private. GitHub rejected Pages activation because the current account plan does not support Pages for this private repository, so the project needs a hosting path that preserves the accepted browser-only architecture and does not expose source visibility or add application services.

## Considered Options

* Make the GitHub repository public and use GitHub Pages
* Upgrade the GitHub account plan and use private-repository Pages
* Deploy through owner-only OpenAI Sites with the official Sites and Cloudflare Vite adapters
* Keep only the validated local build and defer deployment

## Decision Outcome

Proposed option: "Deploy through owner-only OpenAI Sites with the official Sites and Cloudflare Vite adapters", because it completes the authorized deployment without changing repository visibility and keeps the product as static client assets.

The Cloudflare Worker entrypoint delegates requests to the platform static-asset binding. It contains no catalog logic, account system, database, runtime AI, or application API. `.openai/hosting.json` stores only the opaque project ID; source credentials remain transient and outside Git.

### Consequences

* Good, because the site can be deployed privately without publishing the source repository.
* Good, because catalog generation, search, rendering, and content trust remain deterministic client-side behavior.
* Bad, because production builds now depend on the Sites Vite plugin, Cloudflare Vite plugin, Wrangler, and their compatible Vite major version.
* Bad, because changing hosting providers requires replacing the build adapter and deployment metadata.

## Confirmation

`npm run build`, `npm audit`, `npm run test:integration:coverage`, and `npm run test:e2e` verify the hosting package, dependency state, static content boundary, and browser journeys. `tests/integration/build-artifacts.test.js` verifies the emitted Sites metadata and Worker entrypoint.

## More Information

* [ADR 0001: Use a static Vite and vanilla JavaScript client architecture](0001-use-static-vite-client-architecture.md)
* [Generated-data policy](../../README.md#generated-data)
