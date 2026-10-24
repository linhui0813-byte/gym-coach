# Delete saved workouts 2.2.0

Plan: [work items and acceptance criteria](../../plans/delete-saved-workouts-2.2.0.md).

| Work item | Status | Proving lane |
| --- | --- | --- |
| WI-1 owner-only cloud deletion | implemented; red/green verified | real Firebase emulator |
| WI-2 sync deletion state | implemented; red/green verified | unit, paired with real Firebase emulator |
| WI-3 confirmation and local deletion | implemented; red/green and desktop/390px QA pass | DOM behavior unit tests, Ego Browser |
| WI-4 release verification | 702 tests/coverage, browser QA and accessibility checks pass; Hui approved the demo, policy and deployment; release verification in progress | commit lanes, build/content, desktop/390px Ego Browser |

Both Guardian enforcement switches remain false. Production deployment and publishing the changed Firebase rules require the final authorized release step.

Eleven functional-flow screenshots and eight final accessibility/layout screenshots were inspected. Independent emulator-backed sessions confirmed server deletion; explicit local reload preserved the deletion. An interrupted connection kept the card visible and allowed retry. The final controls are separate interactive elements; automated accessibility checks and keyboard reachability passed. Storage backups and window placement were restored, dedicated task-space cleanup returned `done: true` for both verification tasks, and all preview/emulator services stopped. Hui then tried the separate interactive demo and authorized deployment, accepting ADR 0030. The approved release step publishes/readbacks the rules, runs the push gate and verifies exact-commit Cloudflare delivery. Detailed live results are retained in the ignored deployment receipt.
