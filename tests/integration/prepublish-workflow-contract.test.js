import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("pre-publication preview workflow contract", () => {
  it("records one cross-cutting direct-Hui preview gate before promotion", async () => {
    const [index, previewDecision, curatorDecision] = await Promise.all([
      readFile("docs/decisions/README.md", "utf8"),
      readFile("docs/decisions/0019-require-production-faithful-preview-before-promotion.md", "utf8"),
      readFile("docs/decisions/0018-add-curator-authored-routine-publication-path.md", "utf8")
    ]);

    expect(index).toContain(
      "| [0019](0019-require-production-faithful-preview-before-promotion.md) | accepted |"
    );
    expect(previewDecision).toContain("status: accepted");
    expect(previewDecision).toContain("consulted: Qwen Code through cc-suite; cto");
    expect(previewDecision).toContain("AWAITING_HUI_PREVIEW_APPROVAL");
    expect(previewDecision).toContain("approvalMode: direct_hui");
    expect(previewDecision).toContain("one initial capture and at most two named recapture passes");
    expect(previewDecision).toContain("direct_hui_supplied");
    expect(previewDecision).toContain("does not consume another browser-capture invocation");
    expect(previewDecision).toContain("production Vite build");
    expect(previewDecision).toContain("before local promotion");
    expect(previewDecision).toMatch(/commit, push, pull request, merge, and deployment/i);
    expect(curatorDecision).toContain(
      "production-faithful preview approval established by ADR 0019"
    );
    expect(curatorDecision).not.toContain(
      "Hui must approve the exact specification and its SHA-256 before deterministic import"
    );
  });

  it("orders the publish-routine skill around the expected human checkpoint", async () => {
    const [skill, workflow] = await Promise.all([
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8")
    ]);
    const headings = [
      "### 3.7 Bounded media capture from the reviewed draft",
      "### 3.8 Production-faithful private preview",
      "### 3.9 Hui preview approval checkpoint",
      "### 3.10 Routine and media promotion",
      "### 3.11 Verification and local QA"
    ];
    const positions = headings.map((heading) => skill.indexOf(heading));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((left, right) => left - right)).toEqual(positions);
    expect(skill).toContain("AWAITING_HUI_PREVIEW_APPROVAL");
    expect(skill).toContain('approvalMode: "direct_hui"');
    expect(skill).toContain("npm run prepublish:prepare");
    expect(skill).toContain("npm run media:replace-supplied");
    expect(skill).toContain("direct_hui_supplied");
    expect(skill).toContain("npm run prepublish:approve");
    expect(skill).toContain("Any changed routine, review, image byte, crop, order, or renderer input");
    expect(workflow).toContain("Production-faithful pre-publication preview");
    expect(workflow).toContain("one designated Hui checkpoint");
    expect(workflow).toContain("AWAITING_HUI_PREVIEW_APPROVAL");
    expect(workflow).toContain("npm run media:replace-supplied");
  });

  it("recovers exactly once from an isolated Ego Browser capture failure", async () => {
    const [agents, skill, workflow] = await Promise.all([
      readFile("AGENTS.md", "utf8"),
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8")
    ]);

    for (const contract of [agents, skill, workflow]) {
      expect(contract).toContain("capture-only failure");
      expect(contract).toContain("one fresh replacement task space");
      expect(contract).toContain("same Ego Browser");
      expect(contract).toContain("same preview URL");
      expect(contract).toContain("desktop and 390 CSS-pixel QA from the beginning");
      expect(contract).toContain("second capture-only failure");
      expect(contract).toContain("return `BLOCKED`");
      expect(contract).toContain("no other browser fallback");
    }
  });

  it("documents the accepted rejected-preview amendment without reopening general retries", async () => {
    const [agents, skill, workflow, decision] = await Promise.all([
      readFile("AGENTS.md", "utf8"),
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8"),
      readFile("docs/decisions/0023-amend-one-rejected-preview-after-bounded-reobservation.md", "utf8")
    ]);
    for (const contract of [agents, skill, workflow]) {
      expect(contract).toContain("rejected_preview_evidence_amendment");
      expect(contract).toContain("one fourth and final evidence review");
      expect(contract).toContain("one target-only fifth capture");
      expect(contract).toContain("no third observation");
      expect(contract).toContain("transient screenshots");
    }
    expect(decision).toContain("status: accepted");
    expect(decision).toContain("Standing bent-over low-cable rope row");
  });
});
