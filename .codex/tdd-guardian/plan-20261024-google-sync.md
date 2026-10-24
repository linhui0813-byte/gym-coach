# Google workout sync 2.1.0

Use the work items and acceptance criteria in `plans/google-workout-sync-2.1.0.md`. Execute WI-1 through WI-6 sequentially, with failing tests before each behavior change and narrow verification after each item. Both Guardian enforcement switches remain off.

| Item | Initial status | Proving lane |
| --- | --- | --- |
| WI-1 cloud contract | implemented; red/green verified | unit |
| WI-2 adapter/rules | implemented; real emulators verified | real emulator integration plus config unit tests |
| WI-3 state controller | implemented; failure and account-switch tests verified | unit, paired with emulator integration |
| WI-4 workspace | implemented; desktop and 390px UI verified | jsdom behavior tests, Ego Browser |
| WI-5 live setup | Spark/Taiwan project and database created; rules, web app and authorized domains verified; Google provider blocked on public support-email approval | provider readback and documented commands |
| WI-6 handoff | local verification complete: 679 tests and coverage pass; browser QA complete; live OAuth/physical-phone validation pending setup | commit lanes, build/content, emulator, Ego Browser |

Both enforcement switches remain false. The new Firebase commit lane runs real Auth/Firestore emulator tests, not a substituted SDK. Public configuration stays `{}` until Google provider activation is complete. The current support contact requires explicit disclosure approval after automatic approval review rejected that save.
