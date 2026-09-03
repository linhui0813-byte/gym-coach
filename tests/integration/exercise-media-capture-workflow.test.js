import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("exercise-media capture workflow contract", () => {
  it("exposes bounded reviewed-draft capture and exact Hui-supplied replacement commands", async () => {
    const packageJson = JSON.parse(await readFile("package.json", "utf8"));
    const [gitignore, agents, readme, workflow] = await Promise.all([
      readFile(".gitignore", "utf8"),
      readFile("AGENTS.md", "utf8"),
      readFile("README.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8")
    ]);

    expect(packageJson.scripts["media:capture"]).toBe("node scripts/capture-exercise-media.mjs");
    expect(packageJson.scripts["media:replace-supplied"])
      .toBe("node scripts/replace-hui-media.mjs");
    expect(packageJson.scripts["semantic-correction:prepare"])
      .toBe("node scripts/prepare-captured-frame-semantic-correction.mjs");
    expect(packageJson.scripts["semantic-correction:rebind"])
      .toBe("node scripts/rebind-captured-frame-semantic-correction.mjs");
    expect(gitignore).toContain("private-inputs/");
    expect(agents).toContain("The same publication authority permits frame reuse");
    expect(readme).toContain("npm run media:capture -- --input private-inputs/<authorized-file>");
    expect(workflow).toContain("Capture private exercise-still candidates from the reviewed draft");
    expect(workflow).toContain("A capture run never approves or publishes a candidate");
    expect(workflow).toContain("Exact images supplied by Hui");
    expect(workflow).toContain("npm run media:replace-supplied");
    expect(workflow).toContain(
      "one initial media-capture run and at most two named recapture passes"
    );
    expect(workflow).toContain("do not ask Hui to expand the run");
    expect(workflow).toContain("captured_frame_semantic_correction");
    expect(workflow).toContain("npm run semantic-correction:prepare");
    expect(workflow).toContain("npm run semantic-correction:rebind");
    expect(workflow).toContain("one conditional target-only fourth invocation");
    expect(workflow).toContain("does not authorize five general recaptures");
  });
});
