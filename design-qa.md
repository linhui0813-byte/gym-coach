# Design QA: Routine card video cover

## Comparison target

- Source visual truth path: `/var/folders/47/953bx17x4m9g3nsxkv44d8t40000gn/T/codex-clipboard-w6vZJr.png`
- Implementation URL: `http://127.0.0.1:5175/`
- Implementation screenshot path: unavailable because no supported in-app browser is connected
- Intended viewport: 1330 by 900 CSS pixels for desktop; 390 by 844 CSS pixels for mobile
- Source pixel dimensions: 1330 by 384
- Implementation pixel dimensions: unavailable
- Density normalization: not performed; no implementation screenshot was available
- State: published catalog with one routine and no active search or filters

## Evidence

- Full-view comparison evidence: blocked. The source screenshot was opened and inspected, but the local implementation could not be captured in the required browser surface.
- Focused region comparison evidence: blocked for the same reason. The routine card cover, text body, and CTA could not be placed beside the source in one comparison input.
- Primary interactions tested: unit DOM tests cover the image failure fallback and action preservation; browser interaction was not run.
- Console errors checked: no, because no browser tab could be opened.

## Findings

- [P1] Browser-rendered visual evidence is missing.
  - Location: routine catalog card at desktop and mobile widths.
  - Evidence: the source visual exists, but the in-app browser reports no available browser instances and produced no implementation screenshot.
  - Impact: responsive position, live thumbnail delivery, text wrapping, spacing, and CTA navigation cannot be visually approved.
  - Fix: obtain Hui's permission to use the standalone Playwright test browser, capture desktop and mobile states, exercise the CTA and search, check console errors, and compare the capture beside the source.

## Required fidelity surfaces

- Fonts and typography: not visually verified.
- Spacing and layout rhythm: not visually verified.
- Colors and visual tokens: existing tokens were preserved in code, but not visually verified.
- Image quality and asset fidelity: the real source-video thumbnail URL is implemented without local transformation, but live image quality was not visually verified.
- Copy and content: unit DOM tests confirm the source title context and card text remain present; visual wrapping was not verified.

## Comparison history

- Iteration 1: blocked before comparison. No visual fixes were made from QA evidence because the implementation capture could not be produced.

## Implementation checklist

- Capture desktop and mobile implementation screenshots in an approved browser.
- Verify thumbnail delivery, full-image containment, spacing, typography, colors, and copy.
- Exercise View routine and deterministic search, then check browser console errors.
- Build a same-input source-versus-implementation comparison and resolve any P0/P1/P2 findings.

final result: blocked
