# Exercises Library: compact rows, clearer filters and Preview before saving

## factory · 2026-12-18 15:50

Hui approved these changes for the native Android Exercises Library, **without a search bar**. Keep the green theme, anatomical illustrations, offline library and two tabs (Exercises Library opens first, My Workouts second). Target `android/spike` only. No website changes, Favorites, catalog edits, data migration or release.

- **Header.** Move Check for Updates into the top-right ⋮ menu. Keep the existing user-initiated update flow accessible. Use the freed space for exercises, not search.
- **Compact list.** Replace the large browsing cards with rows showing an illustration thumbnail, exercise name, equipment and a separate + control. Aim for 4–6 exercises on a typical phone at normal text size. Tapping the row or thumbnail opens the full-size illustration and available exercise details/instructions without changing the draft. Back returns to the same place. The add control toggles selection and shows a clear green checkmark and accessible selected state when added.
- **Filters.** Keep the horizontal, single-select body-region chips with counts from the library and All as default. Use dark green and a clear selected state for the active chip. Indicate when more chips are offscreen and let every label and count scroll fully into view. Put equipment options behind a filter button that opens a sheet, not a second permanent row. Combine equipment with region, show when an equipment filter is applied, and make it easy to clear, including from an empty result. Filtering must not change the draft or its order.
- **Preview before saving.** Hide the entire bottom bar with no selection. Otherwise show only the total selected across filters and “Preview workout →”. Keep Save workout inside Preview only. Preserve preview reorder, deselection, Back without saving, naming, saving in displayed order and My Workouts’ Back to preview copy behavior. Removing the last exercise hides the bar again; the bar must never cover the last row.

Check on a narrow phone with long names and larger text. Verify distinct detail vs. add actions, selection after scrolling and combined filtering, clearing an empty filter result, preview edits and last removal, saved order after reopening, and access to Check for Updates from the menu.
