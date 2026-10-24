# Delete saved workouts 2.2.0 verification

TDD Guardian: PASS
Scope: Owner-confirmed online and browser-only workout deletion. The feature is ready on its branch; no production rule or frontend deployment is included in this receipt.

## Behavior and authority

Hui requested a Delete button for saved workouts after confirming 2.1.0 works on phone and PC. Delete now appears on collapsed and expanded cards. A named confirmation identifies the affected copy, initially focuses Cancel, and supports Escape. Online success waits for server acknowledgement and propagates through the existing listener. Failures/timeouts keep the card and allow retry. Local deletion rereads current storage, preserves other workouts and the unfinished selection, and survives reload. Cloud deletion keeps browser-only import originals. Account changes invalidate confirmation and delayed results, including clearing the old name from the hidden dialog.

The permission extension is documented as proposed [ADR 0030](../../docs/decisions/0030-allow-owner-confirmed-workout-deletion.md). Only a Google-authenticated owner may delete their own workout path; updates and other-account access remain denied. Accepted ADR bodies are unchanged. Hui must decide the proposal and authorize production activation. The existing Firebase public configuration is unchanged; no dependency resolution changed. All three application version fields are 2.2.0, with an unreleased changelog entry.

## Tests

Red runs established four Firebase failures (missing store method and owner deletion denied), seven controller failures, and ten UI failures before their implementations. Narrow green runs followed each work item. A privacy regression found that a closed dialog retained the previous account's name; the implementation now clears that text on account change. A subsequent axe-core regression test reproduced a serious nested-interactive violation; disclosure and Delete are now separate elements, and the test passes. The already-locked axe-core 4.13.0 test tool is now declared directly, without changing package resolutions or adding runtime code.

The final commit gate passed at `2026-10-24T14:25:20.317Z`, after the final accessibility/layout correction and test-tool declaration:

| Lane | Command | Result |
| --- | --- | --- |
| unit | `npm exec vitest -- run --coverage` | 284 passed |
| integration | `npm exec vitest -- run --config vitest.integration.config.mjs --coverage` | 397 passed, including real production builds |
| firebase | `npm run test:firebase:coverage` | 21 passed against real local Auth/Firestore emulators |
| content | `npm run content:validate` | all 12 published routines valid |

Total: 702 tests. Approximate weighted coverage across three Istanbul summary reports: lines/statements 91.53%, functions 96.09%, branches 86.39%, above 90/90/90/85 thresholds. Both Guardian enforcement switches remain false. The push/E2E lane was not run because no push is authorized yet.

Changed tests assert visible content, stored records, server snapshots, ownership failures and preserved state. The substituted controller/DOM adapter is paired with real SDK/emulator tests proving owner deletion, guest/non-Google/cross-account denial, immutable updates, idempotent retry and independent-client removal.

## Ego Browser QA

Task space 11 used an isolated production Vite renderer connected only to `demo-gym-coach` emulators, never the live Firebase project. An initial capture pass exposed CSS specificity overriding the destructive colors. After correcting it, a fresh isolated build was loaded into the same task space and the full functional QA was repeated. Functional preview run ID: `3c6ed853-3976-41b2-8d81-218b3edc2475`; renderer files SHA-256: `af26b63115df7ac68de412de5bef41e94336aed7af02d57731e87844fbb5eed5`. Its earlier nested-control layout was subsequently corrected as described below.

Eleven functional-flow screenshots were captured and inspected at 1440×900 and 390×844. Checks passed for collapsed/expanded Delete actions, named local/cloud confirmation, Cancel/Escape, focus restoration, explicit local deletion/reload, unchanged remaining workout/selection, synthetic Google login, import, and server-confirmed cloud removal received by an independent localhost session. Both cloud views also showed removal after navigation; hash-only navigation is not counted as a separately verified browser reload. Real Firebase store tests prove server-acknowledged deletion and subsequent reads. Temporarily interrupting only the primary QA page's network kept the card visible, showed an unconfirmed-deletion message, and allowed a successful retry; the secondary session then confirmed removal. Local import-original bytes remained unchanged.

Library/group filtering, routine detail and image enlargement/Escape focus were also verified. The tested successful flows and instrumented reloads recorded zero application exceptions, console errors and horizontal overflow. The deliberate offline case also recorded zero application exceptions or programmatic console errors. Error hooks were installed and reloads executed within the same Ego operation; no missing counter is treated as zero.

Private screenshot hashes, backups and detailed results are ignored under `private-inputs/qa/delete-workouts-2.2.0/`. Both synthetic cloud records were deleted, both origin-specific app-storage backups restored, both synthetic sessions signed out, and original window bounds restored. An earlier browser operation confirmed QA complete before dedicated final task-space cleanup returned `done: true`. Both preview processes exited, and local emulator services shut down cleanly. No production workout, rule, public routine or media changed.

After that completed functional task, final review identified the nested-interactive accessibility defect. The corrective verification used one new, dedicated task space 12 for the changed markup/layout, not a retry after a browser failure. Its final isolated preview run ID is `2fcd4cfd-c2d5-497b-a961-c25ebbc12309`, renderer files SHA-256 `8b30a05c887fa7af31442a09a5e6011aa1712682e1b23e5c830e6fc724c407d3`. Eight new screenshots were captured and inspected at desktop and 390px. Local Delete/confirmation/Cancel/Escape/reload/focus checks passed again. Tab reached Delete independently from the native disclosure, and Enter opened confirmation without toggling the card. Real-browser axe-core checks reported no nested-interactive, button-name, dialog-name or contrast violations in the tested workout view. The final library/detail layouts had zero recorded application/console errors and no horizontal overflow. This corrective pass verifies the final layout; the controller/store used for the earlier independent-session and interrupted-network checks are unchanged. Its own app-storage backup and window were restored, dedicated cleanup returned `done: true`, the third preview process exited, and its emulator services stopped cleanly. Final evidence is under the same private directory's `final-accessibility/` subdirectory.

## Release boundary

This proves local/emulator feature readiness, including phone-width layout. It does not claim the new Delete action is deployed or physically tested on a phone. Following Hui's final decision, record ADR acceptance/supersession metadata, publish and read back the tested owner-only rules to the exact live project, run the push gate, and deploy the matching frontend through the authorized main push. Verify the exact Cloudflare commit and public Delete behavior using agent-owned test data only.

## Approved demo and release

Hui tried the separate demo in task space 13 and confirmed, “Good, it is working. Deploy it.” This accepts ADR 0030's demonstrated owner-only deletion design and authorizes the v2.2.0 release. The record now partially supersedes only ADR 0029's deletion restriction; ADR 0029's accepted body is unchanged. Release preparation updates lifecycle metadata, the decision inventory test and release documentation without changing the reviewed application, rules, public configuration or content from feature commit `27eb80f`. The targeted decision-record suite passed all three tests. Preserve the final push gate, rule readback, Cloudflare commit and temporary-sample cleanup evidence under ignored `private-inputs/qa/delete-workouts-2.2.0/deployment-20261024.json`.
