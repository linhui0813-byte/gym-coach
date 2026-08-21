import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const decisionFiles = [
  "0000-use-madr.md",
  "0001-use-static-vite-client-architecture.md",
  "0002-build-catalog-from-reviewed-json.md",
  "0003-keep-fitness-extraction-read-only.md",
  "0004-enforce-source-and-embed-security-boundaries.md"
];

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

  it("records only the five approved bootstrap decisions", async () => {
    const entries = await readdir("docs/decisions");
    expect(entries.filter((name) => /^\d{4}-.*\.md$/.test(name)).sort()).toEqual(decisionFiles);

    for (const file of decisionFiles) {
      const record = await readFile(`docs/decisions/${file}`, "utf8");
      expect(record).toContain("status: accepted");
      expect(record).toContain("date: 2026-08-21");
      expect(record).toContain("decision-makers: Hui");
      expect(record).toContain("## Context and Problem Statement");
      expect(record).toContain("## Considered Options");
      expect(record).toContain("## Decision Outcome");
      expect(record).toContain("### Consequences");
      expect(record).toContain("## Confirmation");
    }

    for (const file of decisionFiles.slice(1)) {
      const record = await readFile(`docs/decisions/${file}`, "utf8");
      expect(record).toContain("Ratified retrospectively");
    }
  });
});
