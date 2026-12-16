# Back to preview verification

Version: 2.7.0. Scope: local implementation; no Git commit, push or deployment.

## Automated checks

* New behavior started red: seven assertion failures before implementation. Recorded WI-preview with the project-local receipt CLI, then verified SEPARATION-HELD after green. Its contamination warning concerns the 48 pre-existing TDD Guardian plugin changes; the initial Git status showed no workspace implementation changes. Those plugin edits were left untouched.
* Unit: 466 passed. Integration: 408 passed. Firebase emulator: 37 passed using the existing temporary Java 21 runtime. Total: 911. Integration's sandboxed first run could not open local ports; its complete rerun outside the shell sandbox passed. Firebase's first run could not resolve Java; setting JAVA_HOME to the existing runtime resolved it.
* Production build, content validation and git diff --check passed. All three root package version fields are 2.7.0.
* TDD Guardian coverage gate passed: lines/statements 92.39%, functions 97.43%, branches 87.41%. LCOV reports combined; existing enforcement switches remain off. No push lane requested or run separately.

## Ego Browser

One agent-owned TaskSpace: 19, Gym Coach back to preview QA 20261107. Production build served by the immutable local preview server at 127.0.0.1:53069. Isolated sample data only; no production account mutation.

Verified desktop at 1280 CSS pixels and phone at 390 by 844: Back to preview appears beside Delete; controls and long names fit without overflow; button replaces the previous selection, navigates to #exercise-library and opens the native selection modal. Images decoded before preview screenshots. Keyboard reorder, phone touch dragging, Deselect, replacement-card selection, naming, local save and reload passed. The edited record and untouched original coexist after reload. No console errors or exceptions were observed in the monitored event stream.

Images: /tmp/gym-back-preview-desktop.png, /tmp/gym-back-preview-open-desktop.png, /tmp/gym-back-preview-mobile.png, /tmp/gym-back-preview-open-mobile.png.

Clear filters was already disabled in its reset state; a checkbox pointer action was intercepted by its card overlay. Observed each state and used the visible card heading after centered-scroll and elementFromPoint verification; no forced click or alternate browser. Ego Lite reported an available update; no upgrade performed.

The repository's legacy completeTaskSpace helper is unavailable in installed help. Used the documented current task.finish({keep:[]}) in a dedicated final browser operation. Result: closedSpace true, p1 closed, no unmanaged pages retained. Preview server stopped after browser cleanup.
