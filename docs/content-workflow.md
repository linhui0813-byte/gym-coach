# Content workflow

Published routines pass four separate boundaries: authorized source input, deterministic validation, Qwen evidence review, and deterministic promotion. None substitutes for another. The agent never writes files and never has publication authority.

## 1. Register source authorization
Hui's explicit instruction to publish one exact source is sufficient for this registry decision. Record the canonical identity, `status: approved`, Hui, the date, and an opaque evidence reference. No `approvalBasis` field is required. Extraction or Qwen review alone does not supply this instruction.


Add the canonical YouTube identity and non-secret approval metadata to `content/sources.json`. Keep contracts, messages, transcripts, and other sensitive evidence outside the repository; store only an opaque evidence reference.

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

## 8. Verify generated output

```sh
npm run content:validate
npm run catalog:build
npm run build
```

`public/data/catalog.json` is generated and ignored. Unchanged published inputs must produce byte-identical catalog output. Feature-ready and content-launch-ready remain separate milestones; neither authorizes deployment.
