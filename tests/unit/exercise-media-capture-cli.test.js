import { describe, expect, it } from "vitest";
import { parseCaptureArguments } from "../../scripts/lib/exercise-media-capture-cli.mjs";

const USAGE = "USAGE: npm run media:capture -- --routine <routine-id> --permission-confirmed --authorization-ref <opaque-ref> [--timestamp <block-exercise>=<seconds>] [--replace <block-exercise>]";

describe("exercise-media capture CLI", () => {
  it("parses one bounded capture invocation", () => {
    expect(parseCaptureArguments([
      "--routine", "safe-routine",
      "--permission-confirmed",
      "--authorization-ref", "chat:fixture",
      "--timestamp", "1-1=20",
      "--timestamp", "1-2=60",
      "--replace", "1-1"
    ])).toEqual({
      routineId: "safe-routine",
      permissionConfirmed: true,
      authorizationRef: "chat:fixture",
      overrides: { "1-1": 20, "1-2": 60 },
      replaceTargets: ["1-1"]
    });
  });

  it.each([
    [],
    ["--routine", "safe-routine", "--authorization-ref", "chat:fixture"],
    ["--routine", "safe-routine", "--permission-confirmed"],
    ["--routine", "safe-routine", "--routine", "other-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture"],
    ["--routine", "safe-routine", "--permission-confirmed", "--permission-confirmed", "--authorization-ref", "chat:fixture"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "one", "--authorization-ref", "two"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "bad=20"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "1-1=20.5"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--timestamp", "1-1=20", "--timestamp", "1-1=21"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--replace", "bad"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--replace", "1-1", "--replace", "1-1"],
    ["--routine", "safe-routine", "--permission-confirmed", "--authorization-ref", "chat:fixture", "--url", "https://example.com"]
  ])("rejects malformed or widened authority %#", (args) => {
    expect(() => parseCaptureArguments(args)).toThrow(USAGE);
  });
});
