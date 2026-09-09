import { describe, expect, it } from "vitest";
import { captureTimestampMatchesEvidence, nativeFrameFitsWithoutUpscale } from "../../scripts/lib/capture-evidence.mjs";

describe("capture evidence precision", () => {
  it.each([
    [10, 10, null, true], [10.999, 10, null, true], [11, 10, null, false],
    [9.999, 10, null, false], [10, 10, 20, true], [20, 10, 20, true],
    [20.01, 10, 20, false], [10, 10, 9, false], [10, 10, undefined, false],
    [10, null, null, false], [10, 10.5, null, false], [-1, -1, null, false],
    [NaN, 10, null, false], [Infinity, 10, 20, false], ["10", 10, null, false]
  ])("validates %s against %s..%s", (time, start, end, expected) => {
    expect(captureTimestampMatchesEvidence(time, start, end)).toBe(expected);
  });
});

describe("native aspect-ratio fit", () => {
  it.each([
    [1920, 1012, true], [2560, 1080, true], [1080, 1920, true],
    [1920, 1080, true], [1280, 720, false], [1919, 1012, false],
    [0, 1080, false], [1920, NaN, false], [1920.5, 1012, false]
  ])("checks %s by %s without stretching", (width, height, expected) => {
    expect(nativeFrameFitsWithoutUpscale(width, height, 1920, 1080)).toBe(expected);
  });
});
