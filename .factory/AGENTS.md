# Gym Coach Factory: task cleanup

## Android integration

Build item branches from `origin/main`. Review independently against that
base. Only an authorized Ship may merge reviewed items into `main`; this does
not authorize an APK release or catalog publication. While the retired hosting
hook exists, use `[CF-Pages-Skip] Merge <ID>: <title>` for each Ship merge and
check the prefix on the actual tip before every push to `main`, including
retries. If missing, stop. Keep the board and catalog branches independent.

## Before Ready

Apply this check to every move from `review/` to `ready/`, including re-reviews.

1. **Build or fix:** After the last checks, the build manager stops any remaining
   task processes and removes disposable temporary files, logs and outputs.
   Keep worktree dependencies and caches useful for retesting or fixes.
   Record what was removed and retained, even if nothing needed removal.
2. **Review:** After testing, the review manager does the same for the review
   run. Check the build report, the proposed changes and the review workspace,
   including ignored and untracked output. If the branch contains disposable
   files, flag them for a fix and review the corrected commit. Never edit the
   reviewed code during cleanup.
3. **Before Ready:** Record the cleanup result for both runs in the review
   notes. If cleanup is incomplete or cannot be verified, keep the item in
   `review/` and report the blocker instead of recording a pass.

## After a successful Ship

1. **Verify each item separately.** The ship manager checks that the tested
   merge is in `origin/main` and the item is in `done/` on the
   refreshed `origin/factory_board`. Skip final cleanup for dry runs, failed
   or unconfirmed pushes, and items that did not ship. Save diagnostics
   needed for a retry before normal end-of-run temporary files are removed.
2. **Clean locally.** Check that the worktrees are idle, their commits are
   merged and there is no unsaved work, including ignored or untracked files
   of uncertain origin. Verify that APKs and required evidence are safe
   outside the worktrees. Remove the shipped
   item's remaining local dependencies, private caches, build intermediates
   and temporary files. Retire its idle build and review worktrees with Git.
   Remove the ship worktree only after the whole batch is finished and any
   needed diagnostics are safe. Do not delete branches or run a general clean.
3. **Verify and report.** Check that deliverables are intact. Record what was
   removed or skipped in the ship summary. Leave busy worktrees, uncommitted
   work and anything of uncertain ownership untouched. Report incomplete
   cleanup separately; do not undo or repeat a successful ship.

## Safeguards for both stages

Only remove confirmed task-owned waste in the run’s isolated worktree and
private temporary directory. Keep deliverables (especially the APK for device
checks) and required evidence outside disposable folders. Preserve existing
files, user data, signing keys, shared caches and other tasks’ work. Never
clear a whole build or cache directory just because Git ignores it.

## Android verification scope

Gym Coach Factory targets the native Android app. The repository’s Ego Browser,
desktop and 390 CSS-pixel website checks apply to web work only. Do not run
or require them for Android work, including exercise drawings. Keep the
configured repository checks and relevant Android tests. This does not change
website rules, reference research, independent review or release permissions.

## Exercise drawing only — Gym Coach

This exception covers only creating, replacing or correcting an exercise
illustration. At intake the manager marks that request with the standalone
line `workflow: exercise-drawing` in a factory report, after confirming the
owner's scope. Use one card per drawing; split unrelated work out. An existing
image, UI, layout, filter, catalog plumbing or code task is NOT a drawing.
Do not infer this from keywords. If unmarked work would create or replace art,
hold that part for classification rather than bypassing review. Otherwise use
ordinary Factory unchanged. A marker is not authorization.

For marked work, the following is a private phase BEFORE the normal code
branch. The manager records only the current `drawing-state:` and a short
non-sensitive update in an appended factory report. No dummy branch, code commit,
code verdict or build round. The usual queue order, locks, proxy, reporting,
privacy and cleanup rules still apply. Skip waiting, blocked and in-flight
art when selecting work; never stall unrelated items. No processing backlog.

1. **Build — Harry.** Check exclusions and reserve the permanent ID against
   published, pending and reserved equivalents before research. Use Mac mini
   Chrome to find and verify the exact movement, creator reach, at least 1,000
   likes, date and timestamps. Keep the existing evidence, style, taxonomy,
   preview and safety checks. For Android, privately verify the full library
   and the drawing alone: the intended entry, ID, name, classification and
   exact PNG must match, with other entries preserved. No browser or website
   screenshots are required. Draw just this request. Harry keeps the PNG,
   references, prompts, scores, review and decisions in private manager storage
   outside Git, never in coder worktrees or public logs. Record attempt, ID,
   input, PNG, display and preview hashes privately. Follow Harry's local
   `gym-coach-drawings/README.md` and read-only gate. Never relax `never`.
   Move `new/` → `review/` with `drawing-state: needs-visual-review`.
2. **Review — Ron.** For a selected private drawing, no branch checkout:
   Harry sends the actual verified PNG to Ron via Agent Link with the target
   movement, equipment, muscles and current identifiers. If selected by Ron
   on a text handoff, return the selected ID to Harry for that attachment;
   do not start another selection. Ron inspects the image independently,
   including anatomy, equipment, overall movement and highlights. No file-note
   review, substitute reviewer or auto-pass. Harry records the matching reply
   and routes only that card. Missing visibility, transport or identity errors
   are `blocked`, not rejections. Pending means wait for the same reply, not
   another send. Recheck current state under lock before applying it.
3. **Fix or approve.** Only a score **above 80** with correct movement and
   highlights and no unresolved defects passes. Incorrect highlights score
   below 78. A failed drawing with specific advice returns to Harry in `new/`
   (`redraw`); Ron checks the replacement. Allow one redraw, then hold in
   `review/` for Hui. Technical failures consume no redraw. On pass keep the
   card in `review/` with `drawing-state: Awaiting Hui Approval`. Show Hui only
   that exact drawing privately. No Ready, no `verdict: pass`, no repeated
   reviews while waiting. A change request follows the same redraw limit.
4. **Hui's decision.** Verify authenticated acceptance of that exact exercise,
   PNG, display entry and preview against Ron's review. Any change invalidates
   the old acceptance; recheck changed art with Ron and Hui. Reuse matching
   verified evidence, never create a substitute approval. Harry checks the
   private gate before integration, Ready and Ship. If evidence is unavailable,
   stale, withdrawn or does not match the deliverable, hold that drawing only.
   Ron must obtain Harry's current confirmation for the exact deliverable if
   he cannot verify the private binding. Do not send private records.
5. **Integration.** After acceptance, return to `new/` as `artwork-accepted`
   for the normal integration build, not a fix or another drawing. Use normal
   branch, tests, rounds, Ron's independent head review and both cleanup checks
   on `main` only. Never treat a visual assessment as code review.
   Artwork acceptance does not authorize public upload, catalog publication,
   APK release or deployment. Hold before any unauthorized disclosure. Only
   an accepted, verified integration with the required permissions may enter
   `ready/`. Ship rechecks all gates and the reviewed head. A catalog-only
   drawing never triggers an APK: use the independent catalog procedure only
   with separate publication authority. Leave catalog-only drawings out of
   scheduled APK batches; use a separate authorized Ship for those cards.
   Ordinary items still ship as usual even in a mixed queue.
