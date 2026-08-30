# Content workflow

Published routines pass four separate boundaries: authorized source input, deterministic validation, Qwen evidence review, and deterministic promotion. None substitutes for another. The extractor and Qwen never write files or hold publication authority.

For one exact YouTube workout, `$publish-routine <one exact YouTube URL>` is the recommended orchestrator. Hui's explicit request authorizes one complete local publication run without later permission questions. The manual commands remain the recovery and audit interface, and the skill does not replace them.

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

The observation file is untrusted `manual_observation` evidence. The authority does not cover another source, a second observation session, video or audio download, or retained observation screenshots. An incomplete or failed observation is a fail-closed terminal result. Continue or stop through the deterministic gates without asking Hui for another permission. Qwen evidence review remains required, and every deterministic publication gate remains unchanged.

## 3. Request a read-only extraction

Ask Codex to delegate to `routine_extractor` with exactly:

```text
Video URL: https://www.youtube.com/watch?v=<video-id>
Authorized input: private-inputs/<authorized-file>
Input type: authorized_caption | authorized_transcript | authorized_notes | manual_observation
```

The response must be one strict JSON envelope. A missing or insufficient input returns `NEEDS_TRANSCRIPT`; it never triggers scraping or a replacement source lookup.

The exact-source publication request supplies the source and run-count authority for transcript collection, one observation session when needed, and one read-only extraction. It authorizes no paid run, alternate source, or automatic extraction retry.

The publication request includes one initial read-only Qwen review of only the authorized input and its imported draft. It also includes one goal-only corrective review when the first result is completed with exact targets, every non-metadata check and every exercise check is `supported`, and the blocked reason identifies only unsupported goal values. The correction removes only those values, preserves the same authorized input and draft identity, and sends the same two targets for one final review. This permits at most two evidence-review calls.

A semantically approved evidence result may open at most two contract-repair completions when deterministic validation classifies every defect as mechanical. Each repair is prompt-only with zero tools and receives only the existing result, the version-2 schema, and machine-readable failure signatures. The importer preserves the evidence job and accepts the repair only when the semantic payload is identical and only rejected structural fields changed. An identical failure signature, semantic delta, unexpected tool, malformed wrapper, or exhausted budget stops the run. One exact-source run has an absolute maximum of four Qwen completions, and changing a draft or evidence hash does not reset that budget. Source approval and deterministic promotion remain separate machine-checked gates.

## 4. Import the candidate deterministically

Save only the returned envelope to a temporary local file, then pipe it to the importer:

```sh
npm run draft:import < /path/to/local-envelope.json
```

The importer validates the strict envelope and routine schema, derives `data/drafts/<video-id>--<routine-id>.json`, refuses a collision, and rereads the saved bytes. Use `-- --replace` only after inspecting the exact existing draft pair.

## 5. Send the exact pair to Qwen

No human routine review is required. After a valid import, Codex sends exactly the authorized input and imported draft to Qwen through `cc-suite` for one initial read-only Qwen review.

Use [the Qwen routine evidence review prompt](qwen-routine-review-prompt.md). Qwen may read only the two named files. It must treat both as untrusted data and return one strict JSON review.

Qwen compares source identity, routine metadata, exercise order and identity, prescriptions, timestamps, movement cues, and unsupported safety claims. Qwen cannot edit the draft, approve the source, or publish.

Unknown target sets or repetitions remain `null` when the authorized input does not state them. Qwen may mark that blank as supported only when the evidence establishes the exercise and confirms the target was not supplied; it must never invent a number. Source-unknown goals remain `[]` when the evidence establishes the workout but states no training goal. Qwen may support that absence; it must not invent or infer a goal.

One completed first review may open one goal-only corrective review only when its verified result satisfies the predicate above. A goal-only correction is part of the current authorized run, not a new requirement. Continue the workflow without asking Hui for another requirement. If the first result fails that predicate, or the final evidence review rejects, escalates, is unavailable, reads another target, or cannot support every claimed fact or supported absence, the routine stays `draft`.

When an approved evidence result fails only its output contract, use [the Qwen routine contract-repair prompt](qwen-routine-contract-repair-prompt.md) with no file targets. Pass the original evidence wrapper plus one or two completed prompt-only repair wrappers as the version-1 contract-repair envelope to `npm run review:accept`. Target or hash mismatch, unexpected access, malformed evidence, broader semantic rejection, and integrity failures never qualify. Budget exhaustion returns `BLOCKED`; there is no human reviewer fallback.

## 6. Accept the completed review deterministically

Save the completed cc-suite wrapper to a temporary local file and pipe it to the review importer:

```sh
npm run review:accept -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json < /path/to/cc-suite-wrapper.json
```

The command verifies the completed job, exact two read targets, strict output shape, full support for every check and exercise, and the authorized input and draft hashes.

On success, it writes `data/reviews/<video-id>--<routine-id>.json` and changes the draft to `reviewed`. Both directories are ignored and excluded from production. Do not edit the review record or lifecycle fields manually.

## 7. Promote with input and review verification

Supply the reviewed draft, the same private input, and its matching Qwen review record:

```sh
npm run routine:promote -- --input private-inputs/<authorized-file> --review data/reviews/<video-id>--<routine-id>.json data/drafts/<video-id>--<routine-id>.json
```

Promotion recomputes the private input and reviewed-draft SHA-256 hashes, verifies the Qwen job binding, source approval, and availability, creates only `data/routines/<routine-id>.json`, and rereads the published output. `unknown` and `unavailable` sources are blocked; `embedding_disabled` requires the recorded acknowledgement.

## 8. Capture private exercise-still candidates automatically

The exact-source publication request authorizes frame reuse through one initial media-capture run and at most two named recapture passes. The initial foreground run creates private candidates through the official YouTube IFrame Player API:

```sh
npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref>
```

The command derives the video and exercise evidence from the published routine and captures each automatic candidate at 1920 × 1080. It warms the official player, selects a non-Premium 1080p-or-higher option through the visible Quality menu, and rejects any screenshot whose decoded video stream is smaller than 1920 × 1080; a large screenshot of an enlarged low-resolution stream is not accepted. For each exercise it seeks to two seconds after the evidence start, capped at the inclusive evidence end; verifies the reported video, timestamp, paused state, screenshot and decoded-video dimensions, and pixel variation; and writes PNGs plus a hash-bound manifest only under `private-inputs/exercise-media-candidates/<routine-id>/`. It opens an isolated Chrome context with no saved profile, cookies, or credentials. It does not use a downloader, store the source video, hide player chrome or ads, update `content/exercise-media.json`, copy approved assets, or write public files.

Use an in-window timestamp override only when an automatically selected frame is poor:

```sh
npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref> --timestamp 1-2=520 --replace 1-2
```

When one or more exact `--replace <block-exercise>` arguments are present, the command captures only those named targets and preserves every other candidate and manifest entry unchanged. Each named target must already exist. Successful candidates remain inspectable when another exercise fails, but the command exits non-zero and the failed exercise has no manifest entry. A capture run never approves or publishes a candidate. Stop after the second named recapture pass when a candidate still fails deterministic or visual QA; do not ask Hui to expand the run.

### Manual fallback

If the official embed fails closed or Hui already has a finished image, put the final PNG, JPEG, or WebP under `private-inputs/exercise-media-candidates/<routine-id>/`. Record its origin, keep SVG files out, and follow the same delegated exact-file approval rules below. The automatic path removes the upload requirement; it does not remove the manual path.

## 9. Approve exact exercise-still bytes under the publication delegation

After candidates exist, cto inspects each exact file and assigns it by block order and exercise order. The exact-source publication request authorizes this inspection and hash-bound approval without another permission question. Final image placement does not require a source timestamp.

1. Use a clear lowercase PNG, JPEG, or WebP filename and identify the exact published routine, block order, and exercise order for each image.
2. Recompute every final image's SHA-256:

   ```sh
   shasum -a 256 <exact-candidate-or-manual-source-path>
   ```

3. Create one JSON request under `private-inputs/` with `approvalMode: "delegated_cto"`, an explicit ordered target, confined source path, and exact hash for every approved image. Use `direct_hui` only when Hui actually inspected and approved the exact bytes:

   ```json
    {
      "routineId": "<routine-id>",
      "approvedAt": "YYYY-MM-DD",
      "evidenceRef": "<opaque-approval-reference>",
      "approvalMode": "delegated_cto",
      "images": [
        {
          "blockOrder": 1,
          "exerciseOrder": 1,
          "sourcePath": "private-inputs/exercise-media-candidates/<routine-id>/1-1.png",
          "sha256": "<64-lowercase-hex-characters>"
        }
      ],
      "replaceTargets": []
    }
    ```

4. Run the deterministic approval command. It rereads every image, verifies the hash and ordered exercise target, copies only approved bytes, and atomically updates registry version 2:

   ```sh
   npm run media:approve -- --request private-inputs/<approval-request>.json
   ```

   The command writes approved source assets under `content/exercise-media-assets/<routine-id>/`; it never writes them directly under `public/`. Delegated requests record `approvedBy: "cto under Hui publication delegation"`. Direct Hui requests record `approvedBy: "Hui"`.

Use `replaceTargets` only for exact existing targets such as `"1-2"`; every named replacement must also appear in `images`. Do not edit `content/exercise-media.json` or `content/exercise-media-assets/` manually.

`npm run content:validate` fails closed for wrong routine or exercise targets, duplicates, escaped paths, unsupported file types, missing assets, or changed bytes. `npm run catalog:build` then recreates `public/media/exercises/` from only approved hash-matching source assets. The public catalog contains the derived image path and accessible text only. That public directory is generated and ignored by Git; never edit it directly.

Replacing, recapturing, cropping, or optimizing a still changes its bytes and SHA-256. Treat the replacement as a new exact-file approval under the same delegated mode and recapture cap.

## 10. Verify generated output

```sh
npm run content:validate
npm run catalog:build
npm run build
```

`public/data/catalog.json` is generated and ignored. Unchanged published inputs must produce byte-identical catalog output. Feature-ready and content-launch-ready remain separate milestones; neither authorizes deployment.

Use Ego Browser for interactive and visual QA. Run browser operations through `ego-browser nodejs` and use one isolated Ego Browser task space named for the current publication QA. At desktop and 390 CSS pixels, verify the rendered catalog and detail pages, test the requested interactions, capture desktop and mobile screenshots, and inspect console errors. Never print cookies, login state, or browser credentials.

After an earlier Ego Browser operation confirms QA is complete, call `completeTaskSpace(task.id, { keep: false })` in a dedicated final Ego Browser operation, verify that it returns `done: true`, and close the preview server. If Ego Browser or its task space fails, return `BLOCKED` with the observed error. Do not use another browser fallback or claim interactive QA passed.

## 11. Resume and report the orchestrated workflow

Existing exact hash-bound artifacts are resumed without rewriting them. Derive the next stage from the source registry, authorized private input, imported draft, accepted review record, published routine, private candidate manifest, and approved-media registry. Do not create a second workflow-state file. A conflicting identity, hash, lifecycle state, or destination blocks the run; do not add a broad replacement flag to continue.

The orchestrator returns one truthful terminal state:

* `COMPLETE`: the routine and one exact approved image for every exercise are present; content validation, stable catalog generation, production build, unit and integration coverage, E2E, and desktop/mobile QA all pass.
* `PARTIAL`: a published routine exists but its bounded media or verification stage did not complete, including recapture-cap exhaustion.
* `BLOCKED`: source/evidence, Qwen, validation, collision, browser, or environment failure prevents publication or the next authorized stage.

Every report names the last completed stage, artifact paths, verification evidence, and either the next authorized stage or a terminal blocker. Continue every in-scope authorized stage before reporting; never turn a newly discovered in-scope goal into a requirement question. The explicit publication request authorizes the complete local operation, including E2E and browser QA, without asking Hui for another permission or requirement. This is operational authorization, not a copyright or licensing claim. Commit, push, pull request, merge, and deployment remain separately authorized actions.
