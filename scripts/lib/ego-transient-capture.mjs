// Run inside ego-browser nodejs. Frames remain in memory; this module writes no files.
const CAPTURE_TIMEOUT_MS = 5000;
const WINDOW_TIMEOUT_MS = 1000;

function assertControl(task) {
  if (task.ownership !== "agent") throw new Error("CAPTURE_CONTROL_REQUIRED");
}

function recoverable(error) {
  return /CDP request timed out: Page\.captureScreenshot|Cannot capture a screenshot while the window is minimized|CAPTURE_FRAME_MISSING/i
    .test(error?.message ?? "");
}

/** The caller's guard binds the source/paused position or exact QA page. */
export async function captureTransientFrame({ task, page, verify } = {}) {
  if (!task || !page || task.spaceId !== page.spaceId || typeof verify !== "function") {
    throw new Error("CAPTURE_ARGUMENTS_INVALID");
  }
  const diagnostics = { captureAttempts: 0, windowRestored: false, errors: [] };
  let expectedUrl;
  async function checkpoint() {
    assertControl(task);
    // info() resolves the Page handle before targetId is passed to Browser CDP.
    const info = await page.info();
    expectedUrl ??= info.url;
    if (info.url !== expectedUrl) throw new Error("CAPTURE_PAGE_CHANGED");
    await verify();
    assertControl(task);
  }

  async function prepareWindow() {
    const { windowId, bounds } = await task.cdp("Browser.getWindowForTarget",
      { targetId: page.targetId }, { timeout: WINDOW_TIMEOUT_MS });
    if (!bounds?.windowState) throw new Error("CAPTURE_WINDOW_NOT_READY");
    if (bounds.windowState === "minimized") {
      await task.cdp("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } },
        { timeout: WINDOW_TIMEOUT_MS });
      let restored = false;
      for (let poll = 0; poll < 5; poll++) {
        const result = await task.cdp("Browser.getWindowBounds", { windowId }, { timeout: WINDOW_TIMEOUT_MS });
        if (result.bounds?.windowState && result.bounds.windowState !== "minimized") {
          restored = true;
          break;
        }
        if (poll < 4) await page.waitForTimeout(100);
      }
      if (!restored) throw new Error("CAPTURE_WINDOW_NOT_READY");
      diagnostics.windowRestored = true;
    }
    await page.cdp("Page.bringToFront", {}, { timeout: WINDOW_TIMEOUT_MS });
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    await checkpoint();
    await prepareWindow();
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    if (!Number.isFinite(viewport?.width) || !Number.isFinite(viewport?.height) || viewport.width <= 0 || viewport.height <= 0) {
      throw new Error("CAPTURE_VIEWPORT_INVALID");
    }
    diagnostics.viewport = viewport;
    await checkpoint();
    diagnostics.captureAttempts++;
    let frame;
    try {
      // Omitting clip avoids reusing coordinates from before a window resize.
      frame = await page.cdp("Page.captureScreenshot", {
        format: "jpeg", quality: 55, captureBeyondViewport: false, fromSurface: attempt === 0
      }, { timeout: CAPTURE_TIMEOUT_MS });
      if (typeof frame?.data !== "string" || !frame.data) throw new Error("CAPTURE_FRAME_MISSING");
    } catch (error) {
      if (!recoverable(error)) throw error;
      diagnostics.errors.push({ attempt: attempt + 1, message: error.message.slice(0, 240) });
      if (attempt === 0) continue;
      throw Object.assign(new Error("CAPTURE_RETRY_EXHAUSTED"), { diagnostics });
    }
    // A delivered image is unusable if identity, control or playback changed.
    await checkpoint();
    return { data: frame.data, diagnostics };
  }
}

/** Freeze one paused checkpoint; never pause, play, seek, reload or navigate. */
export function pausedYouTubeCheckpoint(page, videoId, pausedSeconds) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !Number.isFinite(pausedSeconds) || pausedSeconds < 0) {
    throw new Error("OBSERVATION_CHECKPOINT_INVALID");
  }
  return async () => {
    const state = await page.evaluate(() => {
      const video = document.querySelector("video.html5-main-video");
      const rect = video?.getBoundingClientRect();
      return { url: location.href, paused: video?.paused, seconds: video?.currentTime,
        readyState: video?.readyState,
        visible: Boolean(rect && rect.width > 0 && rect.height > 0 && rect.bottom > 0 &&
          rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth) };
    });
    let url;
    try { url = new URL(state.url); } catch { throw new Error("OBSERVATION_CHECKPOINT_INVALID"); }
    if (url.protocol !== "https:" || url.hostname !== "www.youtube.com" || url.pathname !== "/watch" ||
      url.username || url.password || url.searchParams.get("v") !== videoId || state.paused !== true ||
      !Number.isFinite(state.seconds) || Math.abs(state.seconds - pausedSeconds) > 0.05 ||
      !Number.isInteger(state.readyState) || state.readyState < 2 || state.visible !== true) {
      throw new Error("OBSERVATION_CHECKPOINT_INVALID");
    }
    return { videoId, pausedSeconds };
  };
}
