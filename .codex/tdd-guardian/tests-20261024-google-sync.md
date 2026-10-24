# Google sync test matrix

| Case | Category | Lane | Input / observable expectation | Assertion | Boundary and paired integration |
| --- | --- | --- | --- | --- | --- |
| Valid legacy snapshot | success | unit | encode/decode name, source IDs and old targets unchanged | Level 1 equality | none |
| Malformed or oversized envelope | guard/boundary | unit | wrong version/name/payload/IDs or excessive bytes fails explicitly | Level 1 throw | none |
| Stable import identity | determinism | unit | same legacy ID maps identically; unsafe paths rejected | Level 1 result | none |
| User A/B ownership | guard | emulator integration | real rule requests to another UID fail | Level 3 real Firebase emulator | none |
| Immutable snapshot and retry | state | emulator integration | repeat identical create returns one unchanged record; changed payload rejected | Level 2/3 server readback | none |
| Concurrent independent clients | state | emulator integration | both new workouts remain and are visible in another client | Level 2 server readback | none |
| Auth changes during requests | state/failure | unit | delayed A save/listener cannot appear under B | Level 1/4 state | adapter I/O simulated; paired real independent-client emulator test |
| Late Google result | state/failure | unit | account switch or sign-out invalidates the earlier popup result | Level 1 state | auth callback boundary simulated; normal popup verified through real Auth emulator in Ego Browser |
| Save timeout/retry | failure/state | unit | status is not Synced; draft and ID retained; retry creates one record | Level 1/4 state | adapter I/O simulated; paired immutable-retry emulator test |
| Explicit import | success/state | unit + emulator | destination preview; duplicate skip; no local deletion; auth switch stops later writes | Level 1/2 records | simulated controller I/O paired with real import transactions |
| Partial import/reconnect | failure/state | unit + emulator | retry skips completed records; listener retry retains confirmed data; late listener errors are ignored | Level 1/2 state | simulated failure timing paired with real immutable store/listener tests |
| Google/guest workspace | success/failure | unit jsdom | visible account state, private list, naming and errors; legacy guest records retained | Level 1 DOM/storage | network boundary simulated; paired emulator/browser flows |
| Config and CSP | guard | unit + build integration | invalid domains fail; exact configured origins only; loopback-only emulator configuration | Level 1/3 artifact | none |
| Real browser flows | success/state | Ego Browser | desktop and 390px screenshots, native dialogs, source links, save/import/account switch | Level 3 live UI | actual emulator/production connection; actual Google login remains separate from emulator assertions |
