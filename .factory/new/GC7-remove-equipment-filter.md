# Remove the Equipment filter from the Exercises Library

## factory · 2026-12-18 23:45

Hui approved a simpler native Android library for now. Keep the compact illustrated rows and the scrollable muscle-group filters with counts and All as the default. No search bar.

- Remove the Equipment filter control, its sheet and any active-filter or clear UI. Avoid leaving empty space. No hidden equipment selection, including restored state, may narrow the list or alter counts.
- Keep equipment information in exercise details and retain the underlying catalog data. Preserve the separate row/details and +/check actions, draft order and selection across muscle groups, Preview and Save behavior, and the existing two-tab layout.

Check All and individual groups against the bundled catalog, including exercises with different equipment. Verify restored state, narrow screens, scrolling, details and selection across filters. Keep the change independent of draft protection. Native Android on `android/spike` only; no catalog edits, website changes, new features or release.
