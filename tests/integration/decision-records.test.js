import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// Keep all historical decisions and lifecycle states accessible from a full clone.
const history = "c2fbc08d951313cea7b2f3dd340ef0e317bccc88:docs/decisions";
const git = (...args) => execFileSync("git", ["--no-lazy-fetch", "--no-replace-objects", ...args], { encoding: "utf8" }).trim();

describe("architecture decision record policy", () => {
  it("gives every Codex session concise project and MADR routing instructions", async () => {
    const [agents, projectReadme, gitignore] = await Promise.all([
      readFile("AGENTS.md", "utf8"),
      readFile("README.md", "utf8"),
      readFile(".gitignore", "utf8")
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
    expect(projectReadme).toContain("android/README.md");
    expect(projectReadme).toContain("android/catalog-batches.md");
    expect(gitignore).toContain("private-inputs/");
    expect(gitignore).toContain("*.p12");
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

  it("preserves the entire original decision set, the proposal limit and links to the archive", async () => {
    expect(git("rev-parse", history)).toBe("ba78da55cc49cf554d492d42daf3395fcff384a8");
    const original = git("show", `${history}/README.md`);
    const files = git("ls-tree", "--name-only", history).split("\n").filter(file => /^\d{4}-.*\.md$/.test(file));
    expect(files).toHaveLength(33);
    const open = [];
    for (const file of files) {
      const body = git("show", `${history}/${file}`);
      const status = body.match(/^status: (.+)$/m)[1];
      expect(original).toContain(`(${file}) | ${status} |`);
      if (status === "proposed") open.push(file.slice(0, 4));
    }
    expect(open).toEqual(["0005", "0026", "0027"]);
    const index = await readFile("docs/decisions/README.md", "utf8");
    expect(index).toContain(`${history.replace(":", "/")}/README.md`);
    for (const id of open) expect(index).toContain(id);
  });
});
