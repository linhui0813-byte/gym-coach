---
branch: factory/GC5-compact-exercises-library
round: 1
---
# Exercises Library: compact rows, clearer filters and Preview before saving

## factory · 2026-12-18 15:50

Hui approved these changes for the native Android Exercises Library, **without a search bar**. Keep the green theme, anatomical illustrations, offline library and two tabs (Exercises Library opens first, My Workouts second). Target `android/spike` only. No website changes, Favorites, catalog edits, data migration or release.

- **Header.** Move Check for Updates into the top-right ⋮ menu. Keep the existing user-initiated update flow accessible. Use the freed space for exercises, not search.
- **Compact list.** Replace the large browsing cards with rows showing an illustration thumbnail, exercise name, equipment and a separate + control. Aim for 4–6 exercises on a typical phone at normal text size. Tapping the row or thumbnail opens the full-size illustration and available exercise details/instructions without changing the draft. Back returns to the same place. The add control toggles selection and shows a clear green checkmark and accessible selected state when added.
- **Filters.** Keep the horizontal, single-select body-region chips with counts from the library and All as default. Use dark green and a clear selected state for the active chip. Indicate when more chips are offscreen and let every label and count scroll fully into view. Put equipment options behind a filter button that opens a sheet, not a second permanent row. Combine equipment with region, show when an equipment filter is applied, and make it easy to clear, including from an empty result. Filtering must not change the draft or its order.
- **Preview before saving.** Hide the entire bottom bar with no selection. Otherwise show only the total selected across filters and “Preview workout →”. Keep Save workout inside Preview only. Preserve preview reorder, deselection, Back without saving, naming, saving in displayed order and My Workouts’ Back to preview copy behavior. Removing the last exercise hides the bar again; the bar must never cover the last row.

Check on a narrow phone with long names and larger text. Verify distinct detail vs. add actions, selection after scrolling and combined filtering, clearing an empty filter result, preview edits and last removal, saved order after reopening, and access to Check for Updates from the menu.

## factory · plan · 2026-12-18 15:55

**Behaviour** — Open on All with compact illustrated rows. Tap the thumbnail or labels to see the full illustration and available details; Back returns to the same list position. Only the separate +/green check changes the selection. Keep one scrollable region strip with counts, a visible active chip and an overflow cue. A filter button opens a dismissible equipment sheet. Show the applied filter and a way to clear it even if no rows match. Show no footer until selected, then a total across filters and Preview workout →. Only Preview offers Save workout. Preserve edits on Back, return to browsing on last removal, save in displayed order and keep Back to preview copies independent. Keep Check for Updates in the top-right overflow menu. Missing images or a missing library must not prevent access to saved workouts.

**Design** — Coach owns both filters and the independent ordered ID draft. Filter the bundled A–Z list for browsing only, retaining full region counts, draft order, saved IDs and the existing storage and retry behavior. Restore valid filter and draft state across recreation. Bind compact rows by ID, reset recycled views and keep detail and toggle actions separate and accessible. Reuse asynchronous illustration loading. Keep the footer in normal layout, outside the list, so it cannot cover the last row.

**Scope** — Android Library, its Preview handoff, tests and phone checks only. No search, Favorites, new tabs, website, content, storage format, updater logic, deployment or release changes.

**Decisions** — Use short equipment categories derived locally from the actual equipment descriptions, so e.g. Dumbbell also finds pairs and bench combinations. Keep the original wording in the details. Show only existing exercise information, not invented instructions. Prefer wrapping and scrollable content on narrow screens over truncating names or reducing touch targets.

**Checking** — Start with failing Android behavior tests. Cover combined and empty filters, clearing, draft order including hidden choices, restoration, preview edits, last removal, copy and saved order on reload. Run JVM, catalog, disposable-key APK pair, npm test and npm run build. Check narrow and enlarged text, tap targets, scroll, Back, TalkBack and update-menu access separately on a device.

## factory · 2026-12-18 16:07

Built 397b7712b26aedf55e6e6d8e2b973c7b5707c8bb from android/spike at aaed612d41b79b7913c7467cdcc5d42136dd9123.

Compact illustrated rows open scrollable details without editing the draft. A separate accessible +/green check toggles selection. Equipment filtering combines with the scrollable body-region chips, whose counts still describe the full library. Long equipment descriptions have shorter row labels; the original equipment and muscle information stays in details. Clear is available even with no matches. The footer is hidden when empty and otherwise shows the total and Preview workout. Saving requires Preview. The existing updater is in the overflow menu. No search, catalog changes, website changes, migration, deployment or APK release.

Tests first: reproduced the Preview-only failure, then passed. Manager verified the commit: Android JVM (17 Coach and 6 saved-workout cases, 595 updater checks), catalog (3 tests, all 98 entries), and paired release-mode APK builds using disposable test keys passed. Checks cover combined and empty filters, clearing, hidden selections, restoration, Preview edits, last removal, saved order on reload and independent copies. The coding sandbox blocked Git metadata writes and local test server binds; the manager committed the same work and reran the checks outside the sandbox. npm test passed (483 unit, 409 integration, 1 skipped); npm run build passed. Restored pinned packages offline; no new tools or dependencies.

Not visually checked or installed on a phone. Verify four to six rows at normal size, narrow screens with enlarged text, real taps and scrolling, Back, TalkBack, rotation and the update menu per android/README.md.

Build cleanup verified: no task processes holding the worktree. Removed generated site, catalog and media outputs, build metadata, test results, logs, isolated homes and scratch. Only ignored node_modules retained in the build worktree for retesting. Shared caches, existing files and releases untouched. No final worktree cleanup before verified Ship.

## factory · review · 2026-12-18 16:24
head: 397b7712b26aedf55e6e6d8e2b973c7b5707c8bb
verdict: pass
notes:
- No P0 or P1 findings. Compact rows keep details and the draft toggle separate. Equipment combines with region without changing draft order. Save stays inside Preview. Check for Updates stays in the overflow menu.
- Review checks: Android JVM 17 Coach and 6 saved-workout cases plus 595 updater checks passed; catalog 3 tests passed (98 entries, regions and equipment); npm test passed (483 unit, 409 integration, 1 skipped); npm run build passed; disposable paired release APK check passed and was not installed or published.
- Not checked on a phone: four to six rows, enlarged text, real taps, scroll, Back, TalkBack, rotation and the update menu.
- Build cleanup was already recorded. Review cleanup removed generated site, catalog and media outputs, test results and logs. The review worktree keeps a link to the existing ignored node_modules for retesting. Shared caches, existing files, signing keys and releases were left untouched.

## factory · 2026-12-18 16:38

Merged 397b7712b26aedf55e6e6d8e2b973c7b5707c8bb into android/spike at fbc9218e3888a2fdf462fcbba2f8dae48e9a5730 and verified the push. No linked issues or PRs to close. Branch retained. No tag, release, deployment or installation.

The merged tree matched the reviewed head. Android checks passed: 17 Coach cases, 6 saved-workout cases, 595 updater checks, 3 catalog tests and the paired APK test with disposable keys. After a dependency install script timed out, the locked packages were restored offline with install scripts disabled. npm test passed (483 unit, 409 integration, 1 skipped) and npm run build passed. No new tools or dependency changes.

Phone checks remain open, including narrow rows and enlarged text, scrolling, selection across filters, Preview and Back without saving, TalkBack, rotation and the update menu.
