import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const acceptedDecisionFiles = [
  "0000-use-madr.md",
  "0001-use-static-vite-client-architecture.md",
  "0002-build-catalog-from-reviewed-json.md",
  "0004-enforce-source-and-embed-security-boundaries.md",
  "0007-preserve-source-unknown-prescriptions.md",
  "0008-accept-explicit-publication-without-approval-basis.md",
  "0009-load-youtube-thumbnails-for-routine-cards.md",
  "0016-bound-qwen-reviews-and-contract-repairs.md",
  "0017-publish-static-app-with-cloudflare-pages.md",
  "0018-add-curator-authored-routine-publication-path.md",
  "0019-require-production-faithful-preview-before-promotion.md",
  "0020-bound-exact-source-evidence-recovery.md",
  "0021-correct-one-captured-frame-semantic-mismatch.md",
  "0022-repair-one-unaccepted-semantic-correction.md",
  "0023-amend-one-rejected-preview-after-bounded-reobservation.md",
  "0024-preserve-unrepresentable-source-goals.md",
  "0025-amend-one-rejected-preview-with-missing-leading-exercise.md",
  "0028-build-personal-workouts-from-source-exercises.md",
  "0029-sync-private-workouts-with-google-and-firebase.md",
  "0030-allow-owner-confirmed-workout-deletion.md",
  "0031-allow-private-workout-ordering.md",
  "0032-add-approved-exercise-illustrations.md"
];
const supersededDecisionFiles = [
  "0003-keep-fitness-extraction-read-only.md",
  "0006-use-qwen-evidence-review-for-routines.md",
  "0010-publish-approved-local-exercise-stills.md",
  "0011-capture-exercise-still-candidates-automatically.md",
  "0012-bind-exercise-stills-by-order.md",
  "0013-authorize-exact-video-visual-observation.md",
  "0014-complete-publish-routine-under-standing-delegation.md",
  "0015-publish-static-app-publicly-with-sites.md"
];
const proposedDecisionFiles = [
  "0005-capture-official-youtube-transcripts-with-ego-browser.md",
  "0026-capture-reviewed-point-timestamps.md",
  "0027-use-grok-for-new-evidence-reviews.md"
];
const expectedDecisionFiles = [
  ...acceptedDecisionFiles,
  ...supersededDecisionFiles,
  ...proposedDecisionFiles
].sort();

describe("architecture decision record policy", () => {
  it("gives every Codex session concise project and MADR routing instructions", async () => {
    const [agents, projectReadme, contentWorkflow, gitignore] = await Promise.all([
      readFile("AGENTS.md", "utf8"),
      readFile("README.md", "utf8"),
      readFile("docs/content-workflow.md", "utf8"),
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
    expect(projectReadme).toContain("content/exercise-media.json");
    expect(contentWorkflow).toContain("private-inputs/prepublish-previews/<routine-id>/");
    expect(contentWorkflow).not.toContain("capturedAtSeconds");
    expect(contentWorkflow).toContain("ordered media and crop descriptors");
    expect(contentWorkflow).toContain("npm run prepublish:approve");
    expect(contentWorkflow).toContain("SHA-256");
    expect(contentWorkflow).toContain('approvalMode: "direct_hui"');
    expect(contentWorkflow).toContain("Capture private exercise-still candidates from the reviewed draft");
    expect(contentWorkflow).toContain("Production-faithful pre-publication preview");
    expect(projectReadme).toContain("the static public application never captures frames");
    expect(gitignore).toContain("public/media/exercises/");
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
      expect(record).toMatch(/^date: \d{4}-\d{2}-\d{2}$/m);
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
    }
    expect(await readFile("docs/decisions/0003-keep-fitness-extraction-read-only.md", "utf8"))
      .toContain("superseded-by: 0006-use-qwen-evidence-review-for-routines.md");
    expect(await readFile("docs/decisions/0010-publish-approved-local-exercise-stills.md", "utf8"))
      .toContain("superseded-by: 0011-capture-exercise-still-candidates-automatically.md");
    expect(await readFile("docs/decisions/0011-capture-exercise-still-candidates-automatically.md", "utf8"))
      .toContain("superseded-by: 0012-bind-exercise-stills-by-order.md");
    expect(await readFile("docs/decisions/0012-bind-exercise-stills-by-order.md", "utf8"))
      .toContain("superseded-by: 0014-complete-publish-routine-under-standing-delegation.md");
    expect(await readFile("docs/decisions/0013-authorize-exact-video-visual-observation.md", "utf8"))
      .toContain("superseded-by: 0014-complete-publish-routine-under-standing-delegation.md");
    expect(await readFile("docs/decisions/0006-use-qwen-evidence-review-for-routines.md", "utf8"))
      .toContain("superseded-by: 0016-bound-qwen-reviews-and-contract-repairs.md");
    expect(await readFile("docs/decisions/0014-complete-publish-routine-under-standing-delegation.md", "utf8"))
      .toContain("superseded-by: 0016-bound-qwen-reviews-and-contract-repairs.md");

    const qwenDecision = await readFile(
      "docs/decisions/0006-use-qwen-evidence-review-for-routines.md",
      "utf8"
    );
    expect(qwenDecision).toContain("No human routine review is required");
    expect(qwenDecision).toContain("status: superseded");
    expect(qwenDecision).toContain("Qwen through cc-suite");
    expect(qwenDecision).toContain("fails closed");
    expect(qwenDecision).toContain("deterministic promotion");
    expect(qwenDecision).toContain("supersedes: 0003-keep-fitness-extraction-read-only.md");
    expect(qwenDecision).not.toContain("supersedes: 0002-build-catalog-from-reviewed-json.md");

    const boundedQwenDecision = await readFile(
      "docs/decisions/0016-bound-qwen-reviews-and-contract-repairs.md",
      "utf8"
    );
    expect(boundedQwenDecision).toContain("status: accepted");
    expect(boundedQwenDecision).toContain("decision-makers: Hui");
    expect(boundedQwenDecision).toContain("consulted: Qwen Code through cc-suite; cto");
    expect(boundedQwenDecision).toContain(
      "supersedes: 0006-use-qwen-evidence-review-for-routines.md, 0014-complete-publish-routine-under-standing-delegation.md"
    );
    expect(boundedQwenDecision).toContain("at most two evidence-review calls");
    expect(boundedQwenDecision).toContain("at most two contract-repair completions");
    expect(boundedQwenDecision).toContain("absolute maximum of four Qwen completions");
    expect(boundedQwenDecision).toContain("identical failure signature");
    expect(boundedQwenDecision).toContain("semantic delta");
    expect(boundedQwenDecision).toContain("no human reviewer fallback");

    const previewDecision = await readFile(
      "docs/decisions/0019-require-production-faithful-preview-before-promotion.md",
      "utf8"
    );
    expect(previewDecision).toContain("status: accepted");
    expect(previewDecision).toContain("one designated human checkpoint");

    const evidenceRecoveryDecision = await readFile(
      "docs/decisions/0020-bound-exact-source-evidence-recovery.md",
      "utf8"
    );
    expect(evidenceRecoveryDecision).toContain("status: accepted");
    expect(evidenceRecoveryDecision).toContain("NEEDS_OBSERVATION");
    expect(evidenceRecoveryDecision).toContain("INSUFFICIENT_EVIDENCE");
    expect(evidenceRecoveryDecision).toContain("one transcript or caption extraction");
    expect(evidenceRecoveryDecision).toContain("one observation-based extraction");
    expect(evidenceRecoveryDecision).toContain("ADR 0019");

    const semanticCorrectionDecision = await readFile(
      "docs/decisions/0021-correct-one-captured-frame-semantic-mismatch.md",
      "utf8"
    );
    expect(semanticCorrectionDecision).toContain("status: accepted");
    expect(semanticCorrectionDecision).toContain("consulted: Qwen Code through cc-suite; cto");
    expect(semanticCorrectionDecision).toContain(
      "partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0019-require-production-faithful-preview-before-promotion.md"
    );
    expect(semanticCorrectionDecision).toContain("captured_frame_semantic_correction");
    expect(semanticCorrectionDecision).toContain(
      "one initial media-capture run and at most two named recapture passes"
    );
    expect(semanticCorrectionDecision).toContain("one conditional target-only fourth invocation");
    expect(semanticCorrectionDecision).toContain("absolute maximum of four Qwen completions");
    expect(semanticCorrectionDecision).toContain("does not authorize five general recaptures");
    expect(boundedQwenDecision).toContain(
      "partially-superseded-by: 0021-correct-one-captured-frame-semantic-mismatch.md"
    );
    expect(previewDecision).toContain(
      "partially-superseded-by: 0021-correct-one-captured-frame-semantic-mismatch.md"
    );
    const semanticCorrectionRepairDecision = await readFile(
      "docs/decisions/0022-repair-one-unaccepted-semantic-correction.md",
      "utf8"
    );
    expect(semanticCorrectionRepairDecision).toContain("status: accepted");
    expect(semanticCorrectionRepairDecision).toContain(
      "partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0021-correct-one-captured-frame-semantic-mismatch.md"
    );
    expect(boundedQwenDecision).toContain(
      "0022-repair-one-unaccepted-semantic-correction.md"
    );
    expect(semanticCorrectionDecision).toContain(
      "partially-superseded-by: 0022-repair-one-unaccepted-semantic-correction.md"
    );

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
    for (const file of proposedDecisionFiles) {
      const proposed = await readFile(`docs/decisions/${file}`, "utf8");
      expect(proposed).toContain("status: proposed");
      expect(proposed).toContain("decision-makers: Hui");
    }

    const transcriptProposal = await readFile(
      "docs/decisions/0005-capture-official-youtube-transcripts-with-ego-browser.md",
      "utf8"
    );
    expect(transcriptProposal).toContain("Ego Browser");

    const unrepresentableGoalsDecision = await readFile(
      "docs/decisions/0024-preserve-unrepresentable-source-goals.md",
      "utf8"
    );
    expect(unrepresentableGoalsDecision).toContain("status: accepted");
    expect(unrepresentableGoalsDecision).toContain("decision-makers: Hui");
    expect(unrepresentableGoalsDecision).toContain(
      "partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md"
    );
    expect(unrepresentableGoalsDecision).toContain(
      "goals that cannot be represented by the controlled vocabulary"
    );
    expect(unrepresentableGoalsDecision).toContain("`--result-format json-object`");
    expect(boundedQwenDecision).toContain(
      "0024-preserve-unrepresentable-source-goals.md"
    );

    expect(semanticCorrectionRepairDecision).toContain(
      "one audited repair of the same unaccepted correction"
    );
    expect(semanticCorrectionRepairDecision).toContain(
      "one third and final evidence-review call"
    );
    expect(semanticCorrectionRepairDecision).toContain(
      "absolute four-completion ceiling"
    );

    const previewAmendmentDecision = await readFile(
      "docs/decisions/0023-amend-one-rejected-preview-after-bounded-reobservation.md",
      "utf8"
    );
    expect(previewAmendmentDecision).toContain("status: accepted");
    expect(previewAmendmentDecision).toContain("rejected_preview_evidence_amendment");
    expect(previewAmendmentDecision).toContain("one fourth and final evidence-review call");
    expect(previewAmendmentDecision).toContain("one target-only fifth browser-capture invocation");
    expect(previewAmendmentDecision).toContain("transient screenshots");
    expect(previewAmendmentDecision).toContain(
      "partially-supersedes: 0016-bound-qwen-reviews-and-contract-repairs.md, 0019-require-production-faithful-preview-before-promotion.md, 0021-correct-one-captured-frame-semantic-mismatch.md, 0022-repair-one-unaccepted-semantic-correction.md"
    );
    expect(boundedQwenDecision).toContain(
      "0023-amend-one-rejected-preview-after-bounded-reobservation.md"
    );
    expect(previewDecision).toContain(
      "0023-amend-one-rejected-preview-after-bounded-reobservation.md"
    );
    expect(semanticCorrectionDecision).toContain(
      "0023-amend-one-rejected-preview-after-bounded-reobservation.md"
    );
    expect(semanticCorrectionRepairDecision).toContain(
      "partially-superseded-by: 0023-amend-one-rejected-preview-after-bounded-reobservation.md"
    );

    const exerciseStillProposal = await readFile(
      "docs/decisions/0010-publish-approved-local-exercise-stills.md",
      "utf8"
    );
    expect(exerciseStillProposal).toContain("explicitly approved, user-provided local still images");
    expect(exerciseStillProposal).toContain("data/routines/");
    expect(exerciseStillProposal).toContain("will not capture, download, or infer still images automatically");

    const automaticCaptureProposal = await readFile(
      "docs/decisions/0011-capture-exercise-still-candidates-automatically.md",
      "utf8"
    );
    expect(automaticCaptureProposal).toContain("status: superseded");
    expect(automaticCaptureProposal).toContain(
      "supersedes: 0010-publish-approved-local-exercise-stills.md"
    );
    expect(automaticCaptureProposal).toContain("official YouTube embed");
    expect(automaticCaptureProposal).toContain("never publishes automatically");
    expect(automaticCaptureProposal).toContain("Hui must inspect and approve the exact generated bytes");
    expect(automaticCaptureProposal).toContain("manual path remains available");
    expect(automaticCaptureProposal).toContain("Failure is per-exercise and fail-closed");
    expect(automaticCaptureProposal).toContain("local fixture pages");
    expect(automaticCaptureProposal).toContain("explicit permission to reuse the source video frames");

    const orderBindingProposal = await readFile(
      "docs/decisions/0012-bind-exercise-stills-by-order.md",
      "utf8"
    );
    expect(orderBindingProposal).toContain("status: superseded");
    expect(orderBindingProposal).toContain(
      "supersedes: 0011-capture-exercise-still-candidates-automatically.md"
    );
    expect(orderBindingProposal).toContain("block order and exercise order");
    expect(orderBindingProposal).toContain("does not require `capturedAtSeconds`");
    expect(orderBindingProposal).toContain("exact approved image SHA-256");
    expect(orderBindingProposal).toContain(
      "This decision supersedes ADR 0011"
    );

    const visualObservationProposal = await readFile(
      "docs/decisions/0013-authorize-exact-video-visual-observation.md",
      "utf8"
    );
    expect(visualObservationProposal).toContain("status: superseded");
    expect(visualObservationProposal).toContain(
      "Hui explicitly authorizes visual observation of one exact video"
    );
    expect(visualObservationProposal).toContain("one bounded Ego Browser observation run");
    expect(visualObservationProposal).toContain("play the exact video from start to finish");
    expect(visualObservationProposal).toContain(
      "private-inputs/<video-id>--manual-observation.md"
    );
    expect(visualObservationProposal).toContain(
      "Transient rendered frames may be inspected only inside the authorized task space"
    );
    expect(visualObservationProposal).toContain(
      "another source, a second observation run, video or audio download, retained screenshots, frame reuse, or publication"
    );
    expect(visualObservationProposal).toContain("Qwen evidence review remains required");

    const standingDelegationDecision = await readFile(
      "docs/decisions/0014-complete-publish-routine-under-standing-delegation.md",
      "utf8"
    );
    expect(standingDelegationDecision).toContain("status: superseded");
    expect(standingDelegationDecision).toContain(
      "superseded-by: 0016-bound-qwen-reviews-and-contract-repairs.md"
    );
    expect(standingDelegationDecision).toContain("decision-makers: Hui");
    expect(standingDelegationDecision).toContain(
      "one complete local publication run without later permission questions"
    );
    expect(standingDelegationDecision).toContain("one bounded Ego Browser observation run");
    expect(standingDelegationDecision).toContain(
      "one initial media-capture run and at most two named recapture passes"
    );
    expect(standingDelegationDecision).toContain('approvalMode: `delegated_cto`');
    expect(standingDelegationDecision).toContain("cto under Hui publication delegation");
    expect(standingDelegationDecision).toContain(
      "operational authorization, not a copyright or licensing claim"
    );
    expect(standingDelegationDecision).toContain("exactly one read-only Qwen review");
    expect(standingDelegationDecision).toContain(
      "commit, push, pull request, merge, and deployment remain separately unauthorized"
    );

    const boundedQwenDecisionAgain = await readFile(
      "docs/decisions/0016-bound-qwen-reviews-and-contract-repairs.md",
      "utf8"
    );
    expect(boundedQwenDecisionAgain).toContain("status: accepted");
    expect(boundedQwenDecisionAgain).toContain("decision-makers: Hui");
    expect(boundedQwenDecisionAgain).toContain("`goals: []`");
    expect(boundedQwenDecisionAgain).toContain("one goal-only corrected review");
    expect(boundedQwenDecisionAgain).toContain("at most two evidence-review calls");
    expect(boundedQwenDecisionAgain).toContain("at most two contract-repair completions");
    expect(boundedQwenDecisionAgain).toContain(
      "commit, push, pull request, merge, and deployment require separate authority"
    );

    const publicHostingDecision = await readFile(
      "docs/decisions/0015-publish-static-app-publicly-with-sites.md",
      "utf8"
    );
    expect(publicHostingDecision).toContain("status: superseded");
    expect(publicHostingDecision).toContain(
      "superseded-by: 0017-publish-static-app-with-cloudflare-pages.md"
    );
    expect(publicHostingDecision).toContain("decision-makers: Hui");
    expect(publicHostingDecision).toContain(
      "Publish the existing Sites project publicly, then attach a custom domain"
    );
    expect(publicHostingDecision).toContain("private GitHub repository");
    expect(publicHostingDecision).toContain("source credentials remain transient");
    expect(publicHostingDecision).toContain("Cloudflare Pages remains the documented fallback");
    expect(publicHostingDecision).toContain("deployment-on-push behavior");

    const cloudflarePagesDecision = await readFile(
      "docs/decisions/0017-publish-static-app-with-cloudflare-pages.md",
      "utf8"
    );
    expect(cloudflarePagesDecision).toContain("status: accepted");
    expect(cloudflarePagesDecision).toContain("decision-makers: Hui");
    expect(cloudflarePagesDecision).toContain("consulted: Qwen Code through cc-suite; cto");
    expect(cloudflarePagesDecision).toContain(
      "supersedes: 0015-publish-static-app-publicly-with-sites.md"
    );
    expect(cloudflarePagesDecision).toContain("private GitHub repository");
    expect(cloudflarePagesDecision).toContain("`main` as its production branch");
    expect(cloudflarePagesDecision).toContain("`npm run build` as its build command");
    expect(cloudflarePagesDecision).toContain("`dist/client` as its build output directory");
    expect(cloudflarePagesDecision).toContain("must not add Pages Functions");
    expect(cloudflarePagesDecision).toContain("generated `pages.dev` address");
  });
});
