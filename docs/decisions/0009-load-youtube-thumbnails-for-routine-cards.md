---
status: accepted
date: 2026-08-22
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Load unmodified YouTube thumbnails for routine cards

## Context and Problem Statement

Routine cards are currently text-only, which makes the catalog difficult to scan and visually flat. Hui wants each card to use its source video's cover image, but the current Content Security Policy permits only same-origin and data images. The project must decide whether to expand the remote-image trust boundary, store third-party thumbnails locally, use unrelated imagery, or retain text-only cards.

## Considered Options

* Load the unmodified YouTube thumbnail from an exact allowlisted image origin
* Copy or cache YouTube thumbnails in the repository or production build
* Create independent routine artwork that is not the source video's cover
* Keep routine cards text-only

## Decision Outcome

Chosen option: "Load the unmodified YouTube thumbnail from an exact allowlisted image origin", because it gives each routine a source-specific visual without copying third-party artwork into the repository, adding a thumbnail field to the routine schema, or introducing a build-time API credential.

If accepted, the client will construct the thumbnail URL only from the schema-validated 11-character YouTube video ID. Routine data cannot provide an arbitrary image URL. The Content Security Policy will add only `https://i.ytimg.com` to `img-src`; no wildcard YouTube or third-party image origins are allowed.

Cards will display the thumbnail unmodified at its native aspect ratio, load it lazily, avoid sending a referrer, and retain the source video title as accessible image context. A failed or unavailable image falls back to the existing text card without hiding the routine. The site will not download, cache, commit, transform, or redistribute thumbnail files.

This decision changes presentation and the remote-image trust boundary only. `data/routines/` remains the public-content source of truth, publication still requires the existing deterministic gates, and a thumbnail never implies routine suitability or source approval.

### Consequences

* Good, because routine cards become easier to scan and visually connected to their attributed source.
* Good, because thumbnails remain current and unmodified without adding binary assets or thumbnail provenance fields to the repository.
* Good, because the URL allowlist remains derived from validated YouTube identities rather than untrusted catalog strings.
* Bad, because opening the catalog sends an image request to YouTube's CDN for visible cards, exposing ordinary request metadata such as the visitor's IP address and user agent to that third party.
* Bad, because deleted, restricted, changed, or temporarily unavailable thumbnails can leave a card without its visual cover.
* Bad, because the Content Security Policy becomes broader than the current same-origin image boundary.

## Confirmation

`tests/unit/catalog.test.js` will verify safe URL construction, card semantics, and text-only fallback behavior. `tests/e2e/bootstrap.spec.js` will verify the exact Content Security Policy, and `tests/e2e/search.spec.js` will verify responsive thumbnail rendering. Product Design QA will compare desktop and mobile cards against the approved visual direction.

## More Information

* [Catalog generation decision](0002-build-catalog-from-reviewed-json.md)
* [Source and embed security decision](0004-enforce-source-and-embed-security-boundaries.md)
* [YouTube thumbnail resources](https://developers.google.com/youtube/v3/docs/thumbnails)
* [YouTube developer-policy guidance](https://developers.google.com/youtube/terms/developer-policies-guide)
