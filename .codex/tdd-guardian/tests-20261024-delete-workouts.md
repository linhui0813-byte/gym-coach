# Delete saved workouts test matrix

| Item | Behavior | Lane and evidence |
| --- | --- | --- |
| WI-1 | Google owner deletes one snapshot; other snapshots remain; retries are harmless | real Firestore store tests |
| WI-1 | Guest, other account and non-Google delete denied; updates remain denied | real Firestore rules tests |
| WI-1 | Second independent client observes removal | real Firestore listener test |
| WI-2 | Pending acknowledgement keeps the card; success removes only the selected ID | controller state assertions |
| WI-2 | Failure/timeout keeps data and permits retry; overlapping actions rejected | controller state/error assertions |
| WI-2 | Account switch invalidates a delayed response; legacy bytes and active selection stay unchanged | controller state/storage assertions |
| WI-3 | Visible card action, named confirmation, Cancel/Escape and focus restoration | DOM behavior tests plus Ego Browser |
| WI-3 | Local deletion survives reload and preserves other records/current selection; storage failure preserves record | DOM and real storage assertions |
| WI-3 | Cloud confirmation does not remove local originals; stale account confirmation cannot act | DOM behavior assertions |
| WI-4 | Desktop and 390px layout, cancel/delete/reload/sync, zero application errors/overflow | Ego Browser screenshots and independent emulator clients |
