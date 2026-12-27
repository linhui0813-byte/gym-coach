# Architecture Decision Records

This directory records why architecturally significant Gym Coach decisions were made. It uses a project-tailored version of the [MADR 4.0.0 minimal template](https://github.com/adr/madr/tree/4.0.0/template): the minimal decision sections plus lifecycle metadata and an optional confirmation section.

## Documentation boundaries

* Work items define scope and delivery order.
* `README.md` and workflow documents explain current operation.
* Decision records explain why a significant choice was made and which alternatives were rejected.
* Tests and commands confirm machine-checkable invariants.

## ADR triggers

Create a proposed ADR when a choice:

* Changes runtime architecture or a cross-component interface.
* Changes the reviewed source of truth, public data contract, or catalog-generation boundary.
* Changes AI authority, human-review requirements, or publication authority.
* Changes external-source trust, CSP, embed, or credential boundaries.
* Adds a dependency that changes runtime behavior, hosting, the content trust model, or coupling across components.
* Is costly to reverse or has alternatives likely to be reconsidered.

Use code, tests, commits, or operational documentation for styling, routine refactors, ordinary bug fixes, test organization, and minor field changes that do not cross a trigger.

## Lifecycle

1. Copy `adr-template.md` to the next `NNNN-short-title.md` filename.
2. Set status to `proposed`, name the decision maker, and record real alternatives and consequences.
3. Ask Hui to review the complete diff. AI may draft a proposal but cannot accept or reject it.
4. Set the result to `accepted` or `rejected` only after Hui decides.
5. Keep an accepted or rejected body unchanged. When the decision changes, create a replacement ADR and mark the old record `superseded` with a link.
6. Use `deprecated` when a decision is intentionally retired without a replacement.

Allowed lifecycle values are `proposed`, `accepted`, `rejected`, `deprecated`, and `superseded`.

For an existing decision, use the minimal sections, state `Ratified retrospectively` in the context, and avoid inventing historical alternatives or arguments. Confirmation is optional and applies only to machine-checkable invariants; prefer stable commands or test names over line-number links.

Keep at most three proposed ADRs awaiting review. Do not store transcripts, credentials, private authorization evidence, or other sensitive source material in an ADR.

## Android working drafts

These drafts are not accepted or added to the review queue. Confirm numbering
once there is room. Only Hui may change a decision's status.

- [0033 — Deliver the Android exercise catalog and illustrations independently of the APK](../../android/decisions/0033-independent-catalog.draft.md)
- [0034 — Use one signed Android update feed from build 8](../../android/decisions/0034-v2-only-updates.draft.md)
- [0035 — Bind the bilateral leg press display to the existing Android workout ID](../../android/decisions/0035-leg-press-display.draft.md)
- [0036 — Add one Android-only pulldown to the pinned published snapshot](../../android/decisions/0036-scissor-pulldown.draft.md)
- [0037 — Extend the pinned Android snapshot with one standalone Hammer Strength Row](../../android/decisions/0037-hammer-row.draft.md)
- [0038 — Build and verify the native app independently of the retired browser client](../../android/decisions/0038-android-only-source.draft.md)
- [0039 — Separate software, illustration and brand rights](../../android/decisions/0039-license-code-and-drawings.draft.md)

## Decision index

[Original records 0000–0032 and their supporting material](https://github.com/linhui0813-byte/gym-coach/blob/c2fbc08d951313cea7b2f3dd340ef0e317bccc88/docs/decisions/README.md)
are preserved in Git at the pinned baseline, not duplicated in this source tree.
The archive is historical, not the Android build guide. The open proposals
0005, 0026 and 0027 still occupy the three review slots. No decision has changed
status. The [illustration registry decision](https://github.com/linhui0813-byte/gym-coach/blob/c2fbc08d951313cea7b2f3dd340ef0e317bccc88/docs/decisions/0032-add-approved-exercise-illustrations.md)
explains the original stable IDs and approval boundaries.

Read the archived index locally with `git show c2fbc08:docs/decisions/README.md`.
