# Gym Coach — Android contributors

Use plain English. This tree is for the native Java app, its signed exercise
catalog and the tools to test and release them. Keep Library and My Workouts as
the only tabs. Preview is a draft; saving a workout is explicit. Preserve IDs,
saved order, names, drafts, offline use and the in-place update path.

## Working agreements

- `main` is the only Android integration branch. Build on item branches and
  review against `origin/main`. Only an authorized Ship may merge reviewed
  items into `main`. While the retired hosting hook exists, prefix the head
  commit of every push to `main` with `[CF-Pages-Skip]`.
  Do not modify the board, feed or asset branches as a side effect of building.
  Follow the Factory rules on `factory_board` for managed tasks. Use the
  configured proxy on the maintainer host from the first GitHub request;
  no direct fallback.
- Use the project-local TDD Guardian for behavior changes. Write a failing
  regression test first. Keep its enforcement switches unchanged. Run
  `npm test && npm run build`, `npm run test:unit:coverage` and
  `npm run test:integration:coverage`. For packaging changes also verify the
  [offline rebuild](android/README.md) with disposable keys in a clean checkout.
- Keep package and lockfile tooling versions synchronized. Record changes in
  `CHANGELOG.md`. APK build codes and catalog revisions are independent of npm.
- Published `data/routines/` records, `content/sources.json`, vocabularies and
  schema provide reviewed source IDs and aliases. Preserve them and their
  approval bindings. No extraction, publication of source routines, or changes
  to the reviewed source contract are authorized by an Android task.
- Follow [artwork approval](docs/exercise-illustrations.md) and the
  [signed batch procedure](android/catalog-batches.md). Never replace the
  live catalog with the APK seed, drop exclusions or rewrite pinned Git history.
- Never commit private inputs, drafts, reviews, generated feeds, signing keys,
  passwords, local state or build outputs. Development, independent review,
  merge and distribution are separate. Do not sign production files, publish
  content, install, deploy, change visibility or release an APK without authority.

## Architecture decision records

* Read `docs/decisions/README.md` before architecture work. Read every accepted ADR affected by the proposed change before planning or editing architecture, content trust, public data contracts, cross-component interfaces, dependencies with architectural impact, or hosting.
* Create a proposed ADR when a decision changes one of those boundaries, is costly to reverse, or has alternatives likely to be reconsidered. Use `docs/decisions/adr-template.md` and the next four-digit number.
* Plans define what and when, operational documentation explains how, and ADRs explain why. Keep rationale in one place and link to it elsewhere.
* AI may draft a proposed ADR. Hui is the only person who may accept or reject an ADR.
* Treat accepted ADR bodies as immutable history. Create a new ADR that supersedes the old record; update only lifecycle metadata and supersession links on the old record.
* Use confirmation only for machine-checkable invariants. Link to stable commands or test names instead of line numbers.
* Keep routine implementation choices, styling changes, ordinary bug fixes, and minor schema-field edits in code, tests, commits, or operational documentation unless they cross an ADR trigger above.
