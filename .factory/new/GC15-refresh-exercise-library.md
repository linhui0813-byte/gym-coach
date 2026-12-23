# Refresh Exercise Library on demand

## factory · 2026-12-23 12:25

Hui approved adding **Refresh Exercise Library** to Android and asked to challenge the idea before coding. From the existing ⋮ menu, check the signed online exercise catalog now, even just after an automatic check. Keep automatic foreground checks and manual APK updates separate. No changes to content, website or release settings.

Counterexample: a check finds revision 1; a drawing changes under the same ID just afterwards. Another opening should wait, but one explicit tap should fetch and show revision 2 in place and offline, downloading only the changed image. A cached revision 1 reply must not be called an update or proof of global freshness. Report the actual revision on success. Distinguish busy, offline, failed, setup needed and unchanged results. No overlapping work, surprise initial bulk download, data clearing or change to saved workouts and drafts. Test the timing and failure cases before handoff.
