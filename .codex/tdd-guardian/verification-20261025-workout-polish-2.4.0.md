# Workout polish 2.4.0 release verification

Scope: Image enlargement and selection controls, smooth exercise and whole-workout
ordering, preserved scroll position, and newest-first insertion. Hui reviewed the
same-origin demo and explicitly authorized deployment on 2026-10-25.

## Release isolation

The release is prepared in an isolated worktree based on production commit
`8b8034ef717592fdef2f9433e457de572079a99f`. Only the audited application, rules,
version, documentation and test paths are included. Concurrent local Guardian
plugin edits are preserved in the original workspace and excluded from release.
All three application version fields are 2.4.0; dependency resolutions, public
content, media, Firebase configuration, database region and billing are unchanged.

## Review and build basis

The final production JavaScript and CSS bytes match the user-reviewed immutable
demo (`17c8d560-099c-48c5-878d-aa7fcff419f9`). Production configuration points to
`hui-gym-coach-sync`, without emulator settings. `npm ci --prefer-offline
--no-audit --fund=false`, `npm run build`, and `npm run content:validate` passed;
the catalog contains 12 valid published routines.

Earlier red/green and native interaction evidence is recorded in the image and
ordering delivery plans. Ego task 17 checked desktop and 390px selection,
naming, newest-first local saving, persisted order, native mouse/touch and
keyboard ordering, cancellation, image dialogs, account boundaries, independent
emulator clients, and accessibility. Temporary local fixtures were removed and
original demo data restored.

Screenshot visual verification remains blocked by the recorded capture failures.
Automatic approval review rejected an additional screenshot attempt before
execution because this task space exhausted its capture retry budget. No capture
fallback was used and screenshot QA is not claimed as passed. Release relies on
Hui's manual demo approval, the native interaction evidence and automated checks.

## Rule activation and deployment

Accepted ADR 0031 records the demonstrated owner-only ordering exception and
private revisioned list preference. Existing snapshot contents remain immutable;
other-account access and all unrelated paths remain denied. Publish the exact
tested rules first, verify the complete reloaded editor model, then push the
matching frontend. The verified previous production rule file is retained under
ignored deployment-audits as a rollback copy. Record final gate results and rule
readback before committing, then retain exact Cloudflare commit and public asset
verification in ignored deployment evidence.

## Final push gate and activated rules

TDD Guardian: PASS at 2026-10-25T05:03:32.319Z. Unit: 355 passed; integration:
397 passed; Firebase: 36 passed; Playwright E2E: 15 passed (803 total). The Guardian
count parser returned null for the green E2E lane; its runner output explicitly
reports 15 passed. No lane was skipped. Approximate weighted coverage:
lines/statements 91.93%, functions 96.82%, branches 87.05%, above the configured
90/90/90/85 thresholds. Both enforcement switches stayed false; no bypass was used.

Release validation caught the new ADR missing from the inventory assertion and a
global no-image assertion counting the legitimate hidden zoom placeholder. The
expected inventory now includes ADR 0031. The security test still requires literal
title text, no images inside the routine detail, and no injected source or onerror
attributes anywhere. Both targeted runs passed before the final full push gate.
No application implementation changed during release preparation.

The tested Firebase rules were published and reloaded at 2026-10-25T05:04:01.438Z. The
complete editor document matches release firestore.rules, SHA-256
`5035abb7d9c7c38c676ae222f59f461fc1ddddd82d53256eb99b023b2deee397`, with no unpublished changes.
Previous rules matched production commit 8b8034e and remain available for rollback.
The matching frontend main push is explicitly authorized by Hui's Deploy message.
