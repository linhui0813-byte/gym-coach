import { describe, expect, it } from "vitest";
import { parseCaptureArguments } from "../../scripts/lib/exercise-media-capture-cli.mjs";

const USAGE = "USAGE: npm run media:capture -- --input private-inputs/<file> --review data/reviews/<video-id>--<routine-id>.json --draft data/drafts/<video-id>--<routine-id>.json --permission-confirmed --authorization-ref <opaque-ref> [--timestamp <block-exercise>=<seconds>] [--replace <block-exercise>]";

describe("exercise-media capture CLI", () => {
  it("parses one bounded capture invocation", () => {
    expect(parseCaptureArguments([
      "--input", "private-inputs/spec.json",
      "--review", "data/reviews/video--safe-routine.json",
      "--draft", "data/drafts/video--safe-routine.json",
      "--permission-confirmed",
      "--authorization-ref", "chat:fixture",
      "--timestamp", "1-1=20",
      "--timestamp", "1-2=60",
      "--replace", "1-1"
    ])).toEqual({
      inputPath: "private-inputs/spec.json",
      reviewPath: "data/reviews/video--safe-routine.json",
      draftPath: "data/drafts/video--safe-routine.json",
      permissionConfirmed: true,
      authorizationRef: "chat:fixture",
      overrides: { "1-1": 20, "1-2": 60 },
      replaceTargets: ["1-1"]
    });
  });

  it.each([
    [],
    ["--input", "private-inputs/spec.json", "--review", "data/reviews/r.json", "--authorization-ref", "chat:fixture"],
    ["--input", "private-inputs/spec.json", "--review", "data/reviews/r.json", "--draft", "data/drafts/d.json", "--permission-confirmed"],
    ["--input", "one", "--input", "two", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--permission-confirmed", "--authorization-ref", "chat:fixture"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "one", "--authorization-ref", "two"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "bad=20"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "1-1=20.5"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "1-1=20", "--timestamp", "1-1=21"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--replace", "bad"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--replace", "1-1", "--replace", "1-1"],
    ["--input", "i", "--review", "r", "--draft", "d", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--url", "https://example.com"]
  ])("rejects malformed or widened authority %#", (args) => {
    expect(() => parseCaptureArguments(args)).toThrow(USAGE);
  });
});
