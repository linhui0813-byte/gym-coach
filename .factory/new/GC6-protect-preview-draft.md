# Protect the current draft when using “Back to preview”

## factory · 2026-12-18 23:45

Hui approved this first change for the offline Android routine builder. Opening a saved workout from My Workouts must never silently replace a draft, including a selection made in the Library before opening Preview.

- Empty Preview: open an editable copy directly, as today. With a draft, show the current exercise count, the incoming workout name and count, and explain the three choices before changing anything.
- **Open a copy** puts the existing draft aside and opens the saved routine separately in Preview. Make it clear how to return to the original draft in its exact order. Do not silently overwrite a draft already set aside on a repeated open. Do not add a workout to My Workouts automatically.
- **Combine** keeps all current exercises in their order, then appends only missing exercises in saved order, comparing exercise IDs. Example: [B, A] plus [A, C, B, D] becomes [B, A, C, D]. If all overlap, keep the draft unchanged.
- **Cancel**, Android Back or dismissing the prompt leaves everything unchanged. No choice edits the source workout. Saving remains explicit and only in Preview.

Test empty, cancel, separate copy and return, repeated opens, partial and total overlap, recreation, and edits followed by Back without saving. Confirm the original saved workout is unchanged and the original draft is recoverable. Keep this incremental: native Android on `android/spike` only, no training log, new tabs, website, data migration or release.
