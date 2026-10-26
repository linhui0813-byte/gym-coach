# Observation capture preflight and browser QA

Use this procedure within the existing authorized Ego Browser task space. A screenshot transport problem is an operational failure; it does not establish missing workout evidence or permit another observation session. Follow the installed `ego-browser` skill for control and access failures.

## Before playback and at each paused observation checkpoint

1. Confirm current desktop access and agent control. Resolve the Page with `page.info()` before using its `targetId`. If host policy denies browser access, report that specific access requirement; keep the same task space and preserve the paused position.
2. Pause the exact authorized video and record its actual `currentTime`. Bring its player into view. Run `captureTransientFrame` from `scripts/lib/ego-transient-capture.mjs` with `pausedYouTubeCheckpoint`. Do this before the first playback and use the same helper for later transient frames.
3. The helper checks the exact page and source, paused position, readiness and visible player. It restores only the existing agent-owned minimized window, waits for the reported state to change, and brings the Page forward. Capture uses the current viewport without a stored clip rectangle.
4. A screenshot timeout, minimized-window capture error or missing frame permits one alternate-surface request, with a fresh window/viewport/checkpoint check. Each request has a five-second deadline. Two failed requests exhaust that checkpoint; report both errors and the preserved source/position. Do not invoke again to reset this limit.
5. Return a frame only after the source, control and paused checkpoint pass again. Inspect the returned transient frame, then continue forward in the same observation session. Write only factual notes and sanitized diagnostic metadata to the existing journal; retain no observation screenshots.

The helper never plays, seeks, reloads, navigates, creates or closes task spaces, downloads media, or writes files. A changed checkpoint, lost control, inaccessible browser, incomplete evidence after this bounded preflight, or exhausted pair still stops. These capture requests do not reset extraction/review budgets or spend reviewed-media capture invocations. Preview/final-site QA retains its existing single task-space replacement rule; this observation procedure does not expand it.

Within `ego-browser nodejs`, pass the current checkout's absolute helper file URL and the existing task/Page handles to this function:

```js
async function inspectExistingPausedVideo(task, page, videoId, seconds, helperFileUrl) {
  const { captureTransientFrame, pausedYouTubeCheckpoint } = await import(helperFileUrl);
  const frame = await captureTransientFrame({
    task, page,
    verify: pausedYouTubeCheckpoint(page, videoId, seconds)
  });
  console.log(JSON.stringify(frame.diagnostics));
  return frame.data;
}
```

Forward the returned JPEG data to the tool's image output for transient inspection. Keep it out of filesystem writes and diagnostic JSON. The helper result is capture readiness evidence, not a completed observation or publication approval.

## Later visual QA

* Reset search and group filters explicitly after navigation; do not assume component state survived a source-routine link.
* Reapply the 390 CSS-pixel override in each Ego `nodejs` invocation that checks mobile layout.
* Bring each lazy image into view and await its `decode()` before inspection. Wait for two animation frames before taking a screenshot. Requiring every offscreen lazy image to load first can produce a false timeout.
* If a fixed selection bar intercepts a source link, inspect the current snapshot and bounds. Center-scroll the link, check that `document.elementFromPoint` at its center identifies the link, and use the normal click. Do not force clicks through the overlay.
* Capture sanitized console-event method, message and source URL when an error first occurs. A later clean repeat does not explain or erase the first event.

Run `npm exec vitest -- run tests/unit/ego-transient-capture.test.js` for capture bounds and checkpoint guards. Real Ego fixture verification is recorded in the publication diagnostic journal; it uses no workout video.
