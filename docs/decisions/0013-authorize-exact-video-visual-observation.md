---
status: superseded
date: 2026-08-24
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
superseded-by: 0014-complete-publish-routine-under-standing-delegation.md
---

# Authorize one exact-video visual observation as private evidence

## Context and Problem Statement

An official transcript can omit exercise names, order, prescriptions, and other facts that appear only in the video. The current publication workflow stops with `NEEDS_TRANSCRIPT` even when Hui wants cto to inspect the exact video directly. The project needs a bounded authority for visual observation that can produce private timestamped evidence without turning publication approval into general browsing, media-download, or frame-publication permission.

## Considered Options

* Keep `NEEDS_TRANSCRIPT` as the final boundary whenever the official transcript omits visual facts
* Let an explicit exact-video instruction authorize one bounded Ego Browser observation run
* Make every publication request automatically authorize video observation

## Decision Outcome

Chosen option: "Let an explicit exact-video instruction authorize one bounded Ego Browser observation run", because it can recover visually stated workout facts while keeping source identity, run count, evidence storage, and downstream review explicit.

Hui explicitly authorizes visual observation of one exact video by naming its canonical YouTube URL or validated 11-character video ID. This authorizes cto to use one bounded Ego Browser observation run and play the exact video from start to finish. The run may pause or replay a segment within the same session to record a visible exercise identity, order, prescription, or movement cue, but it must verify that the page remains on the authorized video.

The observation produces one private file at `private-inputs/<video-id>--manual-observation.md`. It records the canonical URL and video ID, `cto through Ego Browser` as the observer, an opaque authorization reference, the observation date, start-to-finish coverage, and timestamped factual notes. Transient rendered frames may be inspected only inside the authorized task space and must not be exported into repository or private evidence. The notes are untrusted `manual_observation` evidence; they do not approve the source, create a draft, satisfy Qwen, or publish a routine by themselves.

This permission does not authorize another source, a second observation run, video or audio download, retained screenshots, frame reuse, or publication. A failed or incomplete run remains blocked until Hui supplies a new exact instruction. Qwen evidence review remains required, and deterministic import, review acceptance, source approval, and promotion retain their existing authority.

### Consequences

* Good, because visually presented workout structure can become timestamped private evidence when the official transcript is incomplete.
* Good, because the exact source, observer, run count, and downstream gates remain explicit and auditable.
* Good, because observation notes remain ignored and excluded from production builds.
* Bad, because an agent-authored observation can misidentify a movement that Qwen cannot independently compare with the source video.
* Bad, because long videos require foreground browser time and may still end without publishable evidence.
* Bad, because a new observation after failure requires another explicit instruction from Hui.

## Confirmation

`tests/integration/publish-routine-skill.test.js`, `tests/integration/agent-contract.test.js`, and `tests/integration/decision-records.test.js` verify the exact-source, one-run, private-evidence, and unchanged-publication boundaries.

## More Information

* [Content workflow](../content-workflow.md)
* [Official transcript collection proposal](0005-capture-official-youtube-transcripts-with-ego-browser.md)
* [Qwen evidence review decision](0006-use-qwen-evidence-review-for-routines.md)
