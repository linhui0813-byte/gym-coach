# Google workout sync 2.1.0

Use the work items and acceptance criteria in `plans/google-workout-sync-2.1.0.md`. Execute WI-1 through WI-6 sequentially, with failing tests before each behavior change and narrow verification after each item. Both Guardian enforcement switches remain off.

| Item | Initial status | Proving lane |
| --- | --- | --- |
| WI-1 cloud contract | implemented; red/green verified | unit |
| WI-2 adapter/rules | implemented; real emulators verified | real emulator integration plus config unit tests |
| WI-3 state controller | implemented; failure and account-switch tests verified | unit, paired with emulator integration |
| WI-4 workspace | implemented; desktop and 390px UI verified | jsdom behavior tests, Ego Browser |
| WI-5 live setup | complete: Spark/Taiwan project, rules, web app, domains, approved support contact, enabled Google provider and public client config verified | provider readback and documented commands |
| WI-6 handoff | 679 tests/coverage pass; real OAuth, six-exercise save, reload, independent-session receive and import verified; authenticated desktop/390px screenshots pass in Hui-authorized fresh run; public-origin/phone/deployment pending | commit lanes, build/content, emulator, Ego Browser |

Both enforcement switches remain false. The new Firebase commit lane runs real Auth/Firestore emulator tests, not a substituted SDK. Hui approved the public support contact and completed Google consent. Functional live sync and eleven inspected screenshots now pass. The earlier automatic capture retry stopped after its second timeout; Hui explicitly authorized the fresh run. Normal capture on the current visible display resolved the screenshot setup without application changes. Test data was removed, prior storage/window state restored, task cleanup returned `done: true`, and the preview stopped.
