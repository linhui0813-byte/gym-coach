# Exercises Library: Body region filter and Preview

## factory · 2026-12-17 18:28

Hui requested both features in the native Android Exercises Library. Use the existing web library as the visual and behavioral reference, adapted to a phone. Keep the two tabs and offline use. Target `android/spike` only; no website changes.

**Body region.** Above the exercise cards, show a single-select row of chips under “Body region”: All (default), Back, Chest, Shoulders, Arms, Legs, Core, Glutes. Highlight the active chip. Show the count for each region from the bundled library using the same classification as the web library, not hard-coded screenshot counts. Keep every chip reachable on a narrow screen. Switching regions filters the cards only; All restores the full list. Never clear or reorder selected exercises when filtering.

**Preview.** Add Preview beside Save workout in the selection bar. Show the total selected across all regions. Open a “Selected exercises” view with the count, names and illustrations in selection order, including choices hidden by the current filter. Allow enlarging an illustration, dragging a grip to reorder (with accessible move up/down alternatives), and Deselect on each row. Keep counts, order and library selection in sync. Close or Android Back returns to the filtered library with edits intact, without saving. Save workout from Preview uses the existing naming and save flow, preserving the displayed order in My Workouts. No preview or save of an empty selection, including after removing the last item.

Check region counts and filtering, cross-region selection, preview reorder and deselection, close and reopen, last-item removal, and saved workout order after reload. Reference behavior: `src/illustration-library.js` and `src/workout-workspace.js` (read-only).
