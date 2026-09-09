import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import { captureTimestampMatchesEvidence } from "./capture-evidence.mjs";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MIN_LUMA_MEAN = 5;
const MIN_LUMA_STANDARD_DEVIATION = 5;
const DEFAULT_TIMEOUT_MS = 30000;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function playerError(target, code) {
  return new Error(`EXERCISE_MEDIA_PLAYER_${code}: ${target.target}`);
}

function validateTarget(target) {
  if (
    !target ||
    typeof target.target !== "string" ||
    !VIDEO_ID.test(target.videoId) ||
    !Number.isInteger(target.requestedSeconds) ||
    !Number.isInteger(target.evidenceStartSeconds) ||
    !captureTimestampMatchesEvidence(target.requestedSeconds, target.evidenceStartSeconds, target.evidenceEndSeconds) ||
    !Number.isInteger(target.expectedWidth) ||
    !Number.isInteger(target.expectedHeight)
  ) {
    throw new Error("EXERCISE_MEDIA_PLAYER_TARGET_INVALID");
  }
}

function validateLoopbackUrl(pageUrl) {
  let parsed;
  try {
    parsed = new URL(pageUrl);
  } catch {
    throw new Error("EXERCISE_MEDIA_PLAYER_URL_INVALID");
  }
  if (
    parsed.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(parsed.hostname) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("EXERCISE_MEDIA_PLAYER_URL_INVALID");
  }
  return parsed;
}

async function analyzePng(context, pngBytes) {
  const analysisPage = await context.newPage();
  try {
    const dataUrl = `data:image/png;base64,${pngBytes.toString("base64")}`;
    await analysisPage.setContent(`<img id="image" alt="" src="${dataUrl}">`);
    await analysisPage.locator("#image").evaluate((image) => image.decode());
    return await analysisPage.locator("#image").evaluate((image) => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const drawing = canvas.getContext("2d", { willReadFrequently: true });
      drawing.drawImage(image, 0, 0);
      const pixels = drawing.getImageData(0, 0, canvas.width, canvas.height).data;
      let sum = 0;
      let squaredSum = 0;
      const count = pixels.length / 4;
      for (let index = 0; index < pixels.length; index += 4) {
        const luma = (0.2126 * pixels[index]) +
          (0.7152 * pixels[index + 1]) +
          (0.0722 * pixels[index + 2]);
        sum += luma;
        squaredSum += luma * luma;
      }
      const mean = sum / count;
      return {
        width: canvas.width,
        height: canvas.height,
        lumaMean: mean,
        lumaStandardDeviation: Math.sqrt(Math.max(0, (squaredSum / count) - (mean * mean)))
      };
    });
  } finally {
    await analysisPage.close();
  }
}

// Kept separate from official-host discovery so local fixtures can exercise the
// same obstruction checks without impersonating a YouTube embed.
export async function assertPlayerUnobscured(playerFrame, target, { allowCover = false } = {}) {
  const bodyText = await playerFrame.locator("body").innerText({ timeout: 2000 });
  if (/video unavailable|an error occurred|sign in to confirm|before you continue|consent/i.test(bodyText)) {
    throw playerError(target, "BLOCKED_STATE");
  }
  const obstructions = [
    [".ytp-ad-player-overlay", "AD_ACTIVE"],
    [".ytp-ad-skip-button-container", "AD_ACTIVE"],
    [".ytp-ad-text", "AD_ACTIVE"],
    ...(!allowCover ? [
      [".ytp-cued-thumbnail-overlay", "COVER_OVERLAY"],
      [".ytp-large-play-button", "COVER_OVERLAY"],
      [".ytmCuedOverlay", "COVER_OVERLAY"],
      [".ytmCuedOverlayPlayButtonIcon", "COVER_OVERLAY"]
    ] : [])
  ];
  for (const [selector, code] of obstructions) {
    const matches = playerFrame.locator(selector);
    for (let index = 0; index < await matches.count(); index += 1) {
      const match = matches.nth(index);
      if (!(await match.isVisible())) continue;
      // Browser visibility includes transparent elements. A fully transparent
      // cover (or ancestor) does not obscure the frame.
      const painted = await match.evaluate(element => {
        for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
          if (Number(getComputedStyle(ancestor).opacity) === 0) return false;
        }
        return true;
      });
      if (painted) throw playerError(target, code);
    }
  }
}

// Official host discovery and activation retain the authorized live smoke
// boundary; the obstruction checks above run against real local browser fixtures.
/* v8 ignore start */
async function inspectOfficialPlayerFrame(page, target, options) {
  const playerFrame = page.frames().find((frame) => {
    try {
      const hostname = new URL(frame.url()).hostname;
      return hostname === "www.youtube.com" || hostname === "www.youtube-nocookie.com";
    } catch {
      return false;
    }
  });
  if (!playerFrame) throw playerError(target, "FRAME_MISSING");
  await assertPlayerUnobscured(playerFrame, target, options);
  return playerFrame;
}

async function activateOfficialPlayer(playerFrame, target) {
  const activationSelectors = [
    ".ytmCuedOverlayPlayButtonIcon",
    ".ytp-large-play-button"
  ];
  for (const selector of activationSelectors) {
    const activationControl = playerFrame.locator(selector).first();
    if (await activationControl.isVisible().catch(() => false)) {
      await activationControl.click({ timeout: 5000 });
      return;
    }
  }
  const playerSurface = playerFrame.locator(".html5-video-player");
  if (!(await playerSurface.isVisible().catch(() => false))) {
    throw playerError(target, "ACTIVATION_FAILED");
  }
  await playerSurface.click({
    position: { x: target.expectedWidth / 2, y: target.expectedHeight / 2 },
    timeout: 5000,
    force: true
  });
}

/* v8 ignore stop */
export async function readDecodedVideoDimensions(playerFrame, target, timeoutMs = 5000) {
  const video = playerFrame.locator("video.html5-main-video").first();
  try {
    await video.waitFor({ state: "attached", timeout: timeoutMs });
    await playerFrame.waitForFunction(({ width, height }) => {
      const element = document.querySelector("video.html5-main-video");
      return Number.isInteger(element?.videoWidth) &&
        Number.isInteger(element?.videoHeight) &&
        element.videoWidth > 0 && element.videoHeight > 0 &&
        Math.min(width / element.videoWidth, height / element.videoHeight) <= 1;
    }, { width: target.expectedWidth, height: target.expectedHeight }, { timeout: timeoutMs });
    return await video.evaluate((element) => ({
      decodedVideoWidth: element.videoWidth,
      decodedVideoHeight: element.videoHeight
    }));
  } catch {
    const observed = await video.evaluate(element => `${element.videoWidth}x${element.videoHeight}`).catch(() => "unavailable");
    throw new Error(`${playerError(target, "SOURCE_DIMENSIONS_UNAVAILABLE").message} (decoded ${observed}, required ${target.expectedWidth}x${target.expectedHeight})`);
  }
}

export async function prepareNativePlayback(playerFrame, target, timeoutMs = 15000) {
  await playerFrame.locator("video.html5-main-video").first().evaluate(async video => {
    video.muted = true;
    await video.play();
  });
  return readDecodedVideoDimensions(playerFrame, target, timeoutMs);
}

/* v8 ignore start */
async function selectMinimumPlaybackQuality(playerFrame, target) {
  const settingsButton = playerFrame.locator(".player-settings-icon:visible").first();
  let stage = "settings-button";
  try {
    await settingsButton.waitFor({ state: "visible", timeout: 5000 });
    await settingsButton.click({ timeout: 5000 });
    stage = "settings-menu";
    const rootItems = playerFrame.locator("[role='menuitem']:visible");
    await rootItems.first().waitFor({ state: "visible", timeout: 5000 });

    stage = "quality-control";
    let qualityControl = null;
    for (let index = 0; index < await rootItems.count(); index += 1) {
      const item = rootItems.nth(index);
      const value = await item.innerText().catch(() => "");
      if (/\d{3,4}p/i.test(value)) {
        qualityControl = item;
        break;
      }
    }
    if (!qualityControl) throw new Error("quality control unavailable");
    await qualityControl.click({ timeout: 5000 });

    stage = "quality-choice";
    const qualityItems = playerFrame.locator("[role='menuitem']:visible");
    await qualityItems.first().waitFor({ state: "visible", timeout: 5000 });
    const choices = [];
    for (let index = 0; index < await qualityItems.count(); index += 1) {
      const item = qualityItems.nth(index);
      const label = await item.innerText().catch(() => "");
      const match = /\b(\d{3,4})p\b/i.exec(label);
      if (match && !/premium/i.test(label)) {
        choices.push({ item, height: Number(match[1]) });
      }
    }
    choices.sort((left, right) => left.height - right.height);
    const selected = choices.find(({ height }) => height >= target.expectedHeight);
    if (!selected) throw new Error("1080p option unavailable");
    await selected.item.click({ timeout: 5000 });
  } catch {
    throw playerError(
      target,
      `NATIVE_QUALITY_UNAVAILABLE_${stage.toUpperCase().replaceAll("-", "_")}`
    );
  }
}
/* v8 ignore stop */

async function waitForController(page, target, timeoutMs) {
  try {
    await page.waitForFunction(() => {
      const controller = window.__exerciseMediaCapture;
      return controller?.status === "ready" || controller?.status === "error";
    }, null, { timeout: timeoutMs });
  } catch (error) {
    if (error.name === "TimeoutError") throw playerError(target, "TIMEOUT");
    throw error;
  }
  const controller = await page.evaluate(() => ({
    status: window.__exerciseMediaCapture.status,
    error: window.__exerciseMediaCapture.error ?? null
  }));
  if (controller.status === "error") {
    throw new Error(`EXERCISE_MEDIA_PLAYER_ERROR: ${controller.error ?? "unknown"}`);
  }
}

async function requestControllerCapture(page, target, timeoutMs) {
  let timeoutHandle;
  try {
    return await Promise.race([
      page.evaluate((requestedSeconds) =>
        window.__exerciseMediaCapture.capture(requestedSeconds), target.requestedSeconds),
      new Promise((_, reject) => {
        timeoutHandle = setTimeout(() => reject(playerError(target, "TIMEOUT")), timeoutMs);
      })
    ]);
  } catch (error) {
    const match = /PLAYER_ERROR:([^\n]+)/.exec(error.message);
    if (match) throw new Error(`EXERCISE_MEDIA_PLAYER_ERROR: ${match[1].trim()}`);
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }
}

export async function captureVisiblePlayerFrame({
  pageUrl,
  target,
  headless = false,
  channel = "chrome",
  timeoutMs = DEFAULT_TIMEOUT_MS,
  inspectYouTubeFrame = true
}) {
  validateTarget(target);
  const expectedUrl = validateLoopbackUrl(pageUrl);
  const browser = await chromium.launch({
    headless,
    channel,
    args: ["--autoplay-policy=no-user-gesture-required"]
  });
  try {
    const context = await browser.newContext({
      viewport: {
        width: Math.max(1360, target.expectedWidth + 80),
        height: Math.max(800, target.expectedHeight + 80)
      },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();
    await page.goto(expectedUrl.href, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    await waitForController(page, target, timeoutMs);
    if (page.url() !== expectedUrl.href) throw playerError(target, "UNEXPECTED_NAVIGATION");
    const officialPlayerFrame = inspectYouTubeFrame
      ? await inspectOfficialPlayerFrame(page, target, { allowCover: true })
      : null;

    const player = page.locator("#capture-frame");
    await player.waitFor({ state: "visible", timeout: timeoutMs });
    const box = await player.boundingBox();
    if (!box || box.width !== target.expectedWidth || box.height !== target.expectedHeight) {
      throw playerError(target, "DIMENSIONS_INVALID");
    }
    if (officialPlayerFrame) {
      await activateOfficialPlayer(officialPlayerFrame, target);
    } else {
      await page.mouse.click(box.x + (box.width / 2), box.y + (box.height / 2));
    }
    await page.waitForTimeout(250);

    let controllerResult = await requestControllerCapture(page, target, timeoutMs);
    if (officialPlayerFrame) {
      await selectMinimumPlaybackQuality(officialPlayerFrame, target);
      await prepareNativePlayback(officialPlayerFrame, target);
      controllerResult = await requestControllerCapture(page, target, timeoutMs);
    }
    if (controllerResult?.videoId !== target.videoId) throw playerError(target, "VIDEO_MISMATCH");
    if (
      !captureTimestampMatchesEvidence(controllerResult.reportedSeconds, target.evidenceStartSeconds, target.evidenceEndSeconds)
    ) {
      throw new Error(
        `EXERCISE_MEDIA_PLAYER_TIMESTAMP_OUTSIDE_EVIDENCE: ${target.target} ` +
        `(reported ${controllerResult.reportedSeconds})`
      );
    }
    if (controllerResult.playerState !== "paused") throw playerError(target, "STATE_INVALID");
    const verifiedOfficialPlayerFrame = inspectYouTubeFrame
      ? await inspectOfficialPlayerFrame(page, target)
      : null;
    const decodedVideoDimensions = verifiedOfficialPlayerFrame
      ? await readDecodedVideoDimensions(verifiedOfficialPlayerFrame, target)
      : {};

    // A paused API state can still be hidden behind a cover or an ad. Check the
    // rendered player immediately before capturing, including on later targets.
    await assertPlayerUnobscured(verifiedOfficialPlayerFrame ?? page, target);
    let pngBytes;
    try {
      pngBytes = await player.screenshot({ type: "png", animations: "disabled", timeout: timeoutMs });
    } catch (error) {
      throw new Error(`EXERCISE_MEDIA_PLAYER_SCREENSHOT_FAILED: ${target.target} (${error.message})`, { cause: error });
    }
    const analysis = await analyzePng(context, pngBytes);
    if (
      analysis.width !== target.expectedWidth ||
      analysis.height !== target.expectedHeight
    ) {
      throw playerError(target, "DIMENSIONS_INVALID");
    }
    if (
      analysis.lumaMean < MIN_LUMA_MEAN ||
      analysis.lumaStandardDeviation < MIN_LUMA_STANDARD_DEVIATION
    ) {
      throw playerError(target, "FRAME_BLANK");
    }
    return {
      pngBytes,
      sha256: sha256(pngBytes),
      videoId: controllerResult.videoId,
      reportedSeconds: controllerResult.reportedSeconds,
      playerState: controllerResult.playerState,
      ...decodedVideoDimensions,
      ...analysis
    };
  } finally {
    await browser.close();
  }
}

export async function seekAndPausePlayer(player, seconds, { waitUntil, sleep }) {
  player.playVideo();
  await waitUntil(() => player.getDuration() >= seconds, 12000);
  player.seekTo(seconds, true);
  player.playVideo();
  await waitUntil(() => player.getCurrentTime() >= seconds, 20000);
  player.playVideo();
  await waitUntil(() => player.getPlayerState() === 1, 12000);
  player.pauseVideo();
  await waitUntil(() => player.getPlayerState() === 2, 5000);
  await sleep(300);
  return {
    videoId: player.getVideoData().video_id,
    reportedSeconds: player.getCurrentTime(),
    playerState: player.getPlayerState() === 2 ? "paused" : "other"
  };
}

// The live YouTube harness is the documented manual smoke boundary; stable tests cover the
// Playwright screenshot, controller, identity, timing, dimensions, and pixel-analysis adapter.
/* v8 ignore start */
function harnessHtml(videoId, width, height) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Exercise media capture</title>
  <style>
    html, body { margin: 0; background: #fff; }
    #capture-frame { width: ${width}px; height: ${height}px; overflow: hidden; }
    #player { width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="capture-frame"><div id="player"></div></div>
  <script>
    (() => {
      let player = null;
      const state = { status: "loading", error: null };
      const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
      const seekAndPausePlayer = ${seekAndPausePlayer.toString()};
      async function waitUntil(predicate, timeoutMs) {
        const started = Date.now();
        while (!predicate()) {
          if (state.status === "error") throw new Error("PLAYER_ERROR:" + (state.error || "unknown"));
          if (Date.now() - started >= timeoutMs) {
            throw new Error("PLAYER_TIMEOUT:" + player.getCurrentTime() + ":" + player.getPlayerState());
          }
          await sleep(100);
        }
      }
      window.__exerciseMediaCapture = {
        get status() { return state.status; },
        get error() { return state.error; },
        async capture(seconds) {
          if (state.status !== "ready" || !player) throw new Error("PLAYER_NOT_READY");
          return seekAndPausePlayer(player, seconds, { waitUntil, sleep });
        }
      };
      window.onYouTubeIframeAPIReady = () => {
        player = new YT.Player("player", {
          width: ${JSON.stringify(String(width))},
          height: ${JSON.stringify(String(height))},
          videoId: ${JSON.stringify(videoId)},
          playerVars: {
            controls: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin
          },
          events: {
            onReady: () => { state.status = "ready"; },
            onError: (event) => {
              state.error = String(event.data);
              state.status = "error";
            }
          }
        });
      };
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    })();
  </script>
</body>
</html>`;
}

async function startYouTubeHarness(target) {
  if (!VIDEO_ID.test(target.videoId)) throw new Error("EXERCISE_MEDIA_PLAYER_VIDEO_INVALID");
  const html = harnessHtml(target.videoId, target.expectedWidth, target.expectedHeight);
  const server = createServer((request, response) => {
    if (request.url === "/favicon.ico") {
      response.writeHead(204);
      response.end();
      return;
    }
    if (request.url !== "/") {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(html);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}/`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    })
  };
}

export async function captureYouTubePlayerFrame(target) {
  validateTarget(target);
  const harness = await startYouTubeHarness(target);
  try {
    return await captureVisiblePlayerFrame({ pageUrl: harness.url, target });
  } finally {
    await harness.close();
  }
}
/* v8 ignore stop */
