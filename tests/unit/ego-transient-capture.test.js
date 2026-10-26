import { describe, expect, it } from "vitest";
import { captureTransientFrame, pausedYouTubeCheckpoint } from "../../scripts/lib/ego-transient-capture.mjs";

function browser({ minimized = false, failures = [] } = {}) {
  const log = [];
  const state = { resolved: false, url: "https://www.youtube.com/watch?v=OfoWLHWF4cs", width: 1449, height: 858,
    window: minimized ? "minimized" : "normal", restorePolls: 0, restoredAfter: 2, calls: 0 };
  const task = { spaceId: 7, ownership: "agent", async cdp(method, args) {
    log.push({ method, args });
    if (method === "Browser.getWindowForTarget") return { windowId: 99, bounds: { windowState: state.window } };
    if (method === "Browser.setWindowBounds") { state.restorePolls = 0; return {}; }
    if (method === "Browser.getWindowBounds") {
      if (++state.restorePolls >= state.restoredAfter) state.window = "normal";
      return { bounds: { windowState: state.window } };
    }
    throw new Error(`Unexpected browser operation ${method}`);
  } };
  const page = { spaceId: 7, label: "p1", get targetId() {
    if (!state.resolved) throw new Error("Page handle was not resolved");
    return "owned-target";
  }, async info() { state.resolved = true; return { url: state.url }; },
  async evaluate() { return { width: state.width, height: state.height }; },
  async waitForTimeout(ms) { log.push({ method: "wait", ms }); },
  async cdp(method, args, options) {
    log.push({ method, args, options });
    if (method === "Page.bringToFront") return {};
    if (method !== "Page.captureScreenshot") throw new Error(`Unexpected page operation ${method}`);
    const failure = failures[state.calls++];
    if (typeof failure === "function") return failure(state);
    if (failure) throw new Error(failure);
    return { data: "transient-frame" };
  } };
  return { task, page, state, log, verify: async () => {}, captures: () => log.filter(x => x.method === "Page.captureScreenshot") };
}

const TIMEOUT = "CdpRequestTimeoutError: CDP request timed out: Page.captureScreenshot";

describe("Ego transient frame capture", () => {
  it("returns an in-memory frame after resolving the page and checking the checkpoint", async () => {
    const b = browser();
    const frame = await captureTransientFrame(b);
    expect(frame.data).toBe("transient-frame");
    expect(frame.diagnostics).toMatchObject({ captureAttempts: 1, windowRestored: false, viewport: { width: 1449, height: 858 } });
    expect(b.captures()).toHaveLength(1);
    expect(b.captures()[0].args).not.toHaveProperty("clip");
    expect(b.captures()[0].options.timeout).toBe(5000);
  });

  it("confirms delayed restoration of the owned minimized window before capturing", async () => {
    const b = browser({ minimized: true });
    const frame = await captureTransientFrame(b);
    expect(frame.data).toBe("transient-frame");
    expect(frame.diagnostics.windowRestored).toBe(true);
    expect(b.state.window).toBe("normal");
    expect(b.state.restorePolls).toBe(2);
    expect(b.log.find(x => x.method === "Browser.setWindowBounds").args)
      .toEqual({ windowId: 99, bounds: { windowState: "normal" } });
  });

  it("stops when restoration never completes instead of capturing a minimized window", async () => {
    const b = browser({ minimized: true }); b.state.restoredAfter = Infinity;
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_WINDOW_NOT_READY");
    expect(b.captures()).toHaveLength(0);
    expect(b.state.restorePolls).toBe(5);
  });

  it("recovers a screenshot timeout once and measures the resized viewport again", async () => {
    const b = browser({ failures: [s => { s.width = 888; s.height = 469; throw new Error(TIMEOUT); }] });
    const frame = await captureTransientFrame(b);
    expect(frame.data).toBe("transient-frame");
    expect(frame.diagnostics).toMatchObject({ captureAttempts: 2, viewport: { width: 888, height: 469 } });
    expect(b.captures().map(x => x.args.fromSurface)).toEqual([true, false]);
    expect(b.captures().every(x => !Object.hasOwn(x.args, "clip"))).toBe(true);
  });

  it("treats a missing frame as a capture failure rather than success", async () => {
    const b = browser({ failures: [() => ({ data: "" })] });
    expect((await captureTransientFrame(b)).data).toBe("transient-frame");
    expect(b.captures()).toHaveLength(2);
  });

  it.each([2, 3, 5, 10])("never exceeds two requests even with %s available timeouts", async n => {
    const b = browser({ failures: Array(n).fill(TIMEOUT) });
    await expect(captureTransientFrame(b)).rejects.toMatchObject({
      message: expect.stringContaining("CAPTURE_RETRY_EXHAUSTED"),
      diagnostics: expect.objectContaining({ captureAttempts: 2 })
    });
    expect(b.captures()).toHaveLength(2);
  });

  it.each(["user", "inactive", "unassigned"])("performs no browser operation for %s control", async ownership => {
    const b = browser(); b.task.ownership = ownership;
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_CONTROL_REQUIRED");
    expect(b.log).toEqual([]);
  });

  it("requires a checkpoint guard and matching task/page identity", async () => {
    const b = browser();
    await expect(captureTransientFrame({ ...b, verify: undefined })).rejects.toThrow("CAPTURE_ARGUMENTS_INVALID");
    b.page.spaceId = 8;
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_ARGUMENTS_INVALID");
    expect(b.captures()).toHaveLength(0);
  });

  it("captures nothing when the phase-specific checkpoint rejects", async () => {
    const b = browser(); b.verify = async () => { throw new Error("CHECKPOINT_CHANGED"); };
    await expect(captureTransientFrame(b)).rejects.toThrow("CHECKPOINT_CHANGED");
    expect(b.captures()).toHaveLength(0);
  });

  it("returns no image when capture succeeds after the source changes", async () => {
    const b = browser({ failures: [s => { s.url = "https://example.com/"; return { data: "wrong-source-frame" }; }] });
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_PAGE_CHANGED");
    expect(b.captures()).toHaveLength(1);
  });

  it("does not spend the fallback when the source changes after a timeout", async () => {
    const b = browser({ failures: [s => { s.url = "https://example.com/"; throw new Error(TIMEOUT); }] });
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_PAGE_CHANGED");
    expect(b.captures()).toHaveLength(1);
  });

  it.each(["Permission denied", "Task space is inactive", "CDP request timed out: Runtime.evaluate"])
    ("does not retry a non-capture failure: %s", async message => {
      const b = browser({ failures: [message] });
      await expect(captureTransientFrame(b)).rejects.toThrow(message);
      expect(b.captures()).toHaveLength(1);
    });

  it("rejects a zero viewport before requesting an image", async () => {
    const b = browser(); b.state.width = 0;
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_VIEWPORT_INVALID");
    expect(b.captures()).toHaveLength(0);
  });
});

describe("capture checkpoint guard failures", () => {
  it("discards a delivered frame when control was lost during capture", async () => {
    let b;
    b = browser({ failures: [() => { b.task.ownership = "user"; return { data: "discard-me" }; }] });
    await expect(captureTransientFrame(b)).rejects.toThrow("CAPTURE_CONTROL_REQUIRED");
    expect(b.captures()).toHaveLength(1);
  });

  it("discards a delivered frame when the paused checkpoint changes", async () => {
    const b = browser(); let calls = 0;
    b.verify = async () => { if (++calls === 3) throw new Error("PAUSED_POSITION_CHANGED"); };
    await expect(captureTransientFrame(b)).rejects.toThrow("PAUSED_POSITION_CHANGED");
    expect(b.captures()).toHaveLength(1);
  });

  it("uses its one fallback for an explicit minimized-window capture error", async () => {
    const b = browser({ failures: ["Cannot capture a screenshot while the window is minimized"] });
    expect((await captureTransientFrame(b)).data).toBe("transient-frame");
    expect(b.captures()).toHaveLength(2);
  });

  it.each([["short", 0], ["OfoWLHWF4cs", -1], ["OfoWLHWF4cs", Infinity]])
    ("rejects invalid observation arguments %s at %s", (id, seconds) => {
      expect(() => pausedYouTubeCheckpoint({}, id, seconds)).toThrow("OBSERVATION_CHECKPOINT_INVALID");
    });
});

describe("paused exact-source observation checkpoint", () => {
  const good = () => ({ url: "https://www.youtube.com/watch?v=OfoWLHWF4cs", paused: true,
    seconds: 665.116967, readyState: 4, visible: true });

  it("accepts only the unchanged paused source checkpoint", async () => {
    const verify = pausedYouTubeCheckpoint({ evaluate: async () => good() }, "OfoWLHWF4cs", 665.116967);
    await expect(verify()).resolves.toEqual({ videoId: "OfoWLHWF4cs", pausedSeconds: 665.116967 });
  });

  it.each([
    { url: "https://www.youtube.com/watch?v=AbCdEfGhI12" },
    { url: "https://www.youtube.com.evil.test/watch?v=OfoWLHWF4cs" },
    { url: "http://www.youtube.com/watch?v=OfoWLHWF4cs" }, { url: "invalid" },
    { paused: false }, { seconds: 666 }, { seconds: NaN },
    { readyState: 0 }, { visible: false }
  ])("rejects a changed or unreadable observation checkpoint: %j", async change => {
    const verify = pausedYouTubeCheckpoint({ evaluate: async () => ({ ...good(), ...change }) }, "OfoWLHWF4cs", 665.116967);
    await expect(verify()).rejects.toThrow("OBSERVATION_CHECKPOINT_INVALID");
  });
});
