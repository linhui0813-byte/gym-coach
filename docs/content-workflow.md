# Content workflow

Published routines pass three separate boundaries: authorized source input, deterministic validation, and human review. None substitutes for another. The agent never writes files and never has publication authority.

## 1. Register source authorization

Add the canonical YouTube identity and non-secret approval metadata to `content/sources.json`. Keep contracts, messages, transcripts, and other sensitive evidence outside the repository; store only an opaque evidence reference.

## 2. Place private input locally

Put an authorized caption, transcript, or reviewer-notes file under `private-inputs/`. That directory is ignored by Git and excluded from production assets. `manual_observation` requires timestamped reviewer notes.

## 3. Request a read-only extraction

Ask Codex to delegate to `routine_extractor` with exactly:

```text
Video URL: https://www.youtube.com/watch?v=<video-id>
Authorized input: private-inputs/<authorized-file>
Input type: authorized_caption | authorized_transcript | authorized_notes | manual_observation
```

The response must be one strict JSON envelope. A missing or insufficient input returns `NEEDS_TRANSCRIPT`; it never triggers scraping or a replacement source lookup.

No live extraction, paid run, or automatic retry is authorized by this repository setup. Each live run needs separate approval for its exact source list and run count.

## 4. Import the candidate deterministically

Save only the returned envelope to a temporary local file, then pipe it to the importer:

```sh
npm run draft:import < /path/to/local-envelope.json
```

The importer validates the strict envelope and routine schema, derives `data/drafts/<video-id>--<routine-id>.json`, refuses a collision, and rereads the saved bytes. Use `-- --replace` only after inspecting the exact existing draft pair.

## 5. Review against the source

Hui or a trusted reviewer compares every exercise, order, set, repetition, interval, hold, distance, rest, side, timestamp, title, and channel with the authorized source. Resolve `source_only` and `null` prescriptions, record the difficulty basis, confirm availability, remove unsupported claims, change status to `reviewed`, and fill the review object.

For every exercise cue:

- Compare every non-null exercise cue with the authorized source.
- Confirm it contains only a useful starting position, main movement, or an explicitly supported side change, equipment position, caution, or modification.
- Remove unsupported coaching language, including invented benefits, injury-prevention claims, diagnoses, and personalized advice.
- Use `notes: null` when the source does not support a useful cue, and keep every non-null cue within the schema's 300-character limit.

For the pilot, record `reviewMinutes` and `correctedFieldCount` in `content/catalog-policy.json`. Use measured effort to choose a later batch size and launch target.

## 6. Promote with input-hash verification

Supply both the reviewed draft and the same authorized private input:

```sh
npm run routine:promote -- --input private-inputs/<authorized-file> data/drafts/<video-id>--<routine-id>.json
```

Promotion recomputes the private input SHA-256, verifies source approval and availability, creates only `data/routines/<routine-id>.json`, and rereads the published output. `unknown` and `unavailable` sources are blocked; `embedding_disabled` requires an explicit review acknowledgement.

## 7. Verify generated output

```sh
npm run content:validate
npm run catalog:build
npm run build
```

`public/data/catalog.json` is generated and ignored. Unchanged reviewed inputs must produce byte-identical catalog output. Feature-ready and content-launch-ready remain separate milestones; neither authorizes deployment.
