# Gym Coach Factory: task cleanup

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
   merge is in `origin/android/spike` and the item is in `done/` on the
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
