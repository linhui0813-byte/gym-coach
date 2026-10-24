---
status: accepted
date: 2026-08-30
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
partially-superseded-by: 0029-sync-private-workouts-with-google-and-firebase.md
supersedes: 0015-publish-static-app-publicly-with-sites.md
---

# Publish the static app with Cloudflare Pages Git integration

## Context and Problem Statement

The owner-only Sites deployment described by ADR 0015 has not provided stable unauthenticated access: requests are rejected by Cloudflare before the application loads. Hui has asked to use the documented Cloudflare Pages fallback while keeping the GitHub repository private and preserving the accepted static architecture, reviewed-content boundary, and browser security controls. The decision is whether to connect the private repository directly to Cloudflare Pages, use a manual upload path, or continue with the current Sites deployment.

If accepted, this decision supersedes ADR 0015 for the production hosting provider and release procedure. It does not change the application runtime or content publication model.

## Considered Options

* Connect the private GitHub repository to Cloudflare Pages and deploy the production branch automatically
* Upload each static build to Cloudflare Pages manually
* Continue troubleshooting the existing Sites deployment
* Deploy the static assets through a custom Cloudflare Worker

## Decision Outcome

Chosen option: "Connect the private GitHub repository to Cloudflare Pages and deploy the production branch automatically", because the application already produces a compatible static artifact, Pages supports private GitHub repositories, and the Git-linked workflow provides commit-bound production deployments without adding an application backend.

The Pages project uses `main` as its production branch, `npm run build` as its build command, the repository root as its root directory, and `dist/client` as its build output directory. The GitHub App is limited to the `gym-coach` repository. The first launch uses the generated `pages.dev` address; a custom domain is considered only after that address passes an unauthenticated production check.

The deployment must remain static. It must not add Pages Functions, application APIs, persistence, accounts, runtime AI, or a second content source of truth. `data/routines/` remains the reviewed public-content source of truth, and deployment must continue to exclude `private-inputs/`, `data/drafts/`, and `data/reviews/`.

### Consequences

* Good, because the private repository and accepted static-content boundaries remain unchanged.
* Good, because each production deployment is associated with a pushed `main` commit and pull requests can receive isolated preview deployments.
* Good, because Cloudflare serves the generated static assets and single-page application fallback without an application server.
* Bad, because a GitHub App must be authorized to read the selected private repository.
* Bad, because pushes to `main` automatically trigger production deployments, replacing ADR 0015's manual version-deployment workflow.
* Bad, because build and availability checks depend on an external provider that local tests cannot prove.

## Confirmation

`CF_PAGES=1 CI=true npm run build` confirms that the repository builds under the Pages continuous-integration environment and produces `dist/client`. `npm run content:validate` and `tests/integration/build-artifacts.test.js` confirm that the public artifact contains the generated catalog and approved media while excluding private evidence and local state.

Cloudflare's deployment details must show the exact pushed `main` commit and a successful production deployment. An unauthenticated desktop and mobile browser check must confirm that the generated `pages.dev` address loads, catalog and detail interactions work, source links remain correct, the responsive layout is usable, and the browser console contains no application errors.

## More Information

* [ADR 0015: Publish the static app publicly with Sites and a custom domain](0015-publish-static-app-publicly-with-sites.md)
* [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/)
* [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/)
* [Cloudflare Pages serving behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/)
