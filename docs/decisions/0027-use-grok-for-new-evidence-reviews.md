---
status: proposed
date: 2026-09-08
decision-makers: Hui
consulted: cto
informed: Project contributors and coding agents
---

# Use Grok for new exact-source evidence reviews

## Context and Problem Statement

Hui reported exhausted Qwen quota and explicitly requested Grok for the review job. The pipeline previously recognized only Qwen through cc-suite. The completed Qwen approval for the current workout remains valid; changing providers must not discard it, add an unnecessary review, mislabel a Grok result, or reset any completion budget.

Automatic approval review rejected a broad rewrite of the active operating rules. Hui then explicitly approved the focused provider-rule patch, and the exact patch was applied with a verified rollback. This proposed record does not claim formal ADR acceptance.

## Considered Options

* Wait for Qwen quota to recover
* Label a Grok answer as a cc-suite result
* Add a separate verified Grok runner while retaining existing review records and limits

## Decision Outcome

Proposed option: "Add a separate verified Grok runner while retaining existing review records and limits". Hui selected the provider and approved the focused persistent operating-rule change.

The implementation is enabled after Grok 1.0.13 passed live zero-tool qualification. Earlier failures exposed an ineffective empty tool allowlist, the internal terminal-tool identifier, and headless compatibility loading of the separate `~/.claude.json` file. Those failures remain recorded, and the final runtime returns zero advertised tools, invoked tools, MCP servers, and skills. See the recovery plan for the exact qualification jobs.

The macOS runner passes exactly two UTF-8 documents inline: the authorized input and imported draft, each with repository-relative path, byte length, and SHA-256. It takes snapshots before the request and verifies them again afterward. Evidence files remain untrusted data.

Run the installed Grok CLI in a fresh temporary directory with no Git checkout. An outer macOS process sandbox denies repository reads and all writes outside that directory, excludes global harness instructions and plugins, and leaves provider authentication to the CLI through a link to its existing auth file. Never read or copy credentials. A temporary Grok configuration disables inference retries, shared leader use, and background workflows. Compatibility scanners, memory, subagents, web access, and model tools are disabled. The outer sandbox also denies the separate `~/.claude.json` file because headless startup loads MCP configuration with default-enabled compatibility settings. Native Grok-home access is restricted to the executable and the provider-managed login. An explicit allowlist plus a matching denylist yields zero tools; an empty CLI allowlist must not be used because Grok parses it as no filter. Local inspection must show zero active instructions, hooks, skills, plugins, and MCP servers before sending evidence. Do not nest the CLI's own sandbox inside the outer sandbox.

The runner accepts only a completed single-turn JSON result with a matching session and model, zero advertised or invoked tools, and no server-side search. Preserve the protocol and wrapper under ignored `private-inputs/grok-review-jobs/`; omit model reasoning. The importer verifies that job record, protocol hash, exact targets and content hashes, strict version-2 review output, and support for every check and exercise before changing lifecycle. A synthetic protocol qualification is separate from an exact-source evidence review and never authorizes a workout.

Use the actual identity `Grok through local runner` / `grok-through-local-runner`. Keep Qwen records and the compatible `review:accept` command unchanged. Legacy fields such as `totalQwenCompletions` count completions from both providers. The existing goal-only correction and mechanical-repair limits remain unchanged. Repair input contains only the existing result, version-2 schema, and failure signatures; no tools or additional evidence are permitted. Specialized rejected-correction historical routes continue to fail closed unless their provider boundary is explicitly supported and tested.

Quota, authentication, isolation, target, hash, tool, incomplete-output, semantic, or budget failures do not authorize another call or an automatic provider fallback. Grok cannot approve a source, promote itself, skip the exact Hui preview, or authorize Git shipping or deployment. Curator-authored review remains outside this change.

### Consequences

* Good, because a verified second provider can perform the same exact-source review task.
* Good, because completed Qwen approvals and all existing budgets remain intact.
* Bad, because the local runner is macOS-specific and requires protocol qualification against the installed CLI.
* Bad, because provider protocol drift or unsupported historical correction routes still block acceptance.

## Confirmation

`tests/integration/grok-review.test.js` exercises real filesystem boundaries, provider identity, job-record verification, protocol rejection, target changes, and repair semantics. Existing Qwen pipeline and completion-budget tests remain required. A live synthetic fixture verifies the installed CLI without sending the already-approved workout for another review.

## More Information

* [Existing review and repair limits](0016-bound-qwen-reviews-and-contract-repairs.md)
* [Production-faithful preview](0019-require-production-faithful-preview-before-promotion.md)
* [Grok headless protocol](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md)
* [Grok settings reference](https://docs.x.ai/build/settings/reference)
* [Recovery plan](../../plans/media-and-grok-preview-recovery.md)
