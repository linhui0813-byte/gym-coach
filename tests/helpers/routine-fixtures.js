export const VIDEO_ID = "a1B2c3D4e5F";
export const INPUT_TEXT = "Authorized reviewer notes at 00:10 and 00:40.";

const formatConfigs = {
  straight_sets: { kind: "straight_sets", sets: 3 },
  circuit: { kind: "circuit", rounds: 3 },
  superset: { kind: "superset", rounds: 3 },
  interval: { kind: "interval", workSeconds: 40, restSeconds: 20, rounds: 4 },
  emom: { kind: "emom", minutes: 10, assignmentsPerMinute: 1 },
  amrap: { kind: "amrap", timeCapSeconds: 600 },
  follow_along: { kind: "follow_along", totalDurationSeconds: 900 },
  other: { kind: "other", description: "Reviewer-described sequence" }
};

export function routineFixture(overrides = {}) {
  const {
    format = "circuit",
    availability = "available",
    inputSha256 = "0".repeat(64),
    blocks: blockOverride,
    review: reviewOverride,
    id = `${format}-routine`,
    status = "draft",
    title = `${format.replaceAll("_", " ")} routine`,
    ...routineOverrides
  } = overrides;
  const review = status === "draft" || status === "needs_transcript" || status === "rejected"
    ? null
    : {
        reviewedBy: "Hui",
        reviewedAt: "2026-08-20T12:00:00+08:00",
        reviewKind: "source_evidence",
        sourceMatch: "verified",
        availabilityWarningAcknowledged: availability === "embedding_disabled",
        notes: "Checked against authorized notes."
      };

  const blocks = blockOverride ?? [
      {
        order: 1,
        name: "Main block",
        phase: "main",
        format,
        repeatCount: 3,
        durationSeconds: format === "amrap" ? 600 : null,
        restBetweenRoundsSeconds: 60,
        formatConfig: structuredClone(formatConfigs[format]),
        exercises: [
          {
            order: 1,
            name: "Goblet squat",
            aliases: ["dumbbell squat"],
            prescription: {
              mode: "reps",
              value: 10,
              unit: "reps",
              sets: format === "straight_sets" ? 3 : null,
              perSide: false
            },
            restAfterSeconds: 30,
            notes: null,
            evidence: {
              startSeconds: 10,
              endSeconds: 40,
              confidence: "high"
            }
          }
        ]
      }
    ];

  return {
    schemaVersion: 3,
    id,
    status,
    title,
    summary: "A reviewed fixture routine.",
    durationMinutes: 20,
    difficulty: {
      level: "beginner",
      basis: "reviewer_rubric",
      notes: "Uses a small exercise selection."
    },
    workoutType: "full-body",
    goals: ["strength"],
    muscleGroups: ["quadriceps"],
    equipment: ["dumbbell"],
    blocks,
    contentAuthority: {
      mode: "source_evidenced"
    },
    source: {
      platform: "youtube",
      videoId: VIDEO_ID,
      url: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
      videoTitle: "Fixture source video",
      channelName: "Fixture channel",
      availability,
      checkedAt: "2026-08-20"
    },
    provenance: {
      inputType: "authorized_notes",
      inputSha256,
      extractorVersion: "routine-extractor-v1",
      extractedAt: "2026-08-20T11:00:00+08:00",
      warnings: []
    },
    review: reviewOverride ?? review,
    ...routineOverrides
  };
}

export function curatorRoutineFixture(overrides = {}) {
  const routine = routineFixture({
    id: "curator-arm-routine",
    status: "reviewed",
    title: "Curator arm routine",
    contentAuthority: {
      mode: "curator_authored",
      author: "cto",
      authoredAt: "2026-08-31T09:07:00+08:00",
      specificationSha256: "a".repeat(64),
      approvalRef: null,
      previewDigest: null,
      disclosure: "Curator-authored routine by cto. The linked video demonstrates movements but does not prescribe this programming."
    },
    provenance: {
      inputType: "curator_spec",
      inputSha256: "a".repeat(64),
      extractorVersion: "curator-import-v1",
      extractedAt: "2026-08-31T09:10:00+08:00",
      warnings: []
    },
    review: {
      reviewedBy: "Qwen through cc-suite",
      reviewedAt: "2026-08-31T09:15:00+08:00",
      reviewKind: "curator_consistency",
      sourceMatch: "demonstration_only",
      availabilityWarningAcknowledged: false,
      notes: "Qwen curator consistency review fixture approved this draft."
    }
  });
  return { ...routine, ...overrides };
}

export function sourceRegistry(overrides = {}) {
  return {
    registryVersion: 1,
    sources: [
      {
        platform: "youtube",
        videoId: VIDEO_ID,
        canonicalUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
        status: "approved",
        approvalBasis: "creator_authorized_notes",
        approvedBy: "Hui",
        approvedAt: "2026-08-20",
        evidenceRef: "private-evidence:fixture-source",
        allowMultipleRoutines: false,
        ...overrides
      }
    ]
  };
}

export function extractionEnvelope(candidate = routineFixture()) {
  return {
    status: "READY_FOR_REVIEW",
    candidate,
    warnings: []
  };
}
