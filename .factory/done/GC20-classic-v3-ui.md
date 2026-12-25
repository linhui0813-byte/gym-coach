---
branch: factory/GC20-classic-v3-ui
round: 1
---
# Classic V3: redesign Library, My Workouts and Preview on Android

## factory · 2026-12-25 21:05

Hui approved the Classic V3 interactive demo for the native Android UI. Match the single-phone design, not the demo frame, sample data or startup overlay. Visual reference: Gym-Coach-Classic-interactive-v3.html (SHA-256 686b8d494ddd47187c8c7f9474764bd90430ac09e261c1cd5a40eb29dd975150), retained privately by the build manager. Do not commit or ship the demo. No WebView, website or catalog changes.

- White surfaces, charcoal text, subtle dividers and restrained blue (#124fbd). Keep two bottom tabs: Library (default) and My Workouts. Respect system insets, use accessible labels and inset touch targets of at least 48 dp.
- Library: compact illustrated rows, muted equipment subtitles, separate detail and +/check actions. Swipeable muscle groups with a fade when more are available. No search or equipment bar. Show Preview workout with the selection count only for a nonempty selection; keep Return to draft accessible.
- My Workouts: left-aligned names and exercise counts, no ordinal numbers. Expand to see movements; keep management controls under Edit, including rename, reorder and confirmed delete. Pin Open in preview above the tabs for the expanded workout, outside Edit. Keep workout and movement reordering, autosave Undo/Retry and draft protection.
- Preview workout: match the same style, with add, drag/reorder, remove, Undo and explicit Save workout. Preserve both drafts, offline access, saved names and order.
- Open ⋮ on demand. Show Check for Updates with the installed app build, and Refresh Exercise Library with the actual local revision and exercise count. Show genuine update details when available, not demo values or invented release notes. Keep both existing actions, offline illustration management and automatic refresh policy intact.

Acceptance examples for test-first work: switch muscle groups after adding an exercise; opening details must not change the selection. Scroll a seven-exercise workout on a narrow screen with larger text: the last row and pinned action are reachable without overlap. Switch workouts and verify the button targets the correct one. Cancel opening over a draft; remove its last exercise and Undo; neither action changes a saved workout. A library refresh updates its information without changing the displayed app build. Run the repository and relevant Android checks; report any untested UI states.

## factory · plan · 2026-12-25 21:22

**Behaviour.** Library opens with a closed menu. Swipe the text filters, inspect an exercise without selecting it, and use the separate add/check control. Selection spans groups. Preview allows adding, reordering, removing, Undo and explicit saving. My Workouts expands a single day with one fixed Open in preview action. Edit reveals rename, drag, accessible moves and confirmed delete. Keep unavailable, empty and offline states, startup setup, save feedback and draft choices.

**Design.** Reuse native Android views with one weighted scrolling body between the header and measured action/navigation areas. Keep Coach, saved snapshots and draft store authoritative. Pin actions to current expansion, reject stale edits and persist a validated rename atomically without changing IDs, order, other workouts or drafts. Keep actual installed app and verified local library values separate in the updates sheet.

**Scope.** Android UI and its tests only. No website, registry, protocol, data migration, WebView, publication, or additional dependencies.

**Decisions.** Match Classic V3 using white, blue, compact rows, thin dividers, icons and labels; respect system bars, larger text and 48 dp targets. Preserve real app capabilities over demo shortcuts; no sample data, fake chrome or automatic menu on launch.

**Checking.** Start red on state transitions, pin targeting and rename persistence, then run the JVM, Android catalog, disposable test-build and repository checks. On a handset check 7+ movements, large text, last-row reachability, both drafts, Back, rotation, drag, TalkBack and real update actions.

## factory · 2026-12-25 21:50

Built `a48f76993bc34b87bdfa1fd32a4cb3290c3a8800` on `android/spike` at `44c63eaefadf39acf2640728ea4c901cce1270fa`.

Native Android Classic V3: compact illustrated Library, separate details and selection, fading region rail, bottom tabs, Preview with Add exercises and explicit Save, and expandable My Workouts with a pinned Open in preview action. Edit reveals rename, reorder and confirmed delete. Drag or tap a grip for accessible movement. Rename uses the existing checked atomic write, Undo and Retry. Old actions expire when switching views. The on-demand menu separates the installed build from the local verified catalog and retains offline tools. No demo assets, website, catalog or version change.

Tests first: reproduced a stale action becoming valid again after switching back, and missing name validation. Both now pass. Android JVM checks passed including five Classic cases, independent update information, save/retry, drafts, catalog sync and 612 updater checks. Android Vitest: 38 passed on unchanged rerun after a temporary test-repository object read failed in catalog-batch.test.js. Disposable signing and upgrade/migration checks passed. The coder sandbox blocked local servers; the manager reran the full checks on the same code outside that sandbox. `npm test && npm run build`: 483 unit and 412 integration passed, 1 skipped, build passed. Temporary SDK manager and SOCKS support only, no project dependency or host install.

No handset or emulator rendering or interaction check: verify narrow and large-text layout, seven-exercise scroll, gesture edges, physically dragging, TalkBack, rotation, changing expansion and actual update dialogs. No production signature, installation, publishing or deployment. Independent review pending.

Build cleanup: removed generated site, media, local deployment and test outputs. Only ignored worktree dependencies remain for retesting; private reference retained outside Git. Manager scratch including logs and temporary toolchain removed at run end.

## factory · review · 2026-12-25 22:23
head: a48f76993bc34b87bdfa1fd32a4cb3290c3a8800
verdict: pass
notes:
- JVM android/test/run.sh passed, including the five Classic cases, independent update information, 612 updater checks, saved workouts, drafts and catalog sync. Android catalog checks: 38 passed. npm test && npm run build: 483 unit and 412 integration passed, 1 skipped, build passed.
- No P0 or P1. Details and add stay separate. Changing region keeps the selection, and the muscle row fades only when it can scroll. There is no search or equipment bar. Preview and Save appear only for a nonempty Library selection. Open in preview is pinned above the tabs for the expanded workout, hidden in Edit, and a delayed tap cannot open another day. Rename rejects empty and oversized names, writes one workout atomically, and Undo restores the previous file. The updates sheet keeps the installed build separate from the verified local revision and count.
- No handset or emulator run. Narrow layout, large text, a seven-exercise scroll, gesture edges, physical drag, TalkBack, rotation and live update dialogs remain unchecked. The pin and Save sit outside the scrolling list, with 48 dp targets, but that was not verified on a device.
- No APK was built, signed or installed. The pinned Android SDK was not configured for this review, so the disposable signing and toolchain preflight were not repeated. The build report already recorded those checks on this head.
- Cleanup: the build workspace still has only its ignored dependencies, matching its report. Review removed the generated site, catalog, media and test outputs, and kept the review dependencies for retesting. The branch has no disposable files.

## factory · 2026-12-25 22:48

Merged GC20 into `android/spike` at `00b79e924e0fbccc5d029424f39e0f73900171c4` with the exact tree reviewed at `a48f76993bc34b87bdfa1fd32a4cb3290c3a8800`. Verified the merge on the remote. No tag, no linked issue or PR to close; retained the item branch.

The merge passed `sh android/test/run.sh` (including five Classic cases, independent update details and 612 updater checks), Android Vitest (38), and `npm test && npm run build` (483 unit and 412 integration passed, 1 skipped; build passed). No lasting installs. Disposable APK checks were recorded on the identical Build tree, not repeated during Ship. No phone or emulator UI checks. No APK, catalog or website release.
