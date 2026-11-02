# Content workflow

Published routines pass four separate boundaries: authorized source input, deterministic validation, Qwen evidence review, and deterministic promotion. None substitutes for another. The extractor and Qwen never write files or hold publication authority.

For one exact YouTube workout, `$publish-routine <one exact YouTube URL>` is the recommended orchestrator. Hui's explicit request authorizes one complete local publication run with one designated production-preview checkpoint for Hui. That preview is the only planned Hui checkpoint; every other safe in-scope recovery continues automatically. The manual commands remain the recovery and audit interface, and the skill does not replace them.

Before source registration, apply the skill's [worktree preservation check](../.agents/skills/publish-routine/SKILL.md#2-establish-authority-and-preflight). Identify the files and shared-registry entries this run may change, preserve existing edits, and continue automatically when unrelated work remains intact. Unrelated uncommitted changes do not require a clean worktree or another Hui confirmation. Stop only for a concrete write conflict, unclear ownership of content that must change, or a failed required gate after its eligible bounded recovery. All evidence, preview, Git, and deployment boundaries still apply.

## Current reviewer selection (2026-09-08)

Hui selected Grok for new exact-source evidence reviews because Qwen quota is exhausted. For new review calls in this workflow, use `npm run --silent review:grok -- --input <authorized-input> --draft <imported-draft>` and `docs/grok-routine-review-prompt.md`. This replaces only the provider and transport in the Qwen-named instructions below: Grok receives exactly the same two documents inline with paths and hashes, has zero tools, and requires a verified local job record before `npm run review:accept` can accept its result.

Preserve completed Qwen approvals and their real reviewer identity. Keep the existing extraction, observation, review, correction, repair, capture, exact-preview, promotion, Git, and deployment limits unchanged. Legacy counters such as `totalQwenCompletions` count both providers. No fallback or extra completion is authorized by provider failure. Historical routes without a verified Grok boundary still fail closed. Curator-authored review remains a separate Qwen workflow. See proposed ADR 0027 for the implementation and its limits.

## 1. Register source authorization
Hui's explicit instruction to publish one exact source is sufficient for this registry decision. Record the canonical identity, `status: approved`, Hui, the date, and an opaque evidence reference. No `approvalBasis` field is required. Extraction or Qwen review alone does not supply this instruction.

Use the deterministic source-approval command instead of editing the registry:

```sh
npm run source:approve -- --url '<exact-url>' --evidence-ref '<opaque-publication-reference>'
```

The command canonicalizes the YouTube identity, fixes the approver to Hui, derives the date internally, records `allowMultipleRoutines: false`, writes atomically, and rereads the stored bytes. An exact repeated approval is a byte-preserving no-op. Conflicts, malformed registry data, unsafe evidence references, unsupported URLs, and replacement attempts fail without changing `content/sources.json`.

Keep contracts, messages, transcripts, and other sensitive evidence outside the repository; store only an opaque evidence reference.

## 2. Place private input locally

Put an authorized caption, transcript, or reviewer-notes file under `private-inputs/`. That directory is ignored by Git and excluded from production assets. `manual_observation` requires timestamped reviewer notes.

For the exact video named in the publication request, the optional browser collector can capture the official transcript shown in the YouTube page:

```sh
npm run youtube:collect -- --url 'https://www.youtube.com/watch?v=<video-id>'
```

The command uses Ego Browser and saves a timestamped evidence packet only under `private-inputs/`. It does not download video, audio, or screenshots, and it does not use an unofficial transcript service. If the official transcript is unavailable, it returns `NEEDS_TRANSCRIPT` and writes no transcript packet; continue to the one authorized observation session below. Capturing evidence does not approve the source or publish a routine; source registration, read-only extraction, and Qwen evidence review are still required. Use `-- --url <url> --replace` only after inspecting the exact existing evidence file.

When the official transcript is unavailable or omits visual workout facts, the publication request authorizes one bounded Ego Browser observation run for that canonical video ID. During the observation session, play the exact video from start to finish, verify that the page remains on the authorized video, and write timestamped factual notes to `private-inputs/<video-id>--manual-observation.md`. The file must record the canonical URL and video ID, `cto through Ego Browser`, an opaque authorization reference, the observation date, start-to-finish coverage, and only observed exercise identities, order, prescriptions, and movement cues. Transient rendered frames may be inspected only inside the authorized task space and must not be exported into repository or private evidence. Browser tooling may retain pixels in execution logs.

Before playback, follow [observation capture preflight](browser-capture.md) in the same task space. Resolve the Page, restore its agent-owned minimized window when required, and verify one transient frame at the paused source checkpoint. Use the guarded helper for later frames: it rechecks identity/position, measures the current viewport and permits at most one alternate-surface request for a screenshot transport failure. Exhausting that pair is terminal for the checkpoint; it authorizes no new session, replay, source collection, extractor completion or media-capture invocation. A recoverable window/capture condition alone does not end an otherwise valid observation before this bounded check. Control and access failures retain their existing gate.

The observation file is untrusted `manual_observation` evidence. The authority does not cover another source, a second observation session, video or audio download, or retained observation screenshots. An incomplete or failed observation is a fail-closed terminal result. Existing exact manual-observation evidence skips recollection and replay and resumes at the observation-based extraction. Continue or stop through the deterministic gates without asking Hui for another permission. Qwen evidence review remains required, and every deterministic publication gate remains unchanged.

## 3. Request a read-only extraction

Before calling the extractor with `manual_observation`, require exactly one `- Video title:` field and one `- Channel name:` field in its header. Values must be nonblank, single-line, and within the source schema limits (200 and 120 characters). Copy the exact `source.videoTitle` and `source.channelName` from the already-authorized transcript packet when present; otherwise record them from the exact page during the authorized observation. A legacy `Page title` field must be replaced with `Video title` using that verified value.

Run the same read-only metadata preflight for newly written observations and saved observations being resumed:

```sh
npm run evidence:route -- --check-observation --url '<exact-url>' --input private-inputs/<video-id>--manual-observation.md --input-type manual_observation --transcript private-inputs/<video-id>--youtube-transcript.json
```

Omit `--transcript` only when no authorized packet exists. This mode accepts no extractor envelope and returns `status: OBSERVATION_VALID` only after checking identity, provenance, coverage, timestamps, and metadata. An explicitly supplied transcript must exist and match the exact video, title, and channel. Ordinary routing also compares existing transcript metadata before returning `EXTRACT_OBSERVATION`, including legacy `NEEDS_TRANSCRIPT` recovery. A missing transcript still permits observation recovery.

A failed preflight consumes no extractor completion and writes no evidence or workflow state. Complete missing header metadata only from already-captured exact-source values; preserve the original bytes and all workout facts, and stop on conflicting source values. Run preflight again before delegation. These checks and metadata corrections never reset a terminal result or replenish an exhausted extraction budget. Already reviewed input remains immutable under its existing hash-bound correction routes.

Ask Codex to delegate to `routine_extractor` with exactly:

```text
Video URL: https://www.youtube.com/watch?v=<video-id>
Authorized input: private-inputs/<authorized-file>
Input type: authorized_caption | authorized_transcript | authorized_notes | manual_observation
```

The response must be one strict JSON envelope. Missing or unreadable input returns `NEEDS_TRANSCRIPT`. A readable caption or transcript that omits required visual facts returns `NEEDS_OBSERVATION`. Readable notes or manual observation that remain unable to support required identity or ordered structure return `INSUFFICIENT_EVIDENCE`. None triggers scraping or a replacement-source lookup.

Pass every extraction envelope through the deterministic route command:

```sh
npm run evidence:route -- --url '<exact-url>' --input private-inputs/<authorized-file> --input-type <input-type> [--observation private-inputs/<video-id>--manual-observation.md] < <local-envelope.json>
```

`IMPORT_DRAFT` continues to deterministic import. `OBSERVE` consumes the one authorized observation session without asking Hui. `EXTRACT_OBSERVATION` sends that exact observation to `routine_extractor` once as `manual_observation`. `BLOCKED` is terminal. A legacy transcript `NEEDS_TRANSCRIPT` result may use the same exact observation recovery so an in-progress run remains resumable.

The exact-source publication request supplies authority for one transcript or caption extraction and, only after exact `NEEDS_OBSERVATION`, one observation-based extraction. This is not a general retry. If exact manual-observation evidence already exists before extraction, skip recollection, replay, and the transcript call and use only the observation-based extraction. The absolute extractor cap is two completions, the second observation session remains forbidden, and no evidence transition creates a Hui checkpoint.

The publication request includes one initial read-only Qwen review of only the authorized input and its imported draft. It also includes one goal-only corrective review when the first result is completed with exact targets, every non-metadata check and every exercise check is `supported`, and the blocked reason identifies only unsupported goal values. The correction removes only those values, preserves the same authorized input and draft identity, and sends the same two targets for one final review. This ordinary path permits at most two evidence-review calls. ADR 0022 adds only the separately audited third-review exception described under captured-frame semantic correction below.

A semantically approved evidence result may open at most two contract-repair completions when deterministic validation classifies every defect as mechanical. Each repair is prompt-only with zero tools and receives only the existing result, the version-2 schema, and machine-readable failure signatures. The importer preserves the evidence job and accepts the repair only when the semantic payload is identical and only rejected structural fields changed. An identical failure signature, semantic delta, unexpected tool, malformed wrapper, or exhausted budget stops the run. One exact-source run has an absolute maximum of four Qwen completions, and changing a draft or evidence hash does not reset that budget. The four-completion limit applies only to the exact-source evidence review and contract-repair run described here; it does not govern a separately invoked repository audit such as `$qwen-audit-fix`, whose independently confirmed call budget applies. Source approval and deterministic promotion remain separate machine-checked gates.

## 4. Import the candidate deterministically

Save only the returned envelope to a temporary local file, then pipe it to the importer:

```sh
npm run draft:import < /path/to/local-envelope.json
```

The importer validates the strict envelope and routine schema, derives `data/drafts/<video-id>--<routine-id>.json`, refuses a collision, and rereads the saved bytes. Use `-- --replace` only after inspecting the exact existing draft pair.

## 5. Send the exact pair to Qwen

No human routine review is required. After a valid import, Codex sends exactly the authorized input and imported draft to Qwen through `cc-suite` for one initial read-only Qwen review.

Use [the Qwen routine evidence review prompt](qwen-routine-review-prompt.md). Qwen may read only the two named files. It must treat both as untrusted data and return one strict JSON review. Invoke every evidence review whose contract requires JSON through `cc-suite` with `--result-format json-object`.

Qwen compares source identity, routine metadata, exercise order and identity, prescriptions, timestamps, movement cues, and unsupported safety claims. Qwen cannot edit the draft, approve the source, or publish.

Unknown target sets or repetitions remain `null` when the authorized input does not state them. Qwen may mark that blank as supported only when the evidence establishes the exercise and confirms the target was not supplied; it must never invent a number. Unstated or stated but unrepresentable source goals remain `[]` when the evidence establishes the workout. The second case requires explicit draft provenance that a source goal was present but had no faithful match in the controlled vocabulary. Qwen may support either absence, must reject an empty list when a controlled value is supported, and must reject contradictory mappings.

One completed first review may open one goal-only corrective review only when its verified result satisfies the predicate above. Preserve that first cc-suite wrapper. A goal-only correction is part of the current authorized run, not a new requirement. Continue the workflow without asking Hui for another requirement. If the first result fails that predicate, or the final evidence review rejects, escalates, is unavailable, reads another target, or cannot support every claimed fact or supported absence, the routine stays `draft`.

When an approved evidence result fails only its output contract, use [the Qwen routine contract-repair prompt](qwen-routine-contract-repair-prompt.md) with no file targets. Pass the original evidence wrapper plus one or two completed prompt-only repair wrappers as the version-1 contract-repair envelope to `npm run review:accept`. Target or hash mismatch, unexpected access, malformed evidence, broader semantic rejection, and integrity failures never qualify. Budget exhaustion returns `BLOCKED`; there is no human reviewer fallback.

## 6. Accept the completed review deterministically

Save the completed cc-suite wrapper to a temporary local file and pipe it to the review importer:

```sh
npm run review:accept -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json < /path/to/cc-suite-wrapper.json
```

The command verifies the completed job, exact two read targets, strict output shape, full support for every check and exercise, and the authorized input and draft hashes.

For the final approval after an eligible goal-only correction, pass the preserved first wrapper separately:

```sh
npm run review:accept -- --input private-inputs/<authorized-file> --goal-correction /path/to/initial-cc-suite-wrapper.json data/drafts/<video-id>--<routine-id>.json < /path/to/final-cc-suite-wrapper.json
```

The importer verifies that the first completed result rejected only unsupported goals while every non-metadata and exercise check remained supported. It stores the first job and wrapper hash in the accepted review, counts both evidence reviews, and makes the later captured-frame semantic-correction route unavailable.

On success, it writes `data/reviews/<video-id>--<routine-id>.json` and changes the draft to `reviewed`. Both directories are ignored and excluded from production. Do not edit the review record or lifecycle fields manually.

## 7. Capture private exercise-still candidates from the reviewed draft

The exact-source publication request authorizes frame reuse through one initial media-capture run and at most two named recapture passes. The initial foreground run creates private candidates through the official YouTube IFrame Player API:

```sh
npm run media:capture -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --draft data/drafts/<video-id>--<routine-id>.json --permission-confirmed --authorization-ref <opaque-ref>
```

The command verifies the exact input, reviewed draft, accepted review, approved source, and their hashes before deriving video and exercise evidence. It captures each automatic candidate at 1920 × 1080, warms the official player, selects a non-Premium 1080p-or-higher option through the visible Quality menu, and rejects an enlarged low-resolution stream. For each exercise it verifies the reported video, timestamp, paused state, dimensions, and pixel variation. It writes PNGs plus a manifest binding the reviewed draft, accepted review, invocation count, and candidate hashes only under `private-inputs/exercise-media-candidates/<routine-id>/`. It does not use a downloader, store the source video, update approved or published content, or write public files.

Use an in-window timestamp override only when an automatically selected frame is poor:

```sh
npm run media:capture -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --draft data/drafts/<video-id>--<routine-id>.json --permission-confirmed --authorization-ref <opaque-ref> --timestamp 1-2=520 --replace 1-2
```

When one or more exact `--replace <block-exercise>` arguments are present, the command captures only those named targets and preserves every other candidate and manifest entry unchanged. Each named target must already exist. Successful candidates remain inspectable when another exercise fails, but the command exits non-zero and the failed exercise has no manifest entry. A capture run never approves or publishes a candidate. Stop after the second named recapture pass when a candidate still fails deterministic or visual QA; do not ask Hui to expand the run.

### Correct one semantic mismatch proved by a captured frame

Keep one initial media-capture run and at most two named recapture passes as the ordinary limit. When an exact manifest-bound candidate shows that one `manual_observation` exercise identity, posture cue, or `perSide` value is wrong, the same exact-source run may enter one `captured_frame_semantic_correction`. This does not authorize five general recaptures.

Create one strict correction request containing `correctionSchemaVersion: 1`, one authorization reference, one block-exercise target, the manifest entry's exact candidate SHA-256 and reported timestamp, one exact before/after observation-text replacement, and the corrected exercise `name`, `notes`, and `perSide`. Prepare it with:

```sh
npm run semantic-correction:prepare -- --input private-inputs/<video-id>--manual-observation.md --review data/reviews/<video-id>--<routine-id>.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json < /path/to/correction.json
```

The command verifies the exact reviewed triple, accepted review, candidate manifest, candidate bytes, and unchanged evidence window before writing. It creates an immutable bundle under `private-inputs/captured-frame-semantic-corrections/<routine-id>/`, preserves the original input, reviewed draft, accepted review, and hashes, writes `corrected-input.md`, and returns the active draft to the unreviewed `draft` lifecycle. It changes only one observation statement and that exercise's `name`, `notes`, and `prescription.perSide`, plus the required review lifecycle and provenance input hash. It cannot change order, timestamps, set or repetition values, blocks, goals, duration, source identity, routine metadata, or another exercise.

Send exactly `corrected-input.md` and the corrected draft to Qwen using the normal evidence prompt. This is the second and normally final evidence-review call; it is unavailable after a goal-only corrective review. The absolute maximum of four Qwen completions does not reset. Accept the completed exact-target result only with:

```sh
npm run review:accept -- --input private-inputs/captured-frame-semantic-corrections/<routine-id>/corrected-input.md --semantic-correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json data/drafts/<video-id>--<routine-id>.json < /path/to/cc-suite-wrapper.json
```

When that completed result rejects only because the correction left the same observation's exercise heading inconsistent with its corrected posture sentence, Hui may explicitly direct the intended fact. Preserve the initial correction and rejected cc-suite wrapper, then run one deterministic repair:

```sh
npm run semantic-correction:repair -- --correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --rejected-review /path/to/rejected-cc-suite-wrapper.json data/drafts/<video-id>--<routine-id>.json < /path/to/repair.json
```

The repair must keep the same target, frame hash, reported timestamp, final exercise fields, evidence window, and unchanged version-2 invocation-3 manifest. It archives the initial correction, initial corrected input and draft, and rejected cc-suite wrapper byte-for-byte. It may replace only the original observation block with the exact result of applying the already-authorized posture sentence and matching exercise heading. Send exactly the repaired `corrected-input.md` and draft to Qwen for one third and final evidence-review call. A broader rejection, a second repair, another target, a changed exercise field, job reuse, a stale hash, or a third rejection is terminal. The rejected job remains counted inside the absolute four-completion ceiling.

After acceptance, rebind the old manifest to the corrected reviewed triple:

```sh
npm run semantic-correction:rebind -- --correction private-inputs/captured-frame-semantic-corrections/<routine-id>/correction.json --input private-inputs/captured-frame-semantic-corrections/<routine-id>/corrected-input.md --review data/reviews/<video-id>--<routine-id>.json --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json
```

Rebinding preserves every unaffected candidate byte and manifest entry, archives the contradictory target, and opens one conditional target-only fourth invocation. Call `npm run media:capture` with the corrected triple and exactly one `--replace <same-target>`. The invocation closes the correction route whether it succeeds or fails; a fifth invocation, another target, another correction, Qwen rejection, unavailable Qwen, a wider semantic change, or any stale identity/hash returns `BLOCKED`.

If Hui rejects the handed-off preview after the completed correction-and-repair chain and explicitly authorizes a second bounded observation of the same source suffix through the exact end, accepted ADR 0023 permits one `rejected_preview_evidence_amendment`. The second observation keeps all transient screenshots unpersisted and permits no third observation. Run `npm run preview-amendment:prepare` to verify and archive the prior chain, revise only target 1-4 to seated, append the observed target 1-5, and make required aggregate/lifecycle changes. Send exactly the amended input and draft for one fourth and final evidence review; accept only with `npm run review:accept -- --preview-amendment`, with no repair remaining. Run `npm run preview-amendment:rebind`, preserve targets 1-1 through 1-3, copy Hui's exact PNG to target 1-4 through `direct_hui_supplied` without capture use, and spend one target-only fifth capture on target 1-5. That fifth capture closes the route on success or failure and is not a general retry.

For the exact `lfXhMCOfMqw` preview rejected because the source-evidenced 00:47 exercise was absent, accepted ADR 0025 permits one `rejected_preview_leading_exercise_amendment`. Run `npm run leading-exercise-amendment:prepare` with the original manual observation, reviewed draft and review, current candidate manifest, rejected preview manifest, prior direct-Hui rollback, and Hui's supplied calf PNG. The command verifies and archives that chain, inserts only Standing machine calf raise at 1-1, moves Standing single-leg curl to 1-2 with evidence starting at 63 seconds, and shifts the other five exercises without semantic changes. Send exactly the amended input and draft for the second and final ordinary evidence review and accept only with `npm run review:accept -- --leading-exercise-amendment`. Then run `npm run leading-exercise-amendment:rebind`; it installs Hui's exact calf PNG at 1-1, preserves Hui's curl PNG at 1-2, shifts every other candidate byte unchanged, and keeps the capture invocation count at two. No third observation, extractor call, semantic correction, general capture, or additional review retry is available.

### Exact images supplied by Hui

At the preview checkpoint, Hui may directly supply finished PNG files and map them to exact exercise targets. Replace that explicit batch with the deterministic command; do not hand-edit the candidate directory or manifest:

```sh
npm run media:replace-supplied -- --manifest private-inputs/exercise-media-candidates/<routine-id>/manifest.json --authorization-ref '<opaque-reference>' --replace <block-exercise>=<png-path> [--replace ...]
```

The command validates the complete batch before writes, copies each supplied PNG byte-for-byte, records its actual dimensions, SHA-256, center-cover crop descriptor, and `direct_hui_supplied` origin, preserves every unnamed candidate, and retains the previous directory as a private rollback. This explicit supplied-byte path does not consume another browser-capture invocation because it performs no capture. It authorizes no image search, download, extraction, or unlisted replacement. Return to preview preparation, run two unchanged builds, repeat visual QA, and hand the changed digest to Hui again.

## 8. Production-faithful pre-publication preview

Every routine publication includes its individual exercises on Exercises. Before preparing the preview, add one editorial browsing entry in `src/exercise-classifications.json` for every reviewed exercise, keyed by `<routine-id>:<block-order>:<exercise-order>` and bound to its exact `sourceName`. Choose the broad group and equipment from that exercise's reviewed name and movement cue. Record uncertainty explicitly as `unclassified` or `Not specified`; preserve unrelated entries and the reviewed routine, prescriptions, source evidence, and media bytes. These are cto's browsing labels under ADR 0028.

The static application derives both Video notes and Exercises from the same generated catalog. Complete classifications before the preview build because the preview digest binds this renderer input. Verify every new exercise under its intended group and source-routine search in Exercises as well as in routine detail. Once promoted, include the routine, its classification entries, and approved media in the same authorized release so both pages update together automatically.

Prepare the exact staged routine and image bytes with the production Vite renderer:

```sh
npm run prepublish:prepare -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --candidates private-inputs/exercise-media-candidates/<routine-id>/manifest.json data/drafts/<video-id>--<routine-id>.json
```

The command writes only under `private-inputs/prepublish-previews/<routine-id>/`. The isolated `site/` is built with the real application components, CSS, production catalog shape, exact exercise order, and exact candidate bytes. The sibling manifest binds input, draft, review, ordered media and crop descriptors, renderer inputs, and built client file hashes in one composite SHA-256. It modifies no approved registry, tracked media asset, published routine, generated public catalog, or normal production output. Run it twice unchanged and require byte-identical manifest output.

Builds use separate temporary Vite and Cloudflare workspaces. Updates to the same routine's canonical preview wait for its active build; a failed rebuild preserves the last complete preview.

Serve the exact manifest-bound public files on an automatically assigned loopback port:

```sh
npm run prepublish:serve -- --manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --digest '<manifest-composite-sha256>'
```

Use the returned `url`. In Ego Browser, fetch `/__gym_preview_session.json` from that page and compare the entire response with the command's returned `identity` before QA. A mismatched identity stops QA; never attach to an unrelated existing server. The server holds an immutable snapshot, so another build cannot change the page being reviewed. Stop this command with Ctrl-C after closing the task space; it closes only its own listener.

Use Ego Browser to verify desktop and 390-pixel layouts, exercise/image order, captions, lightbox interaction, responsive behavior, and console errors. Then hand the task space to Hui and pause at the one designated Hui checkpoint, `AWAITING_HUI_PREVIEW_APPROVAL`.

Treat a screenshot timeout or missing screencast frame as a `capture-only failure` only after that task space has proved the exact page URL, a nonzero viewport, the semantic snapshot, requested interactions, preview assets, and console state. Close that agent-owned failed task space in a dedicated operation, create one fresh replacement task space in the same Ego Browser for the same preview URL, and repeat the complete desktop and 390 CSS-pixel QA from the beginning. This is the run's only automatic browser retry. Hand the replacement task space to Hui only after every repeated check passes. On a second capture-only failure, return `BLOCKED` with both observed errors. User-controlled, inactive, or unassigned task spaces follow Ego Browser's explicit confirmation rules and never enter this retry. Use no other browser fallback and never treat semantic checks as visual QA.

## 9. Record Hui's exact preview approval

After Hui explicitly approves the displayed composite digest, run:

```sh
npm run prepublish:approve -- --manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --digest '<manifest-composite-sha256>' --approval-ref '<opaque-reference>'
```

The deterministic command rereads the manifest and bound files and writes one ignored `approval.json` with `approvalMode: "direct_hui"`. Delegated cto approval cannot satisfy this gate. Any changed routine, review, image byte, crop, order, renderer input, or built file invalidates the approval and requires a rebuilt preview and a new Hui inspection. Named browser recaptures remain inside the one-initial-plus-two-recapture cap. A completed version-4 semantic-correction manifest may still use the separate explicit Hui-supplied finished-byte branch above; those supplied bytes do not consume a browser-capture invocation.

## 10. Promote the approved routine and images together

```sh
npm run routine:promote -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json --preview-manifest private-inputs/prepublish-previews/<routine-id>/manifest.json --preview-approval private-inputs/prepublish-previews/<routine-id>/approval.json data/drafts/<video-id>--<routine-id>.json
```

`routine:promote` is the exact-preview promotion gate and has no preview-bypass mode. Promotion recomputes every bound SHA-256 and validates the accepted review, approved source, availability, exact ordered targets, candidate bytes, renderer inputs, preview manifest, and direct Hui approval before writes. It publishes the routine and exact media set together, rereads every output, and fails before writes on any mismatch or collision. It must not leave a routine published without the images Hui inspected.

## 11. Verify generated output

```sh
npm run content:validate
npm run catalog:build
npm exec vitest -- run --config vitest.integration.config.mjs tests/integration/exercise-classifications.test.js
npm run build
```

`public/data/catalog.json` is generated and ignored. Unchanged published inputs must produce byte-identical catalog output. Feature-ready and content-launch-ready remain separate milestones; neither authorizes deployment.

The classification integration check requires exact coverage of all published exercise IDs, exact source-name binding, and valid group/equipment labels. Missing mappings fail release verification even though the application retains its Unclassified fallback. After promotion and before shipping, run this check against the complete published catalog. During an authorized deployment, ship both pages in one build; after Cloudflare deploys the exact commit, repeat the following checks on the public site before reporting completion.

Use Ego Browser for interactive and visual QA. Run browser operations through `ego-browser nodejs` and use one isolated Ego Browser task space named for the current publication QA. At desktop and 390 CSS pixels, verify the rendered catalog, routine detail, and Exercises pages. On Exercises, clear filters, search the routine title, select each intended muscle group, and require every exercise's exact source ID, approved image, movement cue, and timestamped source link; verify image enlargement and navigation back to the source routine. At both viewports, test the requested interactions, capture desktop and mobile screenshots, and inspect console errors. Never print cookies, login state, or browser credentials.

Apply the section 8 capture-only recovery during final post-promotion QA. After an earlier Ego Browser operation confirms QA is complete, call `completeTaskSpace(task.id, { keep: false })` in a dedicated final Ego Browser operation, verify that it returns `done: true`, and close the preview server. Any browser failure outside that bounded recovery follows the existing Ego Browser gate. Use no other browser fallback or claim interactive QA passed.

Use [browser QA readiness checks](browser-capture.md#later-visual-qa) to reset filters after navigation, decode visible lazy images, reapply the mobile viewport in each invocation, and inspect pointer interception before a normal click. Record first-error details before a controlled repeat.

## 12. Resume and report the orchestrated workflow

Existing exact hash-bound artifacts are resumed without rewriting them. Derive the next stage from the source registry, authorized private input, deterministic evidence route, imported draft, accepted review record, private candidate manifest, preview manifest, direct Hui approval, published routine, and approved-media registry. Do not create a second workflow-state file. A conflicting identity, hash, lifecycle state, or destination blocks the run; do not add a broad replacement flag to continue.

Start an interrupted exact-source run with the read-only derived status command:

```sh
npm run --silent publication:resume -- --url '<exact-youtube-url>'
```

The response lists verified completed stages, artifact paths, recorded review/capture counts, a snapshot digest, any blocker, and one next action. Unknown remaining budgets are `null`: missing artifacts cannot prove that an interrupted external attempt never started. Reconcile the existing extraction, observation, review, or capture attempt through its original evidence and audit route; this command never repeats those actions or grants another attempt. A failed recapture does not silently restore an older complete image set. Terminal rejected drafts stay blocked. Existing locks are reported without being deleted or taken over.

Within an already-authorized local publication run, use the returned snapshot digest for one bounded continuation:

```sh
npm run --silent publication:resume -- --url '<exact-youtube-url>' --continue --expect '<snapshot-sha256>'
```

The command re-reads current artifacts. If all candidates are verified and no preview exists, it prepares the production preview twice and requires unchanged composite bytes. An existing valid preview is reused without rebuilding and remains at `AWAITING_HUI_PREVIEW_APPROVAL`; open it with `prepublish:serve` and complete the existing Ego Browser/Hui checkpoint. A changed preview or approval is blocked rather than replaced. When the exact direct Hui approval is already present, continuation calls the existing joint routine/media promotion gate. Verified completed publication is a no-op, including a replay of its pre-promotion snapshot. Partial publication requires reconciliation. Final catalog generation and desktop/mobile QA still follow section 11.

Status does not infer historical preview approval from the presence of a published routine. It verifies local published content and complete approved media against the public source of truth; later renderer changes alone do not undo that publication. Deployment is always reported as `NOT_CHECKED`. Neither command performs Git shipping or deployment, and neither creates a second workflow-state file.

The orchestrator returns one truthful terminal state:

* `COMPLETE`: the routine and one exact approved image for every exercise are present; content validation, stable catalog generation, production build, unit and integration coverage, E2E, and desktop/mobile QA all pass.
* `AWAITING_HUI_PREVIEW_APPROVAL`: the production-faithful preview passed local checks, the exact Ego Browser task space is under Hui's control, and promotion has not occurred.
* `PARTIAL`: a published routine exists but final verification did not complete.
* `BLOCKED`: final `INSUFFICIENT_EVIDENCE`, exhausted recovery, or another source/evidence, Qwen, validation, collision, browser, or environment failure prevents publication or the next authorized stage.

Every report names the last completed stage, artifact paths, verification evidence, and either the next authorized stage or a terminal blocker. `NEEDS_OBSERVATION` is an internal recoverable state, never a user-facing terminal report. Continue every in-scope authorized stage before reporting; never turn a newly discovered in-scope goal into a requirement question. The explicit publication request authorizes the complete local operation and pauses exactly once at the assembled preview for Hui's decision. That preview is the only planned Hui checkpoint. After approval, continue without another permission question. This is operational authorization, not a copyright or licensing claim. Commit, push, pull request, merge, and deployment remain separately authorized actions.

## Standalone exercise illustrations

Use [the illustration workflow](exercise-illustrations.md) for the separately approved display registry. Routine evidence and source-media approvals remain governed by this document.
