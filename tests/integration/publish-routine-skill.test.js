import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error("frontmatter missing");
  return Object.fromEntries(match[1].split("\n").map((line) => {
    const separator = line.indexOf(":");
    if (separator <= 0) throw new Error("frontmatter line missing key/value separator");
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
    return [key, value];
  }));
}

function scoreSkillWithNlpmRubric(skill, parentDirectory) {
  const frontmatter = parseFrontmatter(skill);
  const description = frontmatter.description ?? "";
  const lines = skill.split("\n");
  const body = skill.replace(/^---\n[\s\S]*?\n---\n/, "");
  const proseOutsideFences = body.replace(/```[\s\S]*?```/g, "");
  const exampleCount = (proseOutsideFences.match(/<example>/g) ?? []).length;
  const vagueTerms = proseOutsideFences.match(/\b(appropriate|relevant|as needed|sufficient|adequate|reasonable|properly|correctly|some|several|various)\b/gi) ?? [];
  const triggerPhrases = ["adding", "onboarding", "publishing"]
    .filter((phrase) => description.includes(phrase));
  const penalties = [];

  if (!frontmatter.name) penalties.push({ rule: "name", points: 25 });
  if (frontmatter.name && frontmatter.name !== parentDirectory) penalties.push({ rule: "name-match", points: 15 });
  if (!description) penalties.push({ rule: "R04-description", points: 25 });
  if (description && triggerPhrases.length <= 1) penalties.push({ rule: "R04-trigger-quality", points: 15 });
  if (description.length >= 500 && description.length <= 800) penalties.push({ rule: "R04-description-length", points: 5 });
  if (description.length > 800) penalties.push({ rule: "R04-description-length", points: 10 });
  if (lines.length >= 400 && lines.length <= 500) penalties.push({ rule: "R05-body-length", points: 5 });
  if (lines.length > 500) penalties.push({ rule: "R05-body-length", points: 10 });
  if (!body.includes("```")) penalties.push({ rule: "R06-code-examples", points: 10 });
  if (exampleCount === 0) penalties.push({ rule: "R06-example-blocks", points: 10 });
  if (!body.includes("> Scope:")) penalties.push({ rule: "R07-scope-note", points: 3 });
  vagueTerms.slice(0, 10).forEach(() => penalties.push({ rule: "R01-vague-quantifier", points: 2 }));

  return {
    score: Math.max(0, 100 - penalties.reduce((total, penalty) => total + penalty.points, 0)),
    penalties,
    exampleCount
  };
}

describe("publish-routine skill contract", () => {
  it("rejects malformed frontmatter lines instead of silently corrupting them", () => {
    const malformed = [
      "---",
      "name: publish-routine",
      "missing separator",
      "---",
      ""
    ].join("\n");

    expect(() => parseFrontmatter(malformed)).toThrow("frontmatter line missing key/value separator");
  });

  it("scores prose while ignoring vague terms inside fenced examples", () => {
    const skill = [
      "---",
      "name: publish-routine",
      'description: "Use when adding, onboarding, or publishing one YouTube workout for Gym Coach."',
      "---",
      "> Scope: test fixture",
      "<example>",
      "user: publish one workout",
      "</example>",
      "```text",
      "some relevant values",
      "```",
      ""
    ].join("\n");

    expect(scoreSkillWithNlpmRubric(skill, "publish-routine").penalties).toEqual([]);
  });

  it("has a discoverable Codex skill identity and bounded invocation", async () => {
    const [skill, metadata] = await Promise.all([
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile(".agents/skills/publish-routine/agents/openai.yaml", "utf8")
    ]);
    const frontmatter = parseFrontmatter(skill);

    expect(frontmatter.name).toBe("publish-routine");
    expect(frontmatter.description).toMatch(/^Use when /);
    for (const trigger of ["adding", "onboarding", "publishing", "YouTube", "Gym Coach"]) {
      expect(frontmatter.description).toContain(trigger);
    }
    for (const exclusion of [
      "summarization",
      "workout advice",
      "multiple-URL batches",
      "catalog search",
      "Git shipping",
      "deployment"
    ]) {
      expect(frontmatter.description).toContain(exclusion);
    }
    expect(skill).toContain("$publish-routine <one exact YouTube URL>");
    expect(metadata).toContain('display_name: "Publish Routine"');
    expect(metadata).toContain('allow_implicit_invocation: true');
    expect(metadata).toContain("$publish-routine");
  });

  it("routes to the existing authorities instead of duplicating them", async () => {
    const skill = await readFile(".agents/skills/publish-routine/SKILL.md", "utf8");

    for (const reference of [
      "routine_extractor",
      "AGENTS.md",
      "docs/content-workflow.md",
      "docs/decisions/README.md"
    ]) {
      expect(skill).toContain(reference);
    }
    for (const command of [
      "npm run source:approve",
      "npm run draft:import",
      "cc-suite",
      "npm run review:accept",
      "npm run media:capture",
      "npm run semantic-correction:repair",
      "npm run preview-amendment:prepare",
      "npm run preview-amendment:rebind",
      "npm run leading-exercise-amendment:prepare",
      "npm run leading-exercise-amendment:rebind",
      "npm run media:replace-supplied",
      "npm run prepublish:prepare",
      "npm run prepublish:approve",
      "npm run routine:promote",
      "npm run content:validate",
      "npm run catalog:build",
      "npm run build"
    ]) {
      expect(skill).toContain(command);
    }
    expect(skill).toContain("exact-preview promotion gate; it has no preview-bypass mode");
    expect(skill).not.toContain("mzLUHqZ6YFE");
    expect(skill.split("\n").length).toBeLessThan(500);
  });

  it("states mutation, evidence, Qwen, media, and Git boundaries", async () => {
    const skill = await readFile(".agents/skills/publish-routine/SKILL.md", "utf8");

    expect(skill).toContain("A bare URL is read-only");
    expect(skill).toContain("exactly one canonical YouTube URL");
    expect(skill).toContain("one authorized private input");
    expect(skill).toContain("NEEDS_TRANSCRIPT");
    expect(skill).toContain("NEEDS_OBSERVATION");
    expect(skill).toContain("INSUFFICIENT_EVIDENCE");
    expect(skill).toContain("exactly the authorized input and imported draft");
    expect(skill).toContain("one initial read-only Qwen review");
    expect(skill).toContain("`--result-format json-object`");
    expect(skill).toContain("stated but unrepresentable source goals remain `[]`");
    expect(skill).toContain("one goal-only corrective review");
    expect(skill).toContain("at most two evidence-review calls");
    expect(skill).toContain("at most two contract-repair completions");
    expect(skill).toContain("absolute maximum of four Qwen completions");
    expect(skill).toContain("one third and final evidence-review call");
    expect(skill).toContain("rejected cc-suite wrapper");
    expect(skill).toContain("prompt-only");
    expect(skill).toContain("identical failure signature");
    expect(skill).toContain("semantic delta");
    expect(skill).toContain("no human fallback");
    expect(skill).toContain(
      "part of the current authorized run, not a new requirement"
    );
    expect(skill).toContain("Continue the workflow without asking Hui for another requirement");
    expect(skill).toContain("one complete local publication run with one designated production-preview checkpoint");
    expect(skill).toContain("one initial media-capture run and at most two named recapture passes");
    expect(skill).toContain("captured_frame_semantic_correction");
    expect(skill).toContain("npm run semantic-correction:prepare");
    expect(skill).toContain("npm run semantic-correction:rebind");
    expect(skill).toContain("one conditional target-only fourth invocation");
    expect(skill).toContain("does not authorize five general recaptures");
    expect(skill).toContain("rejected_preview_evidence_amendment");
    expect(skill).toContain("one fourth and final evidence review");
    expect(skill).toContain("one target-only fifth capture");
    expect(skill).toContain("rejected_preview_leading_exercise_amendment");
    expect(skill).toContain("second and final ordinary evidence review");
    expect(skill).toContain('approvalMode: "direct_hui"');
    expect(skill).toContain("direct_hui_supplied");
    expect(skill).toContain("operational authorization, not a copyright or licensing claim");
    expect(skill).toContain("commit, push, pull request, merge, or deployment");
    expect(skill).toContain("one transcript or caption extraction");
    expect(skill).toContain("one observation-based extraction");
    expect(skill).toContain("not a general retry");
    expect(skill).toContain("the only planned Hui checkpoint");
    expect(skill).not.toContain("Use `BLOCKED` for `NEEDS_TRANSCRIPT`");
  });

  it("runs publication in place and fails closed on unsafe worktree state", async () => {
    const skill = await readFile(".agents/skills/publish-routine/SKILL.md", "utf8");

    expect(skill).toContain("Do not create, switch, or delete a branch or worktree");
    expect(skill).toContain("including `main`");
    expect(skill.toLowerCase()).toContain("run in place");
    expect(skill).toContain("same canonical video ID");
    expect(skill.toLowerCase()).toContain("stop before mutation; do not guess");
    expect(skill).toContain("unrelated dirty paths");
    expect(skill).toContain("ambiguous, missing, stale, or conflicting");
    expect(skill).toContain("name its cleanup owner");
    expect(skill).toContain("create or select the shipping branch then");
    expect(skill).not.toContain(
      "On clean `main`, create or reuse a source-specific local branch"
    );
  });

  it("includes one exact-video observation in the bounded publication authority", async () => {
    const skill = await readFile(".agents/skills/publish-routine/SKILL.md", "utf8");

    expect(skill).toContain(
      "authorizes one bounded Ego Browser observation run for that canonical video ID"
    );
    expect(skill).toContain("one bounded Ego Browser observation run");
    expect(skill).toContain("play the exact video from start to finish");
    expect(skill).toContain("private-inputs/<video-id>--manual-observation.md");
    expect(skill).toContain(
      "Transient rendered frames may be inspected only inside the authorized task space"
    );
    expect(skill).toContain(
      "another source, a second observation session, video or audio download, or retained observation screenshots"
    );
    expect(skill).toContain("Do not ask Hui for observation, evidence recovery, frame-reuse, recapture, or exact-byte permission during the run");
    expect(skill).toContain("Qwen evidence review remains required");
  });

  it("derives resume state from artifacts and defines the complete stage order", async () => {
    const skill = await readFile(".agents/skills/publish-routine/SKILL.md", "utf8");
    const orderedStageHeadings = [
      "### 3.1 Source approval",
      "### 3.2 Evidence acquisition",
      "### 3.3 Read-only extraction",
      "### 3.4 Draft import",
      "### 3.5 Qwen evidence review",
      "### 3.6 Review acceptance",
      "### 3.7 Bounded media capture from the reviewed draft",
      "### 3.8 Production-faithful private preview",
      "### 3.9 Hui preview approval checkpoint",
      "### 3.10 Routine and media promotion",
      "### 3.11 Verification and local QA"
    ];
    const positions = orderedStageHeadings.map((heading) => skill.indexOf(heading));

    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((left, right) => left - right)).toEqual(positions);
    expect(skill).toContain("validated repository and ignored local artifacts");
    expect(skill).toContain("no second workflow-state file");
    expect(skill).toContain("Existing exact hash-bound artifacts are resumable");
    expect(skill).toContain("npm run evidence:route");
    expect(skill).toContain("Existing exact manual-observation evidence skips recollection and replay");
    expect(skill).toContain("Conflicting bytes, identities, or lifecycle states block");
  });

  it("defines truthful terminal reports and completion requirements", async () => {
    const [skill, workflow] = await Promise.all([
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8")
    ]);

    expect(skill).toContain("COMPLETE | AWAITING_HUI_PREVIEW_APPROVAL | PARTIAL | BLOCKED");
    for (const field of [
      "Last completed stage",
      "Artifacts",
      "Verification evidence",
      "Continuation"
    ]) {
      expect(skill).toContain(field);
    }
    expect(skill).not.toContain("Next requirement");
    expect(skill).toContain("one exact approved image for every published exercise");
    expect(skill).toContain("npm run test:unit:coverage");
    expect(skill).toContain("npm run test:integration:coverage");
    expect(skill).toContain("npm run test:e2e");
    expect(skill).toContain("desktop and 390 CSS pixels");
    expect(skill).toContain("Use Ego Browser for interactive and visual QA");
    expect(skill).toContain("one isolated Ego Browser task space");
    expect(skill).toContain("test the requested interactions");
    expect(skill).toContain("capture desktop and mobile screenshots");
    expect(skill).toContain("inspect console errors");
    expect(skill).toContain("completeTaskSpace(task.id, { keep: false })");
    expect(skill).toContain("dedicated final Ego Browser operation");
    expect(skill).toContain("close the preview server");
    expect(skill).toContain("return `BLOCKED`");
    expect(skill).not.toContain("in-app browser");
    expect(skill).not.toContain("OpenCLI");
    expect(skill).not.toContain("opencli doctor");

    const partialLine = workflow.split("\n").find((line) => line.startsWith("* `PARTIAL`:"));
    const blockedLine = workflow.split("\n").find((line) => line.startsWith("* `BLOCKED`:"));
    expect(partialLine).toContain("final verification did not complete");
    expect(blockedLine).not.toContain("recapture-cap");
    expect(skill).toContain(
      "Use `PARTIAL` for a valid published routine whose final verification stage did not complete"
    );
  });

  it("records balanced NLPM trigger examples and enforces a perfect score", async () => {
    const [skill, spec] = await Promise.all([
      readFile(".agents/skills/publish-routine/SKILL.md", "utf8"),
      readFile(".nlpm-test/publish-routine.spec.md", "utf8")
    ]);

    expect(spec).toContain("artifact: .agents/skills/publish-routine/SKILL.md");
    expect(spec).toContain("type: skill");
    expect(spec).toContain("min_score: 100");
    const positive = spec.split("## Triggers On")[1].split("## Does Not Trigger On")[0]
      .split("\n").filter((line) => line.startsWith("- "));
    const negative = spec.split("## Does Not Trigger On")[1].split("## Frontmatter Valid")[0]
      .split("\n").filter((line) => line.startsWith("- "));
    expect(positive).toHaveLength(5);
    expect(negative).toHaveLength(7);

    const score = scoreSkillWithNlpmRubric(skill, "publish-routine");
    expect(score.penalties).toEqual([]);
    expect(score.exampleCount).toBe(3);
    expect(score.score).toBe(100);
  });
});
