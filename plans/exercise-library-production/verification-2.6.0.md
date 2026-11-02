# Production integration verification — 2.6.0

Status: APPROVED AND PROMOTED LOCALLY. Hui approved the design and exact
preview on 2026-11-02 and instructed cto to commit, push and merge. ADR 0032
is accepted. All eleven images are promoted and the normal client build
matched the approved preview byte for byte. Git shipping checks passed;
public deployment retains its separate post-commit approval checkpoint.

Branch: `feat/exercise-library-production`, based on verified remote main
`bec9579b2df926561a925c3c829b9061068c5f33` (2.5.1).

## Delivered candidate

* A normal Exercises library route with the accepted eleven-image interface,
  primary/child filters, card selection, enlargement and shared Preview/Save.
* The existing eleven IDs and workout version/storage/cloud envelope, with no
  new backend, runtime AI, dependencies, model calls or Firestore rule changes.
* Source metadata retained under the original three IDs; source controls,
  labels and scores omitted from the illustration flow. The original Exercises
  page retains its source images and controls.
* Draft references survive a missing illustration manifest; same-account sync
  refreshes the library selection. Canceled/failed saves retain selections.
* Approval-bound registry and image projection, current completed content-review
  proof verification, reproducible private preview and promotion with rollback.
* Project-local duplicate/reference/classification/review rules and workflow
  documentation. Version fields are synchronized at 2.6.0, marked unreleased.

## Deterministic checks

The configured TDD Guardian push lanes passed and recorded fresh results in
the ignored worktree-local state. Enforcement switches stayed off.

| Lane | Result | Tests | Duration |
|---|---|---:|---:|
| Unit | PASS | 459 | 4.6 seconds |
| Integration | PASS | 408 | 44.6 seconds |
| Firebase Auth/Firestore emulators | PASS | 37 | 10.1 seconds |
| Playwright / Google Chrome | PASS | 15 | 10.0 seconds |

The configured combined coverage gate passed: lines 92.36%, functions 97.22%,
branches 87.33%, statements 92.37%. This is an **approximate weighted merge**
of three Istanbul summaries, not an exact union of covered lines.

The real Firebase SDK/emulators verified mixed source/standalone IDs between
independent same-user clients and isolation from another identity. Existing
import, ordering, deletion and immutable-snapshot checks remain green. An
isolated Java 21 runtime was used; no global Java installation was made.

`npm run content:validate` passed: 12 routines. `git diff --check` passed.
Build/artifact checks passed. After Hui authorized Git shipping, the push-only Playwright lane ran and
passed all 15 tests. Together the four lanes passed 919 tests.

At the initial checkpoint the candidate contained 11 registered PNGs and a
normal unapproved build contained 0. After Hui approved, the normal registry
and content assets contain the same eleven exact PNGs. Normal and approved
preview client files match, including the unchanged routine catalog. Client
files contain no private-input, draft or review files.

Two independent actual-candidate builds were byte-identical. Integration tests
also proved that an archived assembly works without the original spike, local
promotion reproduces the normal client build, changed evidence/renderer/assets
are rejected, and a differing final build restores the original content.

## Browser evidence

Ego Browser task space 18 was used for this goal. Desktop and 390 CSS-pixel
checks covered library filters/counts/empty states, child reset, selection across
filters and routes, corrected push-up highlights, enlargement, Preview ordering,
source-free display, canceled naming, simulated storage failure and successful
retry, saved workout reload, and the existing catalog/detail/source pages.
No horizontal overflow was observed. All eleven illustrations decoded.
The QA-created browser workout and selections were removed afterward.

The original catalog remained at 12 routines and the original Exercises page
at 82 source exercises, with no standalone `spike-` cards added there. Original
source media and routine/catalog/classification source files are unchanged.

Recorded console limitation: the unchanged Video notes thumbnail code requested
`https://i.ytimg.com/vi/LbZ54158uSI/maxresdefault.jpg`, observed two 404 messages,
and received a 120-by-90 YouTube placeholder. Its existing `mqdefault` error
fallback did not replace that decoded placeholder. This is an existing external
thumbnail issue, outside this integration. No application exception or failed
local illustration asset was observed. It is not reported as a clean console.

The installed Ego 2.2.0 guide reported the older `completeTaskSpace` helper as
unknown. The documented `task.finish({keep: []})` completed in a dedicated final
operation and returned `closedSpace: true`, with the one managed page closed
and no unmanaged pages. The QA preview server was stopped. A separate immutable
server of the same verified bytes was handed to Hui and approved.

Screenshots, sanitized QA records, gate output and preservation receipts are
retained in the private verification bundle; they are excluded from production.

## Exact review target

Manifest: `private-inputs/illustration-integration/preview-sR7suQ/manifest.json`.
Composite SHA-256:

```text
5ffc9b0f1d76f69c6b2a3a159c4c64801825439925535abbffbf38bb1f9e97ef
```

Client file-list SHA-256:

```text
29919d56af80de888a708ab4ce7fc97abf66c07a8b1f145bd18f96fb51565f74
```

Hui accepted [ADR 0032](../../docs/decisions/0032-add-approved-exercise-illustrations.md)
and this exact preview on 2026-11-02. The three earlier pending ADR proposals
remain unchanged. Local promotion completed through the prepared guard and
normal-build equivalence check. Git shipping is authorized; the post-commit
public-deployment decision is still required before a main-branch update.

## Preservation and release limits

The original main checkout's HEAD, porcelain status and all 121 recorded
modified/untracked/deleted file identities match the pre-integration receipt.
No unrelated main-checkout edits were changed or moved. The existing experiment
and its original content/review files were left intact.

Live Google OAuth and an independent physical phone's production readback were
not performed; they remain release checks. Emulator success is separate from
those checks. No claim of deployed or merged state is made before the separate
shipping/deployment gates complete.
