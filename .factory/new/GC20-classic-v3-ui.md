# Classic V3: redesign Library, My Workouts and Preview on Android

## factory · 2026-12-25 21:05

Hui approved the Classic V3 interactive demo for the native Android UI. Match the single-phone design, not the demo frame, sample data or startup overlay. Visual reference: Gym-Coach-Classic-interactive-v3.html (SHA-256 686b8d494ddd47187c8c7f9474764bd90430ac09e261c1cd5a40eb29dd975150), retained privately by the build manager. Do not commit or ship the demo. No WebView, website or catalog changes.

- White surfaces, charcoal text, subtle dividers and restrained blue (#124fbd). Keep two bottom tabs: Library (default) and My Workouts. Respect system insets, use accessible labels and inset touch targets of at least 48 dp.
- Library: compact illustrated rows, muted equipment subtitles, separate detail and +/check actions. Swipeable muscle groups with a fade when more are available. No search or equipment bar. Show Preview workout with the selection count only for a nonempty selection; keep Return to draft accessible.
- My Workouts: left-aligned names and exercise counts, no ordinal numbers. Expand to see movements; keep management controls under Edit, including rename, reorder and confirmed delete. Pin Open in preview above the tabs for the expanded workout, outside Edit. Keep workout and movement reordering, autosave Undo/Retry and draft protection.
- Preview workout: match the same style, with add, drag/reorder, remove, Undo and explicit Save workout. Preserve both drafts, offline access, saved names and order.
- Open ⋮ on demand. Show Check for Updates with the installed app build, and Refresh Exercise Library with the actual local revision and exercise count. Show genuine update details when available, not demo values or invented release notes. Keep both existing actions, offline illustration management and automatic refresh policy intact.

Acceptance examples for test-first work: switch muscle groups after adding an exercise; opening details must not change the selection. Scroll a seven-exercise workout on a narrow screen with larger text: the last row and pinned action are reachable without overlap. Switch workouts and verify the button targets the correct one. Cancel opening over a draft; remove its last exercise and Undo; neither action changes a saved workout. A library refresh updates its information without changing the displayed app build. Run the repository and relevant Android checks; report any untested UI states.
