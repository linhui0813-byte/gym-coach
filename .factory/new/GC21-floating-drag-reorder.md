---
branch: factory/GC21-floating-drag-reorder
round: 1
---
# Floating cards with live reordering in Preview and My Workouts

## factory · 2026-12-27 23:50

Hui wants to pick up the whole card rather than aim at a blue insertion line. Apply this to Preview workout exercises and both existing My Workouts Edit actions: moving a workout and reordering exercises within it. Keep the Classic look.

- Grab the six-dot handle: the full card lifts slightly with a subtle shadow and follows the finger smoothly from the grab point. No blue insertion line or duplicate card. Neighbors slide aside as the card passes them, leaving a visible space at its prospective position. On release it settles gently into place and loses the shadow. No jumps or flicker when reversing direction or scrolling.
- Show the proposed order live, but commit only once on a valid, changed drop. Cancel, interruption or returning to the start restores the original order without saving or creating an Undo. Keep workouts and their exercises together; never move an exercise into another workout. Preserve normal scrolling, edge auto-scroll, accessible Move up/down, Preview Undo and explicit Save, and My Workouts autosave, Undo and Retry.

Test first: drag B past C and D in A/B/C/D, reverse above D, then drop: A/C/B/D with one Undo restoring A/B/C/D. Repeat and cancel: no change. Check first/last positions, dragging beyond the visible rows, and expanded workout boundaries. Verify the full-card lift, glide and settle visually where possible; identify any untested gestures separately.

## factory · plan · 2026-12-27 23:56

**Behaviour.** Drag from the six-dot grip in Preview or Edit. Lift the whole row with a soft shadow, track the finger at its original offset, and slide neighbors to reveal a single destination gap. Settle into it on drop. Tap for accessible moves; scroll elsewhere as before. Empty lists and singletons need no drag. Cancel, leave the list, release on an invalid target, return to the source or interrupt the gesture without changing data. A failed save keeps the original order and Retry.

**Design.** One list-owned gesture with a stable snapshot and tentative position, not model edits. Keep a single floating representation and bind or reset recycled rows during edge scrolling. Compute positions independently of the moving pixels; account for unequal heights and reversals. Keep an expanded workout together and constrain its exercises to sibling slots. End scroll and animation work, clear temporary views and release any deferred catalog refresh on finish. Only a current changed drop may call the existing move path once.

**Scope.** Native Android drag feedback and placement in all three reorder paths, regression tests and change notes. No new dependencies, storage changes, artwork, APK or publication.

**Decisions.** Keep grip tap and drag slop, accessible Move up/down, and Classic styling. Respect disabled animations. Keep Preview Save explicit; preserve existing Undo, automatic save and retry behavior without creating extra actions or jumping to the top.

**Checking.** Test B past C/D and back above D, one commit and Undo, cancel and return, repeated drop, first/last and offscreen positions, unequal rows, expansion boundaries and stale state. Run repository, coverage and Android checks; distinguish automated results from any untested visual, touch and accessibility cases.

## factory · 2026-12-28 00:24

Built `b37e00b529df7ebd1cf8473f48cdfdbc2e0ff309` on `origin/main` at `f3b39df1b031d661f7934742b745030307daee22`.

Replaced the blue insertion markers with a full floating card in Preview and both Edit lists. The list owns the gesture and animation through view recycling, uses one temporary gap and keeps an expanded workout with its movements. Only a changed, valid drop uses the existing edit path. No storage or dependency changes.

Preview and saved regression tests failed first on the original-slot behavior, then passed. The sandbox could not store a Guardian red receipt or open a loopback server. The clean Factory rerun on this head passed `npm test && npm run build`, both coverage commands and all three Guardian lanes (56 unit, 15 integration, 38 catalog, JVM including 24 Coach cases, live drops and 612 updater checks). Weighted coverage is approximate: 98.81% lines and 91.82% branches. All Android sources compiled with SDK 35 revision 2 and the 35.0.0 lambda stubs. Tests include reversals, cancellations, stale drops, one Undo, expansion boundaries and offscreen destinations. No installs beyond pinned dependencies. No APK or release. UI not viewed: actual touch, lift, shadow, glide, settle, edge scrolling, rotation and TalkBack remain unchecked on Android.

Build cleanup verified: coder finished, no open files in the worktree or task scratch, no new top-level temporary paths. Removed test homes, logs, SDK scratch, compiled classes and coverage reports. Retained only the locked dependencies and ignored Guardian state for retesting alongside the clean tracked worktree. No review or Ship performed.

## factory · review · 2026-12-28 09:19
head: b37e00b529df7ebd1cf8473f48cdfdbc2e0ff309
verdict: pass
notes:
- No P0 or P1. One commit on `origin/main` at `f3b39df`; a textual merge is clean. The list owns the gesture, projects one gap, keeps an expanded workout with its exercises, and applies one changed valid drop. Cancel, return, the Preview footer, a mixed-level release, a stale edit and a failed save do not create an edit.
- Checks passed: `npm test` (56 unit, 15 integration, JVM drag cases, 38 Android catalog) and `npm run build`. Coverage: unit 100% lines and 95.56% branches; integration 97.61% lines and 86.48% branches. Android sources compiled with platform 35 revision 2 and Build Tools 35.0.0. No APK was built or installed.
- Not viewed on a device: touch, lift, shadow, glide, settle, edge-scroll smoothness, rotation, TalkBack and disabled animations. During a saved-exercise drag the printed number stays on the original index until the drop; Preview numbers follow the live slot.
- Build cleanup verified from the build report and the clean branch: no disposable tracked files. Ignored build dependencies and Guardian state remain for retesting. Review cleanup removed generated coverage, compiled classes and the review-scoped SDK download. Review dependencies and the shared npm cache remain. No new top-level temporary paths.

## Hui · 2027-01-02 17:09

Yes, since GC21 is a pre-version, we made CI/CD, so it is really old.What about sending it back to build? Let it rebuild again Use our latest workflow.
