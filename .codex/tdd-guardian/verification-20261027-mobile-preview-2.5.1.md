# Mobile exercise preview — release 2.5.1

Phone previews now place a larger exercise image above full-width text, with
16-pixel exercise headings. Enlarging an image opens an image-only viewport
against a dark background in portrait and touch landscape. Tapping the image
or surrounding space returns to the selection, preserving order, stored values,
and keyboard focus. The complete image remains visible with `object-fit: contain`.
The viewer label and Close control remain available to assistive technology.
Desktop keeps its existing layout and visible viewer controls.

## Tests and build

TDD Guardian: PASS for the configured push gate, including commit lanes.

* The two new phone tap-return tests failed before implementation while the
  existing 12 selection-preview image tests passed. Both new tests passed after
  the shared viewer handler changed. The 63 targeted image/detail tests passed.
* Final release gate: unit 438, integration 397, Firebase emulators 36, and
  Playwright browser 15; 886 tests passed, none failed or skipped.
* The lane parser returns no Playwright count. The runner output independently
  reports `15 passed`; the gate summary preserves it as `rawRunnerPassed`.
* Weighted coverage is approximate because the reports are Istanbul summaries:
  lines/statements 92.03%, functions 96.92%, branches 87.38%. All thresholds pass.
* Production build, content validation, and `git diff --check` pass. The catalog
  is unchanged: 12 routines, 82 exercises, SHA-256
  `651187e11400a7e3ba9236962442f442c3211f8255832a6aa034c721bf8d2ee7`.
* Gate log and summary: `/private/tmp/gym-coach-release-2.5.1-gates.log` and
  `/private/tmp/gym-coach-release-2.5.1-gate-summary.json`. Mutation remains
  disabled in the existing config; both enforcement switches remain off.

## Approved local browser preview

* Ego Browser verified preview widths of 320, 390, and 477 CSS pixels. Images
  measured 204, 274, and 361 pixels wide with the text on a separate row below.
  At desktop width 1280, the existing horizontal layout and 160-pixel image remain.
* The phone viewer fills the exact 390-by-844 portrait and 844-by-390 landscape
  viewport. No visible title, dialog panel, or horizontal/vertical overflow.
* Real touch dismissal, touch/keyboard ordering, deselection, image identity,
  focus restoration, and unchanged stored selection values passed checks.
* Catalog/detail pages passed desktop and 390-pixel checks. All six detail
  images decoded; no console or page errors were recorded. Screenshots were
  captured and visually inspected.
* Private evidence: `private-inputs/mobile-preview-2.5.1/qa.json` and
  `private-inputs/mobile-preview-2.5.1/image-only-qa.json`.
* Hui approved the interactive result and explicitly requested deployment on
  2026-10-27. User-controlled demo task spaces and servers are preserved.

## Release boundary

This pre-deployment record is included in the release commit. The audited patch
contains only CSS, the shared lightbox handler, its regression tests, version
metadata/changelog, and this verification document. The isolated worktree starts
from production commit `c98eb8e03c259c7c531412b1f0b4927e88a41c4d`; the unrelated
primary checkout is untouched. Post-push commit, Cloudflare, artifact readback,
and live browser receipts belong under ignored
`private-inputs/deployments/2.5.1/` and must pass before completion is reported.
