---
status: accepted
date: 2026-08-21
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
partially-superseded-by: 0029-sync-private-workouts-with-google-and-firebase.md
---

# Enforce source, rendering, and embed security boundaries

## Context and Problem Statement

Ratified retrospectively. Routine records contain externally sourced text and YouTube identities that reach the public browser. Invalid identifiers, executable markup, unapproved sources, or arbitrary frame origins would create attribution and security failures.

## Considered Options

* Render source content and URLs without an application allowlist
* Disable embeds and provide unrestricted external links
* Validate source identity, render catalog strings as text, and allow only the exact YouTube embed origin

## Decision Outcome

Chosen option: "Validate source identity, render catalog strings as text, and allow only the exact YouTube embed origin", because it preserves useful source playback without granting routine data control over markup, scripts, or frame destinations.

The schema and validators accept canonical YouTube identities with validated 11-character video IDs. The UI constructs embed URLs from those IDs, uses text-safe DOM APIs, applies safe external-link relationships, and limits CSP frames to `https://www.youtube.com`. Unavailable or embedding-disabled sources use attribution and direct-link fallbacks.

### Consequences

* Good, because untrusted routine strings cannot create executable DOM or arbitrary embeds.
* Good, because source attribution and fallback behavior remain visible when playback is unavailable.
* Bad, because other video platforms require an explicit trust-boundary decision and implementation.
* Bad, because CSP or YouTube behavior changes may require coordinated validation and browser updates.

## Confirmation

`tests/e2e/bootstrap.spec.js` verifies CSP. `tests/e2e/detail.spec.js` verifies text-safe rendering, validated embeds, safe source links, and fallbacks. `tests/e2e/accessibility.spec.js` verifies the rendered states for serious and critical accessibility violations.

## More Information

* [YouTube and source boundary](../../plans/gym-coach-mvp-plan.md#4-youtube-and-source-boundary)
