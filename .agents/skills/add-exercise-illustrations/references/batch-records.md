# Batch records and existing helpers

Read this when starting or resuming an illustration batch. All batch records
belong under ignored `private-inputs/illustration-parallel/<batch-id>/`.
These are operating records, not a new public schema or a runnable batch CLI.

## Ownership and state

| Record | Writer | Required information |
|---|---|---|
| `batch-state.json` | Main | Batch ID, real authorization reference, count, baseline HEAD/registry/source/assets, preservation snapshot, worker model policy, job assignments/agent handles/write grants, wave, phase, call limits, transport health, browser owner, preview identity and approval |
| `reservations.json` | Main | Slot, worker job, permanent ID, canonical movement/equipment/variation key, compared published/pending/reserved IDs, duplicate decision/reason/date, granted or held status |
| `workers/<job>/index.json` | Assigned worker | Every slot, actual phase/outcome, worker launch/runtime settings, record paths, completed/in-flight call IDs, used attempts, errors and handoff summary |
| `workers/<job>/records/<exercise-id>.json` | Assigned worker | Identity/name/aliases, reference observations and qualification, duplicate reservation, brief/highlights/classification, prompts, all attempts, original provider results and hashes |
| `workers/<job>/images/` and `jobs/` | Assigned worker | Separate immutable attempt PNGs, exact prompts, original job metadata, answer and event stream for each review |
| `preview/` | Main | Candidate registry, staged assets/evidence, renderer-input and client-file hashes, combined digest, QA records, approval and rollback identities |

Main updates shared records serially and saves the reservation before replying to
a worker. Workers submit proposed changes to main rather than editing shared
files. A worker handoff includes its exact directory and live job identities.
Each assigned slot has a stable slot ID before an exercise ID is allocated.
Keep an unreserved or source-blocked slot in the worker index with
`exerciseId: null`, its reason and call history. Create its per-exercise record
after main reserves a real ID; never invent an ID just to satisfy a filename.
For smaller batches, slot totals follow the recorded request rather than five
per job. The shared state records both planned limits and consumed calls.

Use explicit batch phases: `preparing`, `wave_1`, `wave_2`, `auditing`,
`preview_ready`, `awaiting_hui_approval`, `adopted_locally`. A phase may be
`blocked` with a concrete reason. Maintain slot outcomes separately:

| Slot state | Next action |
|---|---|
| `proposed` | Main checks duplicates and reserves the ID |
| `reserved` | Verify the reference and reservation before initial generation |
| `drawing` / `review_running` | Resolve the existing call; preserve its identity |
| `redraw_required` | One redraw if the completed initial content rejection supplied advice |
| `review_passed` | Main validates proof and includes it as an eligible candidate |
| `duplicate_held` / `reference_blocked` | Hold the slot; ask Hui only if it needs a decision or missing evidence |
| `review_blocked` | Preserve the provider/contract/boundary failure; no automatic extra call |
| `human_intervention_required` | Preserve the second content rejection and show it as held |

An index label alone is not review proof. Keep accepted/declined Hui decisions
in separate fields with the original slot outcome. Terminal held slots count
toward the attempted batch, not toward successful additions. Each job returns
its assigned slot count; the default full batch returns thirty. Never generate extra
post-drawing replacements to turn an incomplete acceptance count into thirty.

## Identity, resume and call accounting

Before dispatch, main records `workerModelPolicy` in `batch-state.json` with
`selection: "latest_suitable_full_capability"`, the concrete `model`,
`reasoningEffort: "xhigh"`, `resolvedAt` and `selectionEvidence` identifying the
official guidance and available delegation models checked. The skill's dated
baseline is `gpt-6.1-sol` on 2026-11-04; each new batch resolves its own model.

Each job's `workerRuntime` record in `workers/<job>/index.json` includes its
agent handle, `agentType: "worker"`, `requestedModel`,
`requestedReasoningEffort`, `effectiveModel`, `effectiveReasoningEffort` and
`verificationEvidence`. Main passes the launch settings and evidence to the
assigned worker for this record. Keep effective values `null` when runtime
metadata does not expose them, and state that limit in `verificationEvidence`;
never copy requested settings into observed fields. An inability to apply the
required settings or an observed mismatch holds the affected job before provider
work. Preserve launch history when replacing a worker.

Waves, resumes and replacement workers use the batch's saved model and `xhigh`
effort, even when a newer model becomes available. For an older batch without
these records, reconcile saved launch/runtime evidence before continuing; retain
unknown historical settings as unknown and record explicit settings for any new
launch. Do not relabel past work or reset provider-call budgets.

Use source-tuple IDs from current published routine data when available. New
standalone IDs use `spike-` plus a UUID; preserve those IDs permanently. The main
reservation's movement key includes equipment and variation, while aliases and
semantic comparison catch equivalent names that have different keys.
Reservation grants identify the owning job and current worker handle. Reuse the
same slot/ID on resume; exclude only that exact self-match from collision checks.
Main transfers ownership only after the former writer stops and in-flight work
has been reconciled. Keep old calls and ownership history after a transfer.
If two grants conflict, pause their affected drawings while main checks the
saved decisions, keeps one valid owner and records the other grant's revocation.
Completed images/calls stay in history; a collision grants no extra generation.

Before a call, save its purpose, slot, attempt number, reference/brief/input hash
and image hash when present, with an in-flight status. Save the returned job ID,
directory, result and actual cost when available. If no job identity returns,
retain the call intent and reconcile completion before another invocation.
Persist consumed calls even on failure. Reassignment, restart, another wave or
changed provider availability does not reset a consumed budget. Never infer a
pass from a command's successful exit or from a high score alone.

On resume, compare the current baseline, source names, record/image hashes and
Hui's current request with the saved batch. Resume unchanged completed work;
reconcile changed identities or scope before affected generation or promotion.
There is no implicit new batch or provider retry.

## Image-review proof

Read [verifyReviewedIllustration](../../../../scripts/lib/illustration-review-proof.mjs)
before preparing the first image-review call. It is the maintained contract for
`record.run`, context and attempt hashes, `roundTwoReview`, completed job metadata,
attached image identity and actual initialization/result events. Keep its field
shapes even when the outer worker index uses the phase names above.
Use the local preflight and event parser in
[grok-review.mjs](../../../../scripts/lib/grok-review.mjs) to check the review
runtime without a paid probe. These helpers do not supply an image-review CLI.

The Grok JSON answer uses `policyId: hui-overall-movement-v2`, `inputSha256`,
`imageSha256`, numeric `score`, movement/highlight findings with reference evidence
IDs, equipment/anatomy findings, `issues`, and `redrawAdvice` entries with `where`,
`change`, `preserve`. Request only this JSON and use the exact generated PNG plus
inline reference facts. The worker checks policy consistency and material
equipment/anatomy errors as well as calling the existing proof verifier for a
proposed pass. Save contradictions as `review_blocked`; they do not open another
completion. A content rejection missing location/change/preserve redraw advice
is a contract failure and also `review_blocked`. Treat a failure of the actual
runtime boundary as blocked even when the answer says the image passes. Record
that transport configuration as unusable and hold its unstarted dependent work;
repeating the same broken runtime for another slot is not recovery. A verified
local repair can release unstarted calls, while the failed call and its consumed
budget remain intact.

## Private preview and local adoption

Read the current helper implementations before calling their exported APIs:

* [illustration-catalog.mjs](../../../../scripts/lib/illustration-catalog.mjs):
  registry validation, source-ID binding, entry-set hashing and display projection.
* [isolated-site-build.mjs](../../../../scripts/lib/isolated-site-build.mjs):
  `buildIsolatedSite` with an explicit private `illustrationCandidate`.
* [illustration-preview.mjs](../../../../scripts/lib/illustration-preview.mjs):
  `illustrationInputs` and `illustrationFiles` for input/file identity. Its
  prepare/promote commands are the one-time eleven-image integration, not a
  general append workflow.

For Hui's review, make a drawing-only demo containing only the current request's
new or corrected illustrations. Exclude all baseline library cards and unrelated
exercises from its page, screenshots and handoff. A single correction displays
one drawing. Record `displayedIds`, exact PNG hashes and drawing-demo file hashes
in the same digest as the complete candidate build. Verify that the demo uses
the candidate PNG bytes and that every displayed ID belongs to this request.
The full library remains available only for internal regression verification.

Stage the entire baseline-plus-candidate registry and exact assets privately;
normal builds continue to use only the approved public registry. Include held
drawings in this private rendered registry when their references, reservations
and PNGs qualify; preserve their actual review status in the private summary.
The summary is bound to the composite digest but stays outside application client
files. Approval of the complete rendered set can then preserve application bytes;
partial acceptance needs a revised exact preview. Save the full
client file set and distinguish application files from non-application metadata
such as `.DS_Store`. Bind every excluded metadata filename explicitly rather than
silently ignoring file differences. Any application-byte mismatch blocks adoption.

After exact Hui approval and within local publication authority, main archives
the previous registry, copies only accepted PNGs into versioned content assets,
updates the entry-set-bound approval using real Hui evidence, and rebuilds. On
failed parity restore that registry only if the current bytes still match this
attempt's write, and remove only unchanged assets created by this attempt. If
another writer intervened, preserve both versions and reconcile instead of
overwriting its work. Check baseline hashes again before each adoption attempt.
Preserve private histories and unrelated work throughout. Regenerate ignored
public projections through the existing catalog builder; source routine data,
existing media bytes and IDs remain unchanged.
