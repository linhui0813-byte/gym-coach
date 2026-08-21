---
name: tdd-guardian
description: Use when initializing TDD quality gates in this repository, running or diagnosing test and coverage lanes, planning or implementing a change with red-green-refactor, auditing mutation coverage, reviewing test quality, or resolving a TDD Guardian commit, push, or Stop-hook block in Codex.
---

# Project-local TDD Guardian

This repository keeps TDD Guardian at
`<repo>/.codex/plugins/tdd-guardian-for-codex` so it is available only when
working in this project.

Before taking TDD Guardian actions, read
`<repo>/.codex/plugins/tdd-guardian-for-codex/skills/tdd-guardian/SKILL.md`
completely and follow it. Resolve its `plugin_root` as
`<repo>/.codex/plugins/tdd-guardian-for-codex`; all other paths remain relative
to that installed package or the repository as documented there.
