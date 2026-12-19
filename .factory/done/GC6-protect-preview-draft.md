---
branch: factory/GC6-protect-preview-draft
round: 1
---
# Protect the current draft when using “Back to preview”

## factory · 2026-12-18 23:45

Hui approved this first change for the offline Android routine builder. Opening a saved workout from My Workouts must never silently replace a draft, including a selection made in the Library before opening Preview.

- Empty Preview: open an editable copy directly, as today. With a draft, show the current exercise count, the incoming workout name and count, and explain the three choices before changing anything.
- **Open a copy** puts the existing draft aside and opens the saved routine separately in Preview. Make it clear how to return to the original draft in its exact order. Do not silently overwrite a draft already set aside on a repeated open. Do not add a workout to My Workouts automatically.
- **Combine** keeps all current exercises in their order, then appends only missing exercises in saved order, comparing exercise IDs. Example: [B, A] plus [A, C, B, D] becomes [B, A, C, D]. If all overlap, keep the draft unchanged.
- **Cancel**, Android Back or dismissing the prompt leaves everything unchanged. No choice edits the source workout. Saving remains explicit and only in Preview.

Test empty, cancel, separate copy and return, repeated opens, partial and total overlap, recreation, and edits followed by Back without saving. Confirm the original saved workout is unchanged and the original draft is recoverable. Keep this incremental: native Android on `android/spike` only, no training log, new tabs, website, data migration or release.

## factory · plan · 2026-12-19 00:06

**Behaviour** — A first or empty Library selection opens a saved workout as a separate, editable Preview. Otherwise, even before Preview was visited, show both counts, the incoming name and the consequences of Open a copy, Combine and Cancel. Dismiss or Back leaves everything alone. Copy sets aside the ordered draft and its name. A visible return action restores it, keeping any current edits safe as well. Combine appends only missing IDs in saved order, preserving the current name and order, including on full overlap. Only Save in Preview can create a workout.

**Design** — Coach owns the active selection and an independent session draft snapshot; the Activity renders the decision and saves both in instance state. Validate row, storage snapshot and availability before applying a decision. Stale, unavailable or failed reads must not change either draft. Never rely on an index alone or write to saved workouts from this flow. Recreation may safely dismiss an unresolved prompt.

**Scope** — Native Android builder, focused tests and phone checklist only. No filter changes, new tabs, storage migration, catalog, website, training log, update or release work.

**Decisions** — One draft can be set aside; returning swaps drafts when both contain exercises. Keep return accessible even after saving or clearing a copy. If both slots are full, explain how to save or clear one before opening another separate copy; still allow Combine or Cancel. Do not silently evict either. Drafts remain session state, not new persistent records.

**Checking** — Demonstrate the overwrite failure first. Test filtered Library selections, empty/direct, cancel and stale decisions, order and ID overlap, repeated opens, restoration, edits and Back, save failure/retry and source immutability. Run JVM and Android catalog checks, disposable test-key APK pair and repository tests/build. Check native dialog layout, large text, TalkBack, rotation, taps, dismiss and Back on a phone separately.

## factory · 2026-12-19 00:06

Built and pushed bc12384 from android/spike at fbc9218. Back to preview now asks before replacing a nonempty selection, even when hidden by filters. Open a copy and Return to draft switch between two session drafts, preserving order, names and edits. With two drafts the dialog explains why another copy is disabled; Combine and Cancel still work. Combine keeps the existing order and name and adds only missing IDs. Cancel, dismiss or Back leaves the selection and source alone; only an explicit Preview save adds a record. No changes to the Equipment bar or storage format.

Test first: reproduced the filtered selection overwrite, then verified it no longer occurs. The coding sandbox blocked server binds, browser launches and writing Git metadata. The manager committed the scoped changes and reran the checks on that exact commit: 18 Coach cases, 10 saved workout cases, 595 updater checks, 3 Android catalog tests and the disposable test-key APK pair passed. npm test passed (483 unit, 409 integration, 1 skipped); npm run build passed. Restored locked npm dependencies offline and used a temporary checksum-verified Corretto JDK 21 via install-jdk because the cached JDK was incomplete. No permanent installs or dependency changes.

Not checked on a phone: visual layout, real taps, outside dismissal, system Back, rotation, enlarged text and TalkBack. See the Android phone checklist. No APK installed or released.

Build cleanup verified: no task process holding the worktree. Removed the generated site, catalog, media, deployment metadata, test outputs, temporary JDK, isolated homes, logs and scratch. Kept the build worktree with only ignored node_modules for retesting. Existing files, shared caches, keys and releases untouched. Independent review and its cleanup check are still required.

## factory · review · 2026-12-19 00:27
head: bc12384131311e4233743e5ffb4b85254d0a8ee0
verdict: pass
notes:
- No P0 or P1 findings. Back to preview does not replace a nonempty selection, including one hidden by filters, until Open a copy or Combine. Cancel, dismiss and Back leave the draft and the saved workout unchanged. Open a copy sets the current order and name aside, and Return to draft restores them. A second copy is refused while both slots are full. Combine appends only missing IDs and keeps the current name. Only Save in Preview writes a workout.
- Review checks: Android JVM 18 Coach and 10 saved-workout cases plus 595 updater checks passed; catalog 3 tests passed (98 entries); npm test passed (483 unit, 409 integration, 1 skipped); npm run build passed; disposable paired release APK check passed and was not installed or published.
- Not checked on a phone: dialog layout, large text, real taps, outside dismissal, system Back, rotation and TalkBack.
- Build cleanup verified: the build worktree is idle, matches bc12384, and keeps only ignored node_modules. No disposable files are committed. Review cleanup removed the generated site, catalog, media, deployment metadata and test outputs. The review worktree keeps ignored node_modules for retesting. Shared caches, existing files, signing keys and releases were left untouched.

## factory · 2026-12-19 12:18

Merged into android/spike at 32e3e507e90f2ad837edd81c3a4fbb62303a75af and verified on origin. No tag or APK release; no linked issues or PRs to close. Kept the item branch.

The draft checks passed both before GC7 and on the combined code. Selections hidden by a different body region still require a choice before opening a saved workout.

Combined checks on c2fbc08 passed: 18 Coach cases, 10 saved-workout cases, 595 updater checks, 3 Android catalog tests, both disposable test APKs, npm test (483 unit, 409 integration, 1 skipped) and npm run build. Used temporary install-jdk 1.1.0 and checksum-verified Corretto 21; no permanent installs. Phone checks remain pending.
