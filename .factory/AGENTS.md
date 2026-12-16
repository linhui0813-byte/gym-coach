# Gym Coach Factory: cleanup before Ready

Apply this check to every move from `review/` to `ready/`, including re-reviews.

1. **Build or fix:** After the last checks, the build manager stops any remaining
   task processes and removes unneeded temporary files, logs, build intermediates
   and caches created by this run. Record what was removed in the build report,
   or state that nothing needed removal.
2. **Review:** After testing, the review manager does the same for the review
   run. Check the build report, the proposed changes and the review workspace,
   including ignored and untracked output. If the branch contains disposable
   files, flag them for a fix and review the corrected commit. Never edit the
   reviewed code during cleanup.
3. **Before Ready:** Record the cleanup result for both runs in the review
   notes. If cleanup is incomplete or cannot be verified, keep the item in
   `review/` and report the blocker instead of recording a pass.

Only remove confirmed task-owned waste in the run’s isolated worktree and
private temporary directory. Keep deliverables (especially the APK for device
checks) and required evidence outside disposable folders. Preserve existing
files, user data, signing keys, shared caches and other tasks’ work. Never
clear a whole build or cache directory just because Git ignores it.
