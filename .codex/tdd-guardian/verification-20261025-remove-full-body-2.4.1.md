# Remove full-body superset source 2.4.1 verification

TDD Guardian: PASS
Scope: Remove Hui's named Full-Body Three-Block Superset Workout from the public catalog.

## Removal

Removed the published routine for YouTube source YNRqlqvQFv8, its seven exercise
classification mappings, its source registration, seven media approvals, and all
seven tracked demonstration PNGs. Rebuilt catalog: 11 routines and 76 exercises.
The real production build has no retired routine ID, video ID or image path.
Other routines, media, source approvals and classification mappings are unchanged.
All three application version fields are 2.4.1, with an unreleased changelog entry.
No application logic, dependency resolution or Firebase rule changed.

Existing personal workout snapshots remain intact. As specified by ADR 0028,
references to unavailable source exercises render as unavailable; this removal
performs no local or cloud workout migration and no account-data write.

The removal branch starts at production commit 59d6be68189cc402bc715107b40d7cdd826d4cec.
The original workspace received only the 15 audited changed/deleted paths after
byte comparisons against that base; concurrent Guardian plugin work is preserved.
Private recovery copies and the exact source/media scope are ignored under
private-inputs/content-removals/2.4.1-full-body/.

## Verification

The production artifact test first failed because the retired source remained in
the build, then passed after removal. Compact boolean assertions avoid dumping
binary artifact contents when reporting a failure; the initial verbose diagnostic
exhausted the runner before a usable red result and was corrected first.

Final commit gate at 2026-10-25T11:44:24.548Z: 355 unit, 397 integration and
36 Firebase tests passed (788 total). Commands: npm exec vitest -- run --coverage;
npm exec vitest -- run --config vitest.integration.config.mjs --coverage;
npm run test:firebase:coverage. Approximate weighted coverage: lines/statements
91.93%, functions 96.82%, branches 87.02%; all configured thresholds passed.
Both enforcement switches remain false; no bypass was used.
The push-only Playwright lane was not run because a production push is not yet
authorized. npm run content:validate passed for all 11 retained routines.

Ego Browser task 18 used one new isolated preview for this content-removal goal,
run e8e0052a-4ce8-4016-9493-33f150f34628, renderer files SHA-256
62735ca511181fd3e8c2af4f6c4723fce0f605afadb9da8c5374389540dbc52d.
Desktop library count, Chest filtering, absence in exercise search and video
catalog, and opening a retained routine passed. Catalog, library and detail
layouts had no horizontal overflow at desktop and exactly 390 CSS pixels.
Instrumented page, console and CSP errors were empty during the checked flows.
Normal Ego screenshots succeeded and were inspected at desktop and phone widths.
The first detail screenshot preceded image decode; final detail captures waited
for decode and paint and show the retained approved images correctly.
No screenshot fallback, production data mutation or user browser storage change
was used. Close the agent-owned QA space and preview server after verification.

## Release boundary

The branch is ready for review and deployment approval. No push or production
deployment is included. AGENTS.md requires Hui's approval after the commit and
before pushing main, because that push automatically publishes the website.

## Approved deployment and retained-asset recovery

Hui authorized deployment. Commit a6dc276 first deployed successfully and the live
catalog/UI correctly showed 11 routines and 76 exercises. Production verification
found six of the seven old image URLs still returned their original SHA-256 bytes
from Cloudflare cache; the new deployment's unique hostname returned HTML instead
of all seven images. No removed bytes exist in the new artifact.

Cloudflare documents retained assets and static redirects that take priority over
matching assets. The Pages project has no scoped edge-cache purge control in its
settings; build caching is disabled and is separate from edge caching. Added only
public/_redirects with the retired source's image-folder prefix targeting the
existing /#exercises view (302). This is a static deployment recovery within the
same approved 2.4.1 removal, with no new runtime/backend, account rule, public
content, or other route change.

The artifact test first failed for missing dist/client/_redirects, then passed
with the exact rule. Its retired-ID exclusion permits only that exact routing
line; content, catalog and actual media paths remain absent. A local static Pages
preview parsed one rule, returned 302 /#exercises for all seven old image URLs,
and served an unrelated approved image with matching bytes. The initial preview
using the Vite Worker development config failed to resolve a generated module;
an isolated static preview corrected the tooling environment without app changes.

Final recovery push gate at 2026-10-25T12:35:28.436Z: 355 unit, 397 integration,
36 Firebase and 15 Playwright tests passed (803 total). Approximate weighted
coverage: lines/statements 91.93%, functions 96.82%, branches 87.05%; all thresholds
passed, no bypass or skipped lane, both enforcement switches remain false.
Client JS/CSS and the reviewed catalog are unchanged by the redirect. Retain the
exact final deployment, normal old-URL redirects and artifact readback under the
ignored deployment evidence directory. The current deployment authorization
continues through this necessary recovery; no additional user checkpoint applies.

Sources: [Cloudflare serving and retention](https://developers.cloudflare.com/pages/configuration/serving-pages/)
and [static redirect precedence](https://developers.cloudflare.com/pages/configuration/redirects/).
