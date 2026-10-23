# Version 2.0.0 release verification

TDD Guardian: PASS
Scope: Package the Hui-approved exercise-library upgrade as 2.0.0 and merge it into local main.
Evidence: 224 unit tests and 395 integration tests passed; production build passed; root application versions match 2.0.0 and dependency resolutions are unchanged.
Changes: Reviewed exercise-library feature files, version metadata, changelog, AGENTS.md versioning rule, current documentation, and retrospectively accepted ADR 0028.
Next: Public push/deployment requires Hui's separate confirmation under AGENTS.md.

## Release authority and scope

Hui approved the working card-selection version, named it 2.0.0, authorized merging the branch, and requested a permanent rule requiring a version number for every upgrade. That authorizes the local feature commit and merge. It does not authorize pushing main, which triggers the public Cloudflare Pages deployment.

The feature's source identity, separate editorial classifications, private browser storage, and selection/name/save interaction are recorded as Hui's retrospectively ratified decision in ADR 0028. The three older proposed decisions retain their statuses; accepted historical bodies are unchanged.

Version metadata was updated only in package.json and the lockfile's two root version fields. A normalized comparison confirmed every dependency resolution and other lockfile field is unchanged. CHANGELOG.md records 2.0.0, and AGENTS.md requires a new version before each upgrade merge with matching manifests and release notes. README now describes the approved behavior and matches the existing Node engine requirement.

## Verification

| Lane | Result | Tests | Duration |
|---|---|---|---|
| unit | PASS | 224 passed, 0 failed | 1.640 seconds |
| integration | PASS | 395 passed, 0 failed | 36.621 seconds |

The Guardian gate state was refreshed. Combined coverage is an approximate weighted summary: lines/statements 91.11%, functions 97.51%, branches 86.18%. All configured thresholds passed. Both enforcement switches remain false. Push/e2e lanes were not run because public shipping was not yet authorized.

The existing ADR inventory test was updated for the new accepted record and ISO date format. No new behavior tests were needed for the release metadata and rule text. The application behavior is the same version already verified in desktop and 390px Ego Browser QA; its evidence is in verification-20261023-card-selection.md.

The production build passed as gym-coach-routine-library@2.0.0. Published source records, media, routine schema, and dependency resolutions remain unchanged. Staging is restricted to the audited feature, tests, release files, and development evidence. The four pre-existing local main commits are retained.
