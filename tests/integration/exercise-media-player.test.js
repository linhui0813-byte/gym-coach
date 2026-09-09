import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { chromium } from "@playwright/test";
import {
  captureVisiblePlayerFrame,
  seekAndPausePlayer,
  readDecodedVideoDimensions,
  prepareNativePlayback,
  assertPlayerUnobscured
} from "../../scripts/lib/exercise-media-player.mjs";
import { captureExerciseMediaCandidates } from "../../scripts/lib/exercise-media-capture.mjs";
import { routineFixture } from "../helpers/routine-fixtures.js";

const VIDEO_ID = "a1B2c3D4e5F";
const servers = [];

function fixtureHtml({
  background = "linear-gradient(135deg, #0a1f44 0 25%, #f2c14e 25% 50%, #4f772d 50% 75%, #d62828 75%)",
  status = "ready",
  videoId = VIDEO_ID,
  reportedSeconds = 20,
  playerState = "paused",
  error = null,
  overlayHtml = "",
  overlayAfterCapture = false,
  clearOverlayOnClick = false,
  hideAfterCapture = false
} = {}) {
  const controller = error
    ? `{ status: "error", error: ${JSON.stringify(error)} }`
    : status === "loading"
      ? `{ status: "loading" }`
      : `{
          status: "ready",
          async capture() {
            if (${overlayAfterCapture}) document.querySelector("#fixture-overlay").hidden = false;
            if (${hideAfterCapture}) document.querySelector("#capture-frame").style.visibility = "hidden";
            return {
              videoId: ${JSON.stringify(videoId)},
              reportedSeconds: ${JSON.stringify(reportedSeconds)},
              playerState: ${JSON.stringify(playerState)}
            };
          }
        }`;
  return `<!doctype html>
    <html><head><style>
      html, body { margin: 0; background: #fff; }
      #capture-frame { width: 640px; height: 360px; background: ${background}; }
    </style></head><body>
      <div id="capture-frame" aria-label="fixture player">
        <div id="fixture-overlay" ${overlayAfterCapture ? "hidden" : ""}>${overlayHtml}</div>
      </div>
      <script>
        window.__exerciseMediaGesture = false;
        document.querySelector("#capture-frame").addEventListener("click", () => {
          window.__exerciseMediaGesture = true;
          if (${clearOverlayOnClick}) document.querySelector("#fixture-overlay").hidden = true;
        });
        window.__exerciseMediaCapture = ${controller};
        if (window.__exerciseMediaCapture.capture) {
          const capture = window.__exerciseMediaCapture.capture.bind(window.__exerciseMediaCapture);
          window.__exerciseMediaCapture.capture = (...args) => {
            if (!window.__exerciseMediaGesture) throw new Error("GESTURE_MISSING");
            return capture(...args);
          };
        }
      </script>
    </body></html>`;
}

async function serveFixture(options) {
  const html = fixtureHtml(options);
  const server = createServer((request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    response.end(html);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  const address = server.address();
  return `http://127.0.0.1:${address.port}/`;
}

function target(overrides = {}) {
  return {
    target: "1-1",
    videoId: VIDEO_ID,
    requestedSeconds: 20,
    evidenceStartSeconds: 10,
    evidenceEndSeconds: 30,
    expectedWidth: 640,
    expectedHeight: 360,
    ...overrides
  };
}

async function captureFixture(options = {}, captureOptions = {}) {
  return captureVisiblePlayerFrame({
    pageUrl: await serveFixture(options),
    target: target(),
    headless: true,
    inspectYouTubeFrame: false,
    timeoutMs: 1500,
    ...captureOptions
  });
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
});

describe("isolated exercise-media player capture", () => {
  it("starts playback to buffer a seek before pausing the requested frame", async () => {
    const calls = [];
    let currentTime = 0;
    let state = 5;
    const player = {
      seekTo(seconds, allowSeekAhead) {
        calls.push(["seekTo", seconds, allowSeekAhead]);
      },
      loadVideoById(options) {
        calls.push(["loadVideoById", options]);
      },
      playVideo() {
        calls.push(["playVideo"]);
        currentTime = 20;
        state = 1;
      },
      pauseVideo() {
        calls.push(["pauseVideo"]);
        state = 2;
      },
      getCurrentTime: () => currentTime,
      getPlayerState: () => state,
      getDuration: () => 1800,
      getVideoData: () => ({ video_id: VIDEO_ID })
    };

    const result = await seekAndPausePlayer(player, 20, {
      waitUntil: async (predicate) => expect(predicate()).toBe(true),
      sleep: async () => {}
    });

    expect(calls).toEqual([
      ["playVideo"],
      ["seekTo", 20, true],
      ["playVideo"],
      ["playVideo"],
      ["pauseVideo"]
    ]);
    expect(result).toEqual({
      videoId: VIDEO_ID,
      reportedSeconds: 20,
      playerState: "paused"
    });
  });

  it("keeps the selected native quality when seeking the already-loaded video", async () => {
    let quality = "hd1080";
    let currentTime = 0;
    let state = 2;
    const player = {
      loadVideoById() { quality = "small"; },
      seekTo(seconds) { currentTime = seconds; },
      playVideo() { state = 1; },
      pauseVideo() { state = 2; },
      getCurrentTime: () => currentTime,
      getPlayerState: () => state,
      getDuration: () => 1800,
      getVideoData: () => ({ video_id: VIDEO_ID })
    };
    const frame = await seekAndPausePlayer(player, 20, {
      waitUntil: async (predicate) => expect(predicate()).toBe(true), sleep: async () => {}
    });
    expect({ quality, ...frame }).toEqual({ quality: "hd1080", videoId: VIDEO_ID, reportedSeconds: 20, playerState: "paused" });
  });

  it("captures and measures a real local-player screenshot", async () => {
    const frame = await captureFixture();

    expect(frame.pngBytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    expect(frame).toMatchObject({
      videoId: VIDEO_ID,
      reportedSeconds: 20,
      playerState: "paused",
      width: 640,
      height: 360
    });
    expect(frame.lumaMean).toBeGreaterThan(5);
    expect(frame.lumaStandardDeviation).toBeGreaterThan(5);
    expect(frame.sha256).toBe(createHash("sha256").update(frame.pngBytes).digest("hex"));
  }, 15000);

  it.each([
    ['<button class="ytp-large-play-button">Play</button>', "COVER_OVERLAY"],
    ['<div class="ytp-cued-thumbnail-overlay">Cover</div>', "COVER_OVERLAY"],
    ['<div class="ytmCuedOverlay"><button class="ytmCuedOverlayPlayButtonIcon">Play</button></div>', "COVER_OVERLAY"],
    ['<div class="ytp-ad-player-overlay">Advertisement</div>', "AD_ACTIVE"],
    ['<div>Sign in to confirm your age</div>', "BLOCKED_STATE"],
    ['<div>Video unavailable</div>', "BLOCKED_STATE"]
  ])("rejects a visible obstruction before taking a screenshot %#", async (overlayHtml, code) => {
    await expect(captureFixture({ overlayHtml })).rejects.toThrow(`EXERCISE_MEDIA_PLAYER_${code}: 1-1`);
  });

  it("rechecks overlays after seeking even when the controller reports a paused frame", async () => {
    await expect(captureFixture({ overlayHtml: '<button class="ytp-large-play-button">Play</button>', overlayAfterCapture: true }))
      .rejects.toThrow("EXERCISE_MEDIA_PLAYER_COVER_OVERLAY: 1-1");
  });

  it("accepts a frame after the activation gesture hides its cover", async () => {
    const frame = await captureFixture({
      overlayHtml: '<button class="ytp-large-play-button">Play</button>', clearOverlayOnClick: true
    });
    expect(frame).toMatchObject({ playerState: "paused", reportedSeconds: 20, width: 640, height: 360 });
    expect(frame.lumaStandardDeviation).toBeGreaterThan(5);
  });

  it("accepts invisible overlays, including an overlay with a transparent ancestor", async () => {
    const frame = await captureFixture({ overlayHtml:
      '<div style="opacity: 0"><button class="ytp-large-play-button">Play</button></div>' +
      '<div class="ytp-cued-thumbnail-overlay" style="display: none">Cover</div>'
    });
    expect(frame).toMatchObject({ playerState: "paused", width: 640, height: 360 });
    expect(frame.lumaStandardDeviation).toBeGreaterThan(5);
  });

  it("allows a cover only before activation while still rejecting ads", async () => {
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent('<button class="ytp-large-play-button">Play</button>');
      await expect(assertPlayerUnobscured(page, target(), { allowCover: true })).resolves.toBeUndefined();
      await expect(assertPlayerUnobscured(page, target())).rejects.toThrow("COVER_OVERLAY");
      await page.setContent('<div class="ytp-ad-text">Advertisement</div>');
      await expect(assertPlayerUnobscured(page, target(), { allowCover: true })).rejects.toThrow("AD_ACTIVE");
    } finally {
      await browser.close();
    }
  });

  it("bounds and identifies a screenshot transport failure after player readiness", async () => {
    await expect(captureFixture({ hideAfterCapture: true }, { timeoutMs: 500 }))
      .rejects.toThrow("EXERCISE_MEDIA_PLAYER_SCREENSHOT_FAILED: 1-1");
  }, 5000);

  it.each([
    [{ overlayHtml: '<button class="ytp-large-play-button">Play</button>' }, "COVER_OVERLAY"],
    [{ hideAfterCapture: true }, "SCREENSHOT_FAILED"]
  ])("stops the real filesystem batch on a browser readiness failure %#", async (fixture, code) => {
    const rootDir = await mkdtemp(join(tmpdir(), "gym-player-batch-"));
    try {
      const routine = routineFixture({ status: "published", id: "player-batch" });
      const exercise = routine.blocks[0].exercises[0];
      routine.blocks[0].exercises = [1, 2, 3].map(order => ({
        ...structuredClone(exercise), order, evidence: { ...exercise.evidence, startSeconds: 10, endSeconds: 30 }
      }));
      await mkdir(join(rootDir, "data", "routines"), { recursive: true });
      await writeFile(join(rootDir, "data", "routines", `${routine.id}.json`), JSON.stringify(routine));
      const pageUrl = await serveFixture(fixture);
      const calls = [];
      const error = await captureExerciseMediaCandidates({
        rootDir, routineId: routine.id, permissionConfirmed: true, authorizationRef: "local-player-fixture",
        expectedWidth: 640, expectedHeight: 360,
        captureFrame: async target => {
          calls.push(target.target);
          return captureVisiblePlayerFrame({ pageUrl, target, headless: true, inspectYouTubeFrame: false, timeoutMs: 500 });
        }
      }).catch(error => error);
      expect(error.message).toContain(code);
      expect(error.result).toMatchObject({ captured: 0, failed: 1, attempted: 1, skippedTargets: ["1-2", "1-3"] });
      expect(calls).toEqual(["1-1"]);
      const directory = join(rootDir, "private-inputs", "exercise-media-candidates", routine.id);
      expect(await readdir(directory)).toEqual(["manifest.json"]);
      const manifest = JSON.parse(await readFile(join(directory, "manifest.json")));
      expect(manifest.entries).toEqual([]);
      expect(manifest.captureAttempts[0]).toMatchObject({ failures: error.result.failures, skippedTargets: ["1-2", "1-3"] });
    } finally {
      await rm(rootDir, { recursive: true, force: true });
    }
  }, 10000);

  it("waits for a real video stream to decode the required native resolution", async () => {
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent('<video class="html5-main-video" autoplay muted></video>');
      await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = 180;
        const video = document.querySelector("video");
        video.srcObject = canvas.captureStream(30);
        const draw = () => { canvas.getContext("2d").fillRect(0, 0, canvas.width, canvas.height); requestAnimationFrame(draw); };
        draw();
        setTimeout(() => { canvas.width = 640; canvas.height = 360; }, 200);
      });
      await expect(readDecodedVideoDimensions(page, target(), 1500)).resolves.toEqual({
        decodedVideoWidth: 640, decodedVideoHeight: 360
      });
      await expect(readDecodedVideoDimensions(page, target({ expectedWidth: 640, expectedHeight: 400 }), 100))
        .resolves.toEqual({ decodedVideoWidth: 640, decodedVideoHeight: 360 });
      await page.locator("video").evaluate(video => video.pause());
      await expect(prepareNativePlayback(page, target(), 1500)).resolves.toMatchObject({
        decodedVideoWidth: 640, decodedVideoHeight: 360
      });
      expect(await page.locator("video").evaluate(video => video.paused)).toBe(false);
      await expect(readDecodedVideoDimensions(page, target({ expectedWidth: 1920, expectedHeight: 1080 }), 100))
        .rejects.toThrow("SOURCE_DIMENSIONS_UNAVAILABLE");
    } finally { await browser.close(); }
  }, 10000);

  it.each([
    [{ background: "#000" }, {}, "EXERCISE_MEDIA_PLAYER_FRAME_BLANK: 1-1"],
    [{ videoId: "z9Y8x7W6v5U" }, {}, "EXERCISE_MEDIA_PLAYER_VIDEO_MISMATCH: 1-1"],
    [{ reportedSeconds: 31 }, {}, "EXERCISE_MEDIA_PLAYER_TIMESTAMP_OUTSIDE_EVIDENCE: 1-1"],
    [{ playerState: "playing" }, {}, "EXERCISE_MEDIA_PLAYER_STATE_INVALID: 1-1"],
    [{ error: "150" }, {}, "EXERCISE_MEDIA_PLAYER_ERROR: 150"],
    [{ status: "loading" }, { timeoutMs: 100 }, "EXERCISE_MEDIA_PLAYER_TIMEOUT: 1-1"]
  ])("rejects an unsafe local-player result %#", async (fixture, captureOptions, message) => {
    await expect(captureFixture(fixture, captureOptions)).rejects.toThrow(message);
  });
});
