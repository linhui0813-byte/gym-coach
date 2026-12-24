# Stage both approved Back exercises in one catalog update

## factory · 2026-12-24 10:16

Catalog only — no APK. Hui asked to fix the publishing blocker for the already integrated GC16 and GC17. Generate one cumulative Android catalog from the pinned live revision 2, preserving all 98 exercises and the bilateral leg press correction. Add Hammer Strength Row and Scissor-Style Lat Pulldown exactly once, with both approved images and correct A–Z order. Reject partial, stale or conflicting input. Keep existing approvals, source verification, retained assets and signer checks intact. Prove the upgrade and failure cases with automated tests.

This is staging tooling, not a new drawing or a repeat Ship of GC16/GC17. Keep private inputs out of Git. No app changes, web changes, installation or publication during build or review. For the separate scheduled catalog pass only, recheck the two original approvals, device checks and live predecessor before publication. Never classify this as an APK change.
