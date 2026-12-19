---
branch: factory/GC7-remove-equipment-filter
round: 1
---
# Remove the Equipment filter from the Exercises Library

## factory · 2026-12-18 23:45

Hui approved a simpler native Android library for now. Keep the compact illustrated rows and the scrollable muscle-group filters with counts and All as the default. No search bar.

- Remove the Equipment filter control, its sheet and any active-filter or clear UI. Avoid leaving empty space. No hidden equipment selection, including restored state, may narrow the list or alter counts.
- Keep equipment information in exercise details and retain the underlying catalog data. Preserve the separate row/details and +/check actions, draft order and selection across muscle groups, Preview and Save behavior, and the existing two-tab layout.

Check All and individual groups against the bundled catalog, including exercises with different equipment. Verify restored state, narrow screens, scrolling, details and selection across filters. Keep the change independent of draft protection. Native Android on `android/spike` only; no catalog edits, website changes, new features or release.

## factory · plan · 2026-12-19 00:23

**Behaviour** — Start on All. Keep the scrollable, counted region chips, full A–Z results for that region, distinct details and selection actions, and equipment descriptions. Never show or restore an equipment choice. Preserve the current region, ordered selections, Preview and explicit Save. Keep the empty-region and unreadable-library messages without advice to clear a removed filter.

**Design** — The offline Coach model uses only its ordered region lists for browsing and counts. The Activity owns the compact header and saves/restores the region but does not read or write any equipment selection. Old extra state is ignored. Equipment text is display data only. Keep draft, saving, error and retry paths unchanged; no storage migration or new async work.

**Scope** — Native Android UI, model, unused filter icon, relevant Android tests and phone checklist. No search, web or catalog edits, GC6 changes, update, version or release work.

**Decisions** — Use the existing Body region heading and its full width, without a spacer or replacement control. Keep short equipment labels in the compact rows and original descriptions in details; remove the hidden filtering path instead of only hiding its button.

**Checking** — Reproduce a restored equipment choice narrowing a region. Verify rows, counts and order for All and all individual regions against the bundled catalog, mixed equipment, unknown groups, draft order across region changes, Preview restoration, Back and Save. Run the JVM, Android catalog, disposable-key APK pair, repository tests and build. On a narrow phone check wrapping and spacing, scrolling and edge cues, row vs +/check taps, details, rotation and TalkBack.

## factory · 2026-12-19 00:36

Built and pushed e5fef5c from android/spike at fbc9218. Removed the Equipment control, sheet, clear action, filter index, icon and saved filter state. The Body region header now has the full width. Nothing reads a legacy equipment choice. Kept compact equipment labels, original details, counted region chips and ordered selection, Preview and Save. No changes to GC6, catalog, website or storage.

Test first: a temporary legacy-state case reproduced Back (2) returning just the cable row and hiding the dumbbell row. The old option no longer exists. Tests compare complete rows, counts and order before and after restoring a selection across All (98), Back (12), Chest (14), Shoulders (16), Arms (23), Legs (16), Core (11) and Glutes (6). Android has no configured Guardian receipt lane. The coding sandbox blocked local server tests and the Git index, and the first coder session timed out after editing. The manager committed the checked diff and reran all required checks on that exact commit: 17 Coach cases, 6 saved workout cases, 595 updater checks, 3 Android catalog tests and both disposable-key APK builds passed. npm test passed (483 unit, 409 integration, 1 skipped); npm run build passed.

Restored locked npm dependencies offline with install scripts disabled after an install script stalled. Used temporary install-jdk 1.1.0 and checksum-verified Corretto 21 because the cached JDK was incomplete. No permanent installs. The UI was not viewed on a phone: check narrow-screen spacing, scrolling, real details and selection taps, rotation, large text and TalkBack using the updated Android checklist. Nothing installed on a device or released.

Build cleanup verified: no task processes holding the worktree. Removed generated site, catalog and media, deployment metadata, test and coverage output, scratch, logs, temporary JDK and isolated homes. Kept only ignored node_modules in the worktree for retesting. No branches, shared caches, existing files or releases removed. Independent review and its cleanup check are still required.

## factory · review · 2026-12-19 12:04
head: e5fef5c8eafc1b628575e9ea239297abc728a796
verdict: pass
notes:
- No P0 or P1 findings. Equipment no longer filters, restores, or narrows region rows or counts. Details still show the original equipment text, and compact rows keep short labels.
- Checks passed: 17 Coach cases, 6 saved-workout cases, 595 updater checks, 3 Android catalog tests (All 98, Back 12, Chest 14, Shoulders 16, Arms 23, Legs 16, Core 11, Glutes 6), both disposable-key APK builds, npm test (483 unit, 409 integration, 1 skipped) and npm run build.
- Build cleanup was already recorded and the build worktree is clean apart from ignored node_modules. Review cleanup removed generated site, catalog, media, deployment metadata and test output. Kept the review worktree's ignored node_modules for retesting. No APK or keys retained. Phone checks in android/README.md were not run: narrow-screen spacing, scrolling, real taps, rotation, large text and TalkBack.

## factory · 2026-12-19 12:18

Merged into android/spike at c2fbc08d951313cea7b2f3dd340ef0e317bccc88 and verified on origin. No tag or APK release; no linked issues or PRs to close. Kept the item branch.

Resolved overlap with GC6 in draft restoration, tests and the phone checklist. Kept ordered draft restoration and pending choice invalidation without reading an equipment filter. Hidden-selection tests now use body regions. All 98 exercises remain available.

Combined checks on c2fbc08 passed: 18 Coach cases, 10 saved-workout cases, 595 updater checks, 3 Android catalog tests, both disposable test APKs, npm test (483 unit, 409 integration, 1 skipped) and npm run build. Used temporary install-jdk 1.1.0 and checksum-verified Corretto 21; no permanent installs. Phone checks remain pending.
