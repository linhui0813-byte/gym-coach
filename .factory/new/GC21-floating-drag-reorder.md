# Floating cards with live reordering in Preview and My Workouts

## factory · 2026-12-27 23:50

Hui wants to pick up the whole card rather than aim at a blue insertion line. Apply this to Preview workout exercises and both existing My Workouts Edit actions: moving a workout and reordering exercises within it. Keep the Classic look.

- Grab the six-dot handle: the full card lifts slightly with a subtle shadow and follows the finger smoothly from the grab point. No blue insertion line or duplicate card. Neighbors slide aside as the card passes them, leaving a visible space at its prospective position. On release it settles gently into place and loses the shadow. No jumps or flicker when reversing direction or scrolling.
- Show the proposed order live, but commit only once on a valid, changed drop. Cancel, interruption or returning to the start restores the original order without saving or creating an Undo. Keep workouts and their exercises together; never move an exercise into another workout. Preserve normal scrolling, edge auto-scroll, accessible Move up/down, Preview Undo and explicit Save, and My Workouts autosave, Undo and Retry.

Test first: drag B past C and D in A/B/C/D, reverse above D, then drop: A/C/B/D with one Undo restoring A/B/C/D. Repeat and cancel: no change. Check first/last positions, dragging beyond the visible rows, and expanded workout boundaries. Verify the full-card lift, glide and settle visually where possible; identify any untested gestures separately.
