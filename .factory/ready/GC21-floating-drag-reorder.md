---
branch: factory/GC21-floating-drag-reorder
round: 3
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

## factory · 2027-01-02 17:20

Round 2, rebuilt at `3241bb2bd6efc61ed08c02161a5a8ccaada9debf` against `origin/main` `880e971e833838970051dd3aee4fcaec4c4ff24c`. Merged the current base into the existing feature branch, retaining `b37e00b529df7ebd1cf8473f48cdfdbc2e0ff309` and the original plan. No conflict or behavior change. The nine-file diff against the new base is still GC21 only: five Java sources, two test files and two documents. The application classifier accepts the diff. No edits to CI or delivery tooling relative to the base.

The sandbox could not verify proxy settings or bind a loopback socket. The Factory manager verified the merge parents and reran the full checks outside that sandbox. The first integration run failed with `unprotected journal` because the temporary directory used a macOS path alias. With a physical task-scoped temporary directory, `npm test` and `npm run build` passed on this unchanged commit (68 unit, 132 integration, 38 Android catalog tests, JVM including 24 Coach cases, live workout and exercise drops, 612 updater checks). Both coverage commands passed, as did 35 tool tests. The coder also passed eight disposable workout/exercise reorder checks for reversal, drop, cancel, return, invalid targets and Undo. All 28 Android app Java files compiled with platform 35 revision 2 and Build Tools 35.0.0 lambda stubs. No device UI check: finger tracking, lift, glide, settle, edge scrolling, rotation, disabled animations and TalkBack remain unverified. No installs, APK, release or device changes.

Build cleanup verified: build processes ended, no open worktree or scratch files, no new top-level temporary paths. Removed the temporary SDK, compiled classes, private test homes, reports, coverage and logs. Preserved existing dependencies, Guardian state and shared caches. Tracked worktree clean. A fresh independent review of this exact head against the current base is required; the prior review and interrupted Ship do not carry forward.

## factory · review · 2027-01-02 17:30
head: 3241bb2bd6efc61ed08c02161a5a8ccaada9debf
verdict: fix
fix:
- [P1] android/src/CoachActivity.java:416: a saved exercise drag can commit the visible destination, then the replacement list scrolls to that row and jumps. Preview keeps the pre-drop scroll. The same changed drop must preserve the visible window in both lists.
- [P1] android/src/CoachActivity.java:341: during a Preview drag the printed and spoken exercise number stays on the original index, while a saved exercise number follows the live slot. The displayed number must follow the proposed order in both lists and match the order committed on drop.
notes:
- No conflict. The branch contains current origin/main and the nine-file diff is still GC21 only.
- Checks passed: npm test (68 unit, 132 integration, JVM including live drops, 38 Android catalog), npm run build, unit coverage 100% lines and 95.56% branches, integration coverage 97.61% lines and 86.48% branches. No APK was built or installed.
- Android source compilation with platform 35 revision 2 was not rerun: ANDROID_HOME is unset and no pinned SDK is present. Two optional tool checks failed only for that missing SDK and an unset isolated npm cache; 33 tool checks passed.
- Build cleanup is recorded and the reviewed branch has no disposable tracked files. Review removed generated coverage and the dependency link. Shared dependencies and caches remain. No new top-level temporary paths.
- Not viewed on a device: touch, lift, shadow, glide, settle, edge-scroll smoothness, rotation, TalkBack and disabled animations.

## factory · 2027-01-02 18:44

Round 3 fix on `b4af22ad9edf2b847d5483bd40ed10a3a10d7957` against `origin/main` `880e971e833838970051dd3aee4fcaec4c4ff24c`. Kept the original plan. Both lists restore the first visible position and exact pixel offset captured at drag completion, including clipped rows. Menu moves still reveal offscreen destinations. Bind exercise numbers, grip descriptions and expanded workout labels to the proposed slots while keeping the original identities for edits. Reuse the lifted card bitmap when the gap changes. No changes to storage, deployment or dependencies.

The new JVM adapter fixture uses stand-ins for Android views. Five of seven regressions failed before the fix: Preview changed the visible window from (1, -17) to (2, 38), saved movements announced A1 C3 B2 D4 on reversal, and lifted titles lacked the proposed positions. All seven passed after, including clipped edges, reversal, cancel, offscreen menu actions and an expanded group. Native tests also check the projected positions of headers and children. TDD Guardian verified the unchanged red specification GC21-R3. The coder sandbox blocked local proxy and loopback access. The Factory rerun outside that sandbox passed all three Guardian lanes, `npm test` (75 unit, 132 integration, JVM including 24 Coach cases, live drops and 612 updater checks, 38 Android catalog), `npm run build`, both coverage commands and 35 tool tests. Approximate weighted coverage: 98.81% lines, 91.82% branches. All 28 native app sources compiled with platform 35 revision 2 and Build Tools 35.0.0 lambda stubs. No device UI check: actual gestures, scrolling, lifted bitmap appearance, animation, rotation and TalkBack remain unverified. No persistent installs, APK, Ship or release.

Build cleanup verified: task processes ended, no open worktree or scratch files and no new top-level temporary paths. Removed task SDK, compiled classes, test homes, cache copies, logs, scratch and generated coverage. Kept worktree dependencies, Guardian state and red receipt for retesting; shared caches untouched. Clean tracked worktree. Needs independent review of this exact head.

## factory · review · 2027-01-02 19:00
head: b4af22ad9edf2b847d5483bd40ed10a3a10d7957
verdict: pass
notes:
- No P0 or P1. Both prior findings are closed. A changed drop captures the visible window before the model changes and restores it in Preview and My Workouts. Exercise numbers and spoken positions follow the proposed slots in both lists and match the committed order.
- No conflict. The branch contains current origin/main and the eleven-file diff is still GC21 only.
- Checks passed: npm test (75 unit, 132 integration, JVM including live drops, 38 Android catalog), npm run build, unit coverage 100% lines and 95.56% branches, integration coverage 97.61% lines and 86.48% branches. No APK was built or installed.
- Android platform 35 compilation was not rerun: ANDROID_HOME is unset and no pinned SDK is present. JDK 21.0.13.1 is present.
- Build cleanup is recorded and the reviewed branch has no disposable tracked files. Review removed the worktree, dependencies, generated coverage, compiled classes and logs. Shared caches remain. No new top-level temporary paths.
- Not viewed on a device: touch, lift, shadow, glide, settle, edge-scroll smoothness, rotation, TalkBack and disabled animations.
