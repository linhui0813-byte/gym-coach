# Undo removals and reordering in Preview Workout

## factory · 2026-12-20 21:56

Hui wants the same Undo interaction as My Workouts (GC9) for two edits to the Android Preview Workout draft:

- **Exercise removed · Undo** after removing or deselecting an exercise, even the last one. Keep Undo available when Preview becomes empty and restore the exercise at its original position.
- **Order changed · Undo** after a reorder. Undo restores the previous order.

Keep saving explicit. No “Changes saved” message, Clear button or “Preview cleared” message. Undo must not overwrite later edits or change a saved workout. Cover both actions and the last-exercise case in tests.
