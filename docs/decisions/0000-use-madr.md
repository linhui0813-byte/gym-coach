---
status: accepted
date: 2026-08-21
decision-makers: Hui
consulted: Qwen Code through cc-suite; cto
informed: Project contributors and coding agents
---

# Record significant decisions with MADR 4.0.0

## Context and Problem Statement

Gym Coach has architectural choices spanning static delivery, generated data, AI authority, source trust, and human publication review. These choices need durable rationale without duplicating the implementation plan or loading every detail into `AGENTS.md`.

## Considered Options

* Keep rationale only in plans and code
* Maintain one chronological decision-log document
* Keep one MADR record per significant decision

## Decision Outcome

Chosen option: "Keep one MADR record per significant decision", because the minimal template preserves alternatives and consequences while remaining reviewable beside the code.

Use the project-tailored MADR 4.0.0 minimal template in `docs/decisions/`. AI may draft records with status `proposed`; Hui alone accepts or rejects them. Accepted bodies remain historical records and are replaced through explicit supersession.

### Consequences

* Good, because future contributors and agents can find the rationale for cross-cutting constraints.
* Good, because plans, operating documentation, and decision rationale have separate owners.
* Bad, because each significant decision adds review and maintenance work.
* Bad, because over-recording would create stale documentation, so the triggers in `docs/decisions/README.md` must be applied.

## Confirmation

`tests/integration/decision-records.test.js` verifies the durable root instructions, template contract, lifecycle, and bootstrap decision set.

## More Information

* [MADR 4.0.0 templates](https://github.com/adr/madr/tree/4.0.0/template)
* [Gym Coach implementation plan](../../plans/gym-coach-mvp-plan.md)
