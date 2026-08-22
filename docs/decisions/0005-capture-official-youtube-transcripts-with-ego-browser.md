---
status: proposed
date: 2026-08-21
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Capture official YouTube transcripts with Ego Browser

## Context and Problem Statement

The read-only routine extractor needs authorized, timestamped source evidence, but many YouTube descriptions do not list a workout and unofficial transcript scrapers weaken provenance. The project needs a repeatable way to collect an official transcript that the user can already see in the YouTube page while keeping private evidence, model interpretation, and publication separate.

## Considered Options

* Download video or audio and transcribe it with another service
* Capture the official transcript shown in the YouTube page through Ego Browser
* Require every reviewer to copy timestamped notes manually

## Decision Outcome

Chosen option: "Capture the official transcript shown in the YouTube page through Ego Browser", because it preserves the on-page source identity and timestamps without downloading media or trusting an unofficial transcript provider.

The collector accepts one validated YouTube URL, uses a user-approved live browser run, verifies that the final page still has the same video ID, and writes one timestamped evidence packet under ignored `private-inputs/`. It writes nothing when an official visible transcript is unavailable. The packet remains untrusted input: it does not approve a source, create a routine draft, or publish content.

### Consequences

* Good, because the evidence path is repeatable and tied to the exact visible YouTube source.
* Good, because private transcript evidence remains outside Git and production builds.
* Good, because no video, audio, screenshot, or unofficial caption service is required.
* Bad, because YouTube page structure can change and break the browser collector.
* Bad, because a transcript can misname exercises or omit visual details, so fail-closed Qwen evidence review remains required.
* Bad, because videos without a visible transcript still require authorized manual observation.

## Confirmation

`tests/unit/youtube-collector.test.js` verifies URL, identity, timestamp, and no-guess behavior. `tests/integration/youtube-collector.test.js` verifies private-only writes, collision handling, and the no-transcript boundary. `tests/integration/agent-contract.test.js` verifies the documented authority boundary.

## More Information

* [Content workflow](../content-workflow.md)
* [Read-only extraction decision](0003-keep-fitness-extraction-read-only.md)
* [Source and embed security decision](0004-enforce-source-and-embed-security-boundaries.md)
* [Qwen evidence review decision](0006-use-qwen-evidence-review-for-routines.md)
