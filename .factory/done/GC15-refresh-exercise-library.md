---
branch: factory/GC15-refresh-exercise-library
round: 1
---
# Refresh Exercise Library on demand

## factory · 2026-12-23 12:25

Hui approved adding **Refresh Exercise Library** to Android and asked to challenge the idea before coding. From the existing ⋮ menu, check the signed online exercise catalog now, even just after an automatic check. Keep automatic foreground checks and manual APK updates separate. No changes to content, website or release settings.

Counterexample: a check finds revision 1; a drawing changes under the same ID just afterwards. Another opening should wait, but one explicit tap should fetch and show revision 2 in place and offline, downloading only the changed image. A cached revision 1 reply must not be called an update or proof of global freshness. Report the actual revision on success. Distinguish busy, offline, failed, setup needed and unchanged results. No overlapping work, surprise initial bulk download, data clearing or change to saved workouts and drafts. Test the timing and failure cases before handoff.

## factory · plan · 2026-12-23 12:28

**Behaviour** — Use ⋮ → Refresh Exercise Library to check online even a minute after the previous check. Show progress with Cancel, changed versus unchanged and the revision received. Give an actionable response when busy, offline, cancelled, or unsuccessful. First-time bulk setup still requires a choice.

**Design** — Share the catalog worker, single-request guard, signed verification, incremental transfer, atomic activation and redraw. Only explicit refresh bypasses the deadline. Keep the existing automatic deadlines from completion: 24 hours on success including no change, 30 minutes on failure. Offline or busy does not write a deadline. Do not queue behind or cancel another transfer. Keep existing data and offers on failure.

**Scope and decisions** — Put this action in the existing menu, not a new permanent toolbar. Leave offline setup and APK checks distinct. No timer or background polling, content or distribution changes. A cached signed response cannot establish global freshness, so report what was received, not an unconditional “up to date”.

**Checking** — Test the same-ID replacement and new bytes after an offline reopen, no-change repeats, both completion boundaries, offline, failed transfer, overlap across instances and first setup. On a phone check menu, progress, cancellation, repeated taps, setup and the thumbnail and detail view without reopening; confirm workout and draft retention.

## factory · 2026-12-23 12:38

Built and pushed `a1582193d0dba080d2fe7caaac43b15020a16cc0` from `android/spike` at `80ea7bf`. The local Rattle On design exercise exposed the naive foreground hook: the simulated button made no second request, downloaded zero changed images and reopened revision 1. With the manual entry point, the same signed fixture and clock produced one additional request, one changed image and revision 2 offline. Repeating the check downloaded no more images. Tests use a controlled feed, clock and actual storage, not a live phone or formal worker verification.

`sh android/test/run.sh`, all 11 Android Vitest cases and `npm test && npm run build` passed (483 unit, 412 integration, one skipped). Compiled Android Java against the verified API 35 revision 2 platform with temporary drawable IDs. No full coverage gate, packaged APK, emulator, phone or visual check. No deployment, new dependency or tool installation.

Build cleanup verified: no running task processes or new shared temporary paths. Removed generated website and test outputs, private fixtures, temporary homes, SDK archive, compiler output and logs. Only ignored node_modules remains for retesting. Shared caches untouched.

## factory · review · 2026-12-23 12:57
head: a1582193d0dba080d2fe7caaac43b15020a16cc0
verdict: pass
notes:
- Reviewed `a158219` against `android/spike` at `80ea7bf`. One commit, merges cleanly, and changes no protected path. Explicit refresh bypasses only the deadline. It keeps the single-flight gate, signed verification, and opt-in first setup. A same-ID image change applies in place. The refresh path does not write workout or draft stores.
- `sh android/test/run.sh` passed, including the manual refresh cases. Android Vitest passed (11). `npm test && npm run build` passed (483 unit, 412 integration, 1 skipped). No lasting installs and no APK.
- Cleanup verified for both runs. The build worktree was clean aside from ignored node_modules. Review removed generated website output, catalog media, test results, and wrangler scratch, and kept ignored node_modules for retesting. The branch has no disposable files. No new shared temporary files.
- No phone or emulator check of the menu, progress, cancellation, or in-place thumbnail and detail. No upload, catalog publication, or APK.

## factory · 2026-12-23 13:06

Merged into `android/spike` at `6668d063efc15e82e495f56033876e087ddb6b45` with reviewed head `a1582193d0dba080d2fe7caaac43b15020a16cc0`. Verified the pushed merge. No tag, linked issue or PR to close; the item branch was retained.

The merged code passed `sh android/test/run.sh` including manual refresh, the Android Vitest suite (11), and `npm test && npm run build` (483 unit, 412 integration, one skipped). No phone or emulator check, APK release, catalog publication or deployment.
