import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const acceptedDecisionFiles = [
  "0000-use-madr.md",
  "0001-use-static-vite-client-architecture.md",
  "0002-build-catalog-from-reviewed-json.md",
  "0004-enforce-source-and-embed-security-boundaries.md",
  "0006-use-qwen-evidence-review-for-routines.md",
  "0007-preserve-source-unknown-prescriptions.md",
  "0008-accept-explicit-publication-without-approval-basis.md"
];
const supersededDecisionFiles = [
  "0003-keep-fitness-extraction-read-only.md"
];
const proposedDecisionFile = "0005-capture-official-youtube-transcripts-with-ego-browser.md";
const expectedDecisionFiles = [
  ...acceptedDecisionFiles,
  ...supersededDecisionFiles,
  proposedDecisionFile
].sort();

describe("architecture decision record policy", () => {
  it("gives every Codex session concise project and MADR routing instructions", async () => {
    const [agents, projectReadme] = await Promise.all([
      readFile("AGENTS.md", "utf8"),
      readFile("README.md", "utf8")
    ]);

    expect(agents).toContain("## Architecture decision records");
    expect(agents).toContain("docs/decisions/README.md");
    expect(agents).toContain("Read every accepted ADR affected by the proposed change");
    expect(agents).toContain("Hui is the only person who may accept or reject an ADR");
    expect(agents).toContain("Create a new ADR that supersedes the old record");
    expect(agents).toContain("Plans define what and when");
    expect(agents).toContain("ADRs explain why");
    expect(agents).toContain("npm run test:integration:coverage");
    expect(projectReadme).toContain("docs/decisions/README.md");
  });

  it("pins a project-tailored MADR 4.0.0 minimal template and lifecycle", async () => {
    const [index, template] = await Promise.all([
      readFile("docs/decisions/README.md", "utf8"),
      readFile("docs/decisions/adr-template.md", "utf8")
    ]);

    expect(index).toContain("MADR 4.0.0");
    for (const status of ["proposed", "accepted", "rejected", "deprecated", "superseded"]) {
      expect(index).toContain(`\`${status}\``);
    }
    expect(index).toContain("Ratified retrospectively");
    expect(template).toContain("https://github.com/adr/madr/tree/4.0.0/template");
    expect(template).toContain("status: proposed");
    expect(template).toContain("decision-makers:");
    expect(template).toContain("## Context and Problem Statement");
    expect(template).toContain("## Considered Options");
    expect(template).toContain("## Decision Outcome");
    expect(template).toContain("### Consequences");
    expect(template).toContain("## Confirmation");
  });

  it("records accepted, proposed, and superseded decisions", async () => {
    const entries = await readdir("docs/decisions");
    expect(entries.filter((name) => /^\d{4}-.*\.md$/.test(name)).sort()).toEqual(
      expectedDecisionFiles
    );

    for (const file of acceptedDecisionFiles) {
      const record = await readFile(`docs/decisions/${file}`, "utf8");
      expect(record).toContain("status: accepted");
      expect(record).toMatch(/date: 2026-08-(21|22)/);
      expect(record).toContain("decision-makers: Hui");
      expect(record).toContain("## Context and Problem Statement");
      expect(record).toContain("## Considered Options");
      expect(record).toContain("## Decision Outcome");
      expect(record).toContain("### Consequences");
      expect(record).toContain("## Confirmation");
    }

    for (const file of supersededDecisionFiles) {
      const record = await readFile(`docs/decisions/${file}`, "utf8");
      expect(record).toContain("status: superseded");
      expect(record).toContain("superseded-by: 0006-use-qwen-evidence-review-for-routines.md");
    }

    const qwenDecision = await readFile(
      "docs/decisions/0006-use-qwen-evidence-review-for-routines.md",
      "utf8"
    );
    expect(qwenDecision).toContain("No human routine review is required");
    expect(qwenDecision).toContain("Qwen through cc-suite");
    expect(qwenDecision).toContain("fails closed");
    expect(qwenDecision).toContain("deterministic promotion");
    expect(qwenDecision).toContain("supersedes: 0003-keep-fitness-extraction-read-only.md");
    expect(qwenDecision).not.toContain("supersedes: 0002-build-catalog-from-reviewed-json.md");

    const sourceUnknownDecision = await readFile(
      "docs/decisions/0007-preserve-source-unknown-prescriptions.md",
      "utf8"
    );
    expect(sourceUnknownDecision).toContain("date: 2026-08-22");
    expect(sourceUnknownDecision).toContain(
      "Leave target repetitions and sets `null` when the authorized source does not state them"
    );
    expect(sourceUnknownDecision).toContain("Qwen-supported absence");
    expect(sourceUnknownDecision).toContain("Do not invent numeric prescriptions");
    const publicationDecision = await readFile(
      "docs/decisions/0008-accept-explicit-publication-without-approval-basis.md",
      "utf8"
    );
    expect(publicationDecision).toContain("date: 2026-08-22");
    expect(publicationDecision).toContain("Hui's explicit publication instruction");
    expect(publicationDecision).toContain("No `approvalBasis` field is required");
    expect(publicationDecision).toContain("does not bypass Qwen evidence approval");


    const proposed = await readFile(`docs/decisions/${proposedDecisionFile}`, "utf8");
    expect(proposed).toContain("status: proposed");
    expect(proposed).toContain("decision-makers: Hui");
    expect(proposed).toContain("Ego Browser");
  });
});
