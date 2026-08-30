---
status: superseded
date: 2026-08-27
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
superseded-by: 0017-publish-static-app-with-cloudflare-pages.md
---

# Publish the static app publicly with Sites and a custom domain

## Context and Problem Statement

Gym Coach already has an active owner-only Sites deployment, while its GitHub repository remains private and GitHub Pages is not enabled. Hui wants the current reviewed static catalog to become publicly accessible through a custom domain without adding a backend, database, account system, runtime AI service, or automatic deployment. The decision is whether to extend the existing Sites deployment, migrate to another static host, or keep the site private.

## Considered Options

* Publish the existing Sites project publicly, then attach a custom domain
* Migrate the static build to Cloudflare Pages
* Enable GitHub Pages by changing the GitHub plan or repository visibility
* Keep the existing owner-only deployment

## Decision Outcome

Chosen option: "Publish the existing Sites project publicly, then attach a custom domain", because it preserves repository privacy and the accepted static architecture while reusing a verified deployment path with the smallest operational change.

The deployment source must be an exact pushed commit that has passed the deterministic content, build, coverage, and browser gates. A new version is first deployed and verified while the Site remains owner-only. Public access is enabled only after that private verification, and the custom domain is announced only after its DNS and HTTPS status are active and an unauthenticated production check passes.

The Sites adapter may add hosting metadata, a Cloudflare Workers-compatible static-asset entrypoint, and build-only dependencies. It must not add catalog logic, an application API, persistence, accounts, runtime AI, or deployment-on-push behavior. `.openai/hosting.json` stores only the opaque Sites project ID, source credentials remain transient, and `data/routines/` remains the reviewed public-content source of truth.

Cloudflare Pages remains the documented fallback if Sites cannot provide stable unauthenticated access, reliable custom-domain HTTPS, reproducible version deployment, or acceptable operating terms. Moving to that fallback requires a new decision rather than an automatic deployment substitution.

### Consequences

* Good, because the private GitHub repository and deterministic static-content boundary remain unchanged.
* Good, because the existing Sites project, access controls, version history, and static deployment path are reused.
* Good, because public access and the custom domain can be rolled back independently without rewriting the application.
* Bad, because production builds depend on the compatible Sites, Cloudflare Vite, Wrangler, and Vite versions.
* Bad, because public access, DNS validation, and certificate provisioning add external state that local tests cannot prove.
* Bad, because a future hosting-provider change requires replacing the adapter, metadata, and release procedure.

## Confirmation

`npm run content:validate`, two byte-identical `npm run catalog:build` runs, `npm run build`, `npm run test:unit:coverage`, `npm run test:integration:coverage`, and `npm run test:e2e` confirm the local release candidate. `tests/integration/build-artifacts.test.js` confirms the Sites package contains the public catalog and approved media while excluding private inputs, drafts, reviews, secrets, and local state. `tests/integration/decision-records.test.js` confirms this decision remains represented in the architecture index.

Sites readback must confirm that the deployed version is bound to the exact pushed commit, the production deployment succeeded, access is public, and the custom domain and SSL status are active. An unauthenticated desktop and mobile browser check must confirm the four-routine catalog, detail journeys, source links, responsive layout, and an empty error console before launch is complete.

## More Information

* [ADR 0001: Use a static Vite and vanilla JavaScript client architecture](0001-use-static-vite-client-architecture.md)
* [ADR 0002: Build the public catalog deterministically from reviewed JSON](0002-build-catalog-from-reviewed-json.md)
* [ADR 0004: Enforce source, rendering, and embed security boundaries](0004-enforce-source-and-embed-security-boundaries.md)
* [Public Sites launch plan](../../.codex/tdd-guardian/plan-20260827-224152.md)
