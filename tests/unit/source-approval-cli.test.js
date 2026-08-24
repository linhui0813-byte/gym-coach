import { describe, expect, it } from "vitest";
import { parseSourceApprovalArguments } from "../../scripts/lib/source-approval-cli.mjs";

describe("source approval CLI arguments", () => {
  it("accepts exactly one URL and evidence reference in either order", () => {
    expect(parseSourceApprovalArguments([
      "--url",
      "https://www.youtube.com/watch?v=mzLUHqZ6YFE",
      "--evidence-ref",
      "chat-publication-instruction:test-001"
    ])).toEqual({
      url: "https://www.youtube.com/watch?v=mzLUHqZ6YFE",
      evidenceRef: "chat-publication-instruction:test-001"
    });
    expect(parseSourceApprovalArguments([
      "--evidence-ref",
      "chat-publication-instruction:test-001",
      "--url",
      "https://www.youtube.com/watch?v=mzLUHqZ6YFE"
    ])).toEqual({
      url: "https://www.youtube.com/watch?v=mzLUHqZ6YFE",
      evidenceRef: "chat-publication-instruction:test-001"
    });
  });

  it.each([
    { argv: [] },
    { argv: ["--url", "https://www.youtube.com/watch?v=mzLUHqZ6YFE"] },
    { argv: ["--evidence-ref", "chat-publication-instruction:test-001"] },
    { argv: ["https://www.youtube.com/watch?v=mzLUHqZ6YFE", "chat-publication-instruction:test-001"] },
    { argv: ["--url", "one", "--url", "two", "--evidence-ref", "ref"] },
    { argv: ["--url", "one", "--evidence-ref", "ref", "--force"] }
  ])("rejects incomplete, positional, duplicate, or unknown arguments: $argv", ({ argv }) => {
    expect(() => parseSourceApprovalArguments(argv)).toThrow(
      "SOURCE_APPROVAL_USAGE: exactly --url and --evidence-ref are required"
    );
  });

  it.each([
    [["--url", "one", "--evidence-ref", "ref", "--replace"], "SOURCE_APPROVAL_REPLACEMENT_FORBIDDEN"],
    [["--url", "one", "--evidence-ref", "ref", "--approved-by", "Mallory"], "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"],
    [["--url", "one", "--evidence-ref", "ref", "--approved-at", "2030-01-01"], "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"],
    [["--url", "one", "--evidence-ref", "ref", "--allow-multiple-routines"], "SOURCE_APPROVAL_AUTHORITY_FORBIDDEN"]
  ])("rejects forbidden authority switches: %j", (argv, code) => {
    expect(() => parseSourceApprovalArguments(argv)).toThrow(code);
  });
});
