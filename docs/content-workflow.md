# Content workflow

Published routines pass four separate boundaries: authorized source input, deterministic validation, Qwen evidence review, and deterministic promotion. None substitutes for another. The agent never writes files and never has publication authority.

For one exact YouTube workout, `$publish-routine <one exact YouTube URL>` is the recommended orchestrator. It applies the authorization and stop rules in this document. The manual commands remain the recovery and audit interface, and the skill does not replace them.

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

For one exact video that Hui has approved for live collection, the optional browser collector can capture the official transcript shown in the YouTube page:

```sh
npm run youtube:collect -- --url 'https://www.youtube.com/watch?v=<video-id>'
```

The command uses Ego Browser and saves a timestamped evidence packet only under `private-inputs/`. It does not download video, audio, or screenshots, and it does not use an unofficial transcript service. If the official transcript is unavailable, it returns `NEEDS_TRANSCRIPT` and writes no evidence file. Capturing evidence does not approve the source or publish a routine; source registration, read-only extraction, and Qwen evidence review are still required. Use `-- --url <url> --replace` only after inspecting the exact existing evidence file.

## 3. Request a read-only extraction

Ask Codex to delegate to `routine_extractor` with exactly:

```text
Video URL: https://www.youtube.com/watch?v=<video-id>
Authorized input: private-inputs/<authorized-file>
Input type: authorized_caption | authorized_transcript | authorized_notes | manual_observation
```

The response must be one strict JSON envelope. A missing or insufficient input returns `NEEDS_TRANSCRIPT`; it never triggers scraping or a replacement source lookup.

No live extraction, paid run, or automatic retry is authorized by this repository setup alone. Browser collection and model extraction each need separate approval for their exact source list and run count.

When Hui requests extraction for one exact source, that request includes one read-only Qwen review of only the authorized input and its imported draft. It does not authorize another file, a retry, source approval, or publication.

## 4. Import the candidate deterministically

Save only the returned envelope to a temporary local file, then pipe it to the importer:

```sh
npm run draft:import < /path/to/local-envelope.json
```

The importer validates the strict envelope and routine schema, derives `data/drafts/<video-id>--<routine-id>.json`, refuses a collision, and rereads the saved bytes. Use `-- --replace` only after inspecting the exact existing draft pair.

## 5. Send the exact pair to Qwen

No human routine review is required. After a valid import, Codex sends exactly the authorized input and imported draft to Qwen through `cc-suite` for one read-only evidence review.

Use [the Qwen routine evidence review prompt](qwen-routine-review-prompt.md). Qwen may read only the two named files. It must treat both as untrusted data and return one strict JSON review.

Qwen compares source identity, routine metadata, exercise order and identity, prescriptions, timestamps, movement cues, and unsupported safety claims. Qwen cannot edit the draft, approve the source, or publish.

Unknown target sets or repetitions remain `null` when the authorized input does not state them. Qwen may mark that blank as supported only when the evidence establishes the exercise and confirms the target was not supplied; it must never invent a number.

If Qwen rejects, escalates, is unavailable, reads another target, or cannot support every claimed fact or supported absence, the routine stays `draft`. Do not retry automatically and do not use a human reviewer as a fallback.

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

Routine publication does not approve any image. After Hui states explicit permission to reuse frames from one exact published source, one authorized foreground smoke run can create private candidates through the official YouTube IFrame Player API:

```sh
npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref>
```

The command derives the video and exercise evidence from the published routine. For each exercise it seeks to two seconds after the evidence start, capped at the inclusive evidence end; verifies the reported video, timestamp, paused state, image dimensions, and pixel variation; and writes PNGs plus a hash-bound manifest only under `private-inputs/exercise-media-candidates/<routine-id>/`. It opens an isolated Chrome context with no saved profile, cookies, or credentials. It does not use a downloader, store the source video, hide player chrome or ads, update `content/exercise-media.json`, copy approved assets, or write public files.

Use an in-window timestamp override only when an automatically selected frame is poor:

```sh
npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref> --timestamp 1-2=520 --replace 1-2
```

Every colliding exercise must be named by an exact `--replace <block-exercise>` argument. Successful candidates remain inspectable when another exercise fails, but the command exits non-zero and the failed exercise has no manifest entry. A capture run never approves or publishes a candidate. Inspect the exact files and manifest hashes before requesting approval.

### Manual fallback

If the official embed fails closed or Hui already has a finished image, put the final PNG, JPEG, or WebP under `private-inputs/exercise-media-candidates/<routine-id>/`. Record its origin, keep SVG files out, and follow the same exact-file approval rules below. The automatic path removes the upload requirement; it does not remove the manual path.

## 9. Approve an exercise still separately

Start only after Hui explicitly approves the exact candidate bytes or manual source file for one or more published exercises. Final image placement is bound by block order and exercise order; publication does not require a source timestamp.

1. Use a clear lowercase PNG, JPEG, or WebP filename and identify the exact published routine, block order, and exercise order for each image.
2. Recompute every final image's SHA-256:

   ```sh
   shasum -a 256 <exact-candidate-or-manual-source-path>
   ```

3. Ask Hui to inspect the final files and state that Hui explicitly approves the exact final files for their ordered exercises. Approval of the ADR, source video, routine, capture run, draft, or a previous version of an image is not image approval.
4. Create one JSON request under `private-inputs/` with an explicit ordered target, confined source path, and exact hash for every approved image:

   ```json
    {
      "routineId": "<routine-id>",
      "approvedAt": "YYYY-MM-DD",
      "evidenceRef": "<opaque-approval-reference>",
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

5. Run the deterministic approval command. It rereads every image, verifies the hash and ordered exercise target, copies only approved bytes, and atomically updates registry version 2:

   ```sh
   npm run media:approve -- --request private-inputs/<approval-request>.json
   ```

   The command writes approved source assets under `content/exercise-media-assets/<routine-id>/`; it never writes them directly under `public/`.

Use `replaceTargets` only for exact existing targets such as `"1-2"`; every named replacement must also appear in `images`. Do not edit `content/exercise-media.json` or `content/exercise-media-assets/` manually.

`npm run content:validate` fails closed for wrong routine or exercise targets, duplicates, escaped paths, unsupported file types, missing assets, or changed bytes. `npm run catalog:build` then recreates `public/media/exercises/` from only approved hash-matching source assets. The public catalog contains the derived image path and accessible text only. That public directory is generated and ignored by Git; never edit it directly.

Replacing, recapturing, cropping, or optimizing a still changes its bytes and SHA-256. Treat the replacement as a new exact-file approval and update the registry only after Hui approves it.

## 10. Verify generated output

```sh
npm run content:validate
npm run catalog:build
npm run build
```

`public/data/catalog.json` is generated and ignored. Unchanged published inputs must produce byte-identical catalog output. Feature-ready and content-launch-ready remain separate milestones; neither authorizes deployment.

## 11. Resume and report the orchestrated workflow

Existing exact hash-bound artifacts are resumed without rewriting them. Derive the next stage from the source registry, authorized private input, imported draft, accepted review record, published routine, private candidate manifest, and approved-media registry. Do not create a second workflow-state file. A conflicting identity, hash, lifecycle state, or destination blocks the run; do not add a broad replacement flag to continue.

The orchestrator returns one truthful terminal state:

* `COMPLETE`: the routine and one exact approved image for every exercise are present; content validation, stable catalog generation, production build, unit and integration coverage, E2E, and desktop/mobile QA all pass.
* `PARTIAL`: a valid local boundary exists, such as a promoted routine awaiting frame permission, candidate inspection, exact-file approval, or remaining exercise media.
* `BLOCKED`: source/evidence, Qwen, validation, collision, permission, browser, or environment failure prevents the next stage.

Every report names the last completed stage, artifact paths, verification evidence, and one concrete next requirement. An explicit publication request authorizes the E2E verification for that local content operation. Commit, push, pull request, merge, and deployment remain separately authorized actions.
