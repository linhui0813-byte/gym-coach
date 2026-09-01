// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  renderRoutineDetail,
  renderRoutineNotFound,
  youtubeEmbedUrl,
  youtubeTimestampUrl
} from "../../src/detail.js";
import { curatorRoutineFixture, routineFixture } from "../helpers/routine-fixtures.js";

function published(overrides = {}) {
  return routineFixture({ status: "published", ...overrides });
}

describe("routine detail", () => {
  beforeEach(() => document.body.replaceChildren());

  it("discloses curator authorship and demonstration-only source authority", () => {
    const routine = curatorRoutineFixture({ status: "published" });
    routine.contentAuthority.approvalRef = "preview-approval:test";
    routine.contentAuthority.previewDigest = "b".repeat(64);
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector(".routine-authority").textContent).toContain(
      "Curator-authored routine by cto"
    );
    expect(container.querySelector(".routine-authority").textContent).toContain(
      "does not prescribe this programming"
    );
    expect(container.querySelector(".routine-source h2").textContent).toBe("Demonstration source and review");
    expect(container.querySelector(".review-note").textContent).toContain("Curator consistency reviewed");
  });

  it("renders reps, time, hold, distance, rest, rounds, and per-side work in order", () => {
    const routine = published({ format: "circuit" });
    const base = routine.blocks[0].exercises[0];
    routine.blocks[0].exercises = [
      { ...structuredClone(base), order: 1, name: "Squat", prescription: { mode: "reps", value: 10, unit: "reps", sets: 3, perSide: false } },
      { ...structuredClone(base), order: 2, name: "Step", prescription: { mode: "time", value: 40, unit: "seconds", sets: null, perSide: true } },
      { ...structuredClone(base), order: 3, name: "Plank", prescription: { mode: "hold", value: 30, unit: "seconds", sets: null, perSide: false } },
      { ...structuredClone(base), order: 4, name: "Carry", prescription: { mode: "distance", value: 100, unit: "meters", sets: null, perSide: false } }
    ];
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect([...container.querySelectorAll("[data-exercise]")].map((node) => node.textContent)).toEqual([
      "Squat3 sets × 10 repsRest 30 secWatch demonstration at 0:10",
      "Step40 seconds per sideRest 30 secWatch demonstration at 0:10",
      "PlankHold 30 secondsRest 30 secWatch demonstration at 0:10",
      "Carry100 metersRest 30 secWatch demonstration at 0:10"
    ]);
    expect(container.textContent).toContain("3 rounds");
    expect(container.textContent).toContain("60 sec between rounds");
  });

  it.each([
    ["straight_sets", "Straight sets"],
    ["circuit", "Circuit"],
    ["superset", "Superset"],
    ["interval", "Interval"],
    ["emom", "EMOM"],
    ["amrap", "AMRAP"],
    ["follow_along", "Follow along"]
  ])("labels the %s block format", (format, label) => {
    const container = document.createElement("section");

    renderRoutineDetail(container, published({ format }), { onBack() {} });

    expect(container.querySelector("[data-block-format]").textContent).toBe(label);
  });

  it("omits null values and renders untrusted strings literally", () => {
    const routine = published({ title: "<script>window.attacked=true</script>" });
    routine.blocks[0].durationSeconds = null;
    routine.blocks[0].restBetweenRoundsSeconds = null;
    routine.blocks[0].exercises[0].restAfterSeconds = null;
    routine.blocks[0].exercises[0].notes = null;
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector("h1").textContent).toBe("<script>window.attacked=true</script>");
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).not.toContain("null");
    expect(container.textContent).not.toContain("0 sec");
  });

  it("does not present edited video length as routine duration", () => {
    const container = document.createElement("section");

    renderRoutineDetail(container, published({ durationMinutes: 20 }), { onBack() {} });

    expect(container.querySelector(".detail-overview").textContent).not.toContain("20 min");
  });

  it("renders a source-only demonstration sequence without prescription text", () => {
    const routine = curatorRoutineFixture({ status: "published" });
    routine.contentAuthority.approvalRef = "preview-approval:fixture";
    routine.contentAuthority.previewDigest = "b".repeat(64);
    routine.durationMinutes = null;
    routine.goals = [];
    routine.blocks[0].format = "other";
    routine.blocks[0].repeatCount = null;
    routine.blocks[0].restBetweenRoundsSeconds = null;
    routine.blocks[0].formatConfig = {
      kind: "other",
      description: "Exercises appear in the observed video sequence; no set, round, or interval structure is prescribed."
    };
    routine.blocks[0].exercises[0].prescription = {
      mode: "source_only",
      value: null,
      unit: null,
      sets: null,
      perSide: false
    };
    routine.blocks[0].exercises[0].restAfterSeconds = null;
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector("[data-block-format]").textContent).toBe(
      "Exercises appear in the observed video sequence; no set, round, or interval structure is prescribed."
    );
    expect(container.querySelector(".exercise__prescription")).toBeNull();
    expect(container.querySelector(".exercise__rest")).toBeNull();
  });

  it("constructs embeds only for valid available video IDs", () => {
    expect(youtubeEmbedUrl("a1B2c3D4e5F")).toBe("https://www.youtube.com/embed/a1B2c3D4e5F");
    expect(youtubeEmbedUrl("bad/id")).toBeNull();

    const unavailable = published({ availability: "unavailable" });
    const embedDisabled = published({ availability: "embedding_disabled" });
    const container = document.createElement("section");
    renderRoutineDetail(container, unavailable, { onBack() {} });
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.textContent).toContain("Source video is unavailable");
    renderRoutineDetail(container, embedDisabled, { onBack() {} });
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.textContent).toContain("Embedding is disabled");
  });

  it.each([
    [0, "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=0s"],
    [83, "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=83s"],
    [3661, "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=3661s"],
    [86400, "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=86400s"]
  ])("constructs a canonical timestamp URL for %i seconds", (startSeconds, expected) => {
    expect(youtubeTimestampUrl("a1B2c3D4e5F", startSeconds)).toBe(expected);
  });

  it.each([
    ["bad/id", 10],
    ["short", 10],
    ["a1B2c3D4e5F", -1],
    ["a1B2c3D4e5F", 1.5],
    ["a1B2c3D4e5F", 86401]
  ])("rejects an invalid timestamp-link input", (videoId, startSeconds) => {
    expect(youtubeTimestampUrl(videoId, startSeconds)).toBeNull();
  });

  it("renders text-safe demonstration links with minute and hour labels", () => {
    const routine = published();
    const base = routine.blocks[0].exercises[0];
    routine.source.url = "https://malicious.example/watch?v=attacker";
    routine.blocks[0].exercises = [
      {
        ...structuredClone(base),
        order: 1,
        name: "<img src=x onerror=window.attacked=true>",
        evidence: { ...base.evidence, startSeconds: 83 }
      },
      {
        ...structuredClone(base),
        order: 2,
        name: "Long hold",
        evidence: { ...base.evidence, startSeconds: 3661 }
      }
    ];
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    const links = [...container.querySelectorAll(".exercise__demonstration")];
    expect(links.map(({ textContent }) => textContent)).toEqual([
      "Watch demonstration at 1:23",
      "Watch demonstration at 1:01:01"
    ]);
    expect(links.map(({ href }) => href)).toEqual([
      "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=83s",
      "https://www.youtube.com/watch?v=a1B2c3D4e5F&t=3661s"
    ]);
    expect(links.every(({ target, rel }) => target === "_blank" && rel === "noopener noreferrer")).toBe(true);
    expect(container.querySelector("img")).toBeNull();
  });

  it("renders an approved exercise image before the complete exercise content", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].notes = "Keep the chest tall.";
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");
    document.body.append(container);

    renderRoutineDetail(container, routine, { onBack() {} });

    const exercise = container.querySelector("[data-exercise='1']");
    const image = exercise.querySelector(".exercise__image");
    const trigger = exercise.querySelector(".exercise__image-trigger");
    const lightbox = container.querySelector(".exercise-lightbox");
    expect(exercise.classList).toContain("exercise--with-image");
    expect(exercise.firstElementChild.className).toBe("exercise__media");
    expect(exercise.lastElementChild.className).toBe("exercise__content");
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.type).toBe("button");
    expect(trigger.getAttribute("aria-label")).toBe("Enlarge image for Goblet squat");
    expect(image.getAttribute("src")).toBe("/media/exercises/safe-routine/1-1.png");
    expect(image.getAttribute("alt")).toBe("Exercise demonstration: Goblet squat");
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(image.getAttribute("decoding")).toBe("async");
    expect(image.getAttribute("width")).toBe("640");
    expect(image.getAttribute("height")).toBe("360");
    expect(lightbox.getAttribute("aria-labelledby")).toBe("exercise-lightbox-title");
    expect(lightbox.hasAttribute("open")).toBe(false);
    expect(lightbox.querySelector(".exercise-lightbox__image").hasAttribute("src")).toBe(false);
    expect(exercise.querySelector(".exercise__content").textContent).toContain(
      "Goblet squat10 repsRest 30 secHow to move: Keep the chest tall.Watch demonstration at 0:10"
    );
  });

  it("opens the approved full-resolution exercise image in a labeled lightbox", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");
    document.body.append(container);

    renderRoutineDetail(container, routine, { onBack() {} });
    container.querySelector(".exercise__image-trigger").click();

    const lightbox = container.querySelector(".exercise-lightbox");
    const enlargedImage = lightbox.querySelector(".exercise-lightbox__image");
    expect(lightbox.hasAttribute("open")).toBe(true);
    expect(lightbox.querySelector(".exercise-lightbox__title").textContent).toBe("Goblet squat");
    expect(enlargedImage.getAttribute("src")).toBe("/media/exercises/safe-routine/1-1.png");
    expect(enlargedImage.getAttribute("alt")).toBe("Exercise demonstration: Goblet squat");
  });

  it("closes the enlarged image, clears its transient source, and restores focus", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");
    document.body.append(container);

    renderRoutineDetail(container, routine, { onBack() {} });
    const trigger = container.querySelector(".exercise__image-trigger");
    trigger.focus();
    trigger.click();
    container.querySelector(".exercise-lightbox__close").click();

    const lightbox = container.querySelector(".exercise-lightbox");
    expect(lightbox.hasAttribute("open")).toBe(false);
    expect(lightbox.querySelector(".exercise-lightbox__image").hasAttribute("src")).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it("closes the enlarged image with Escape and restores focus", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");
    document.body.append(container);

    renderRoutineDetail(container, routine, { onBack() {} });
    const trigger = container.querySelector(".exercise__image-trigger");
    trigger.click();
    container.querySelector(".exercise-lightbox").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );

    const lightbox = container.querySelector(".exercise-lightbox");
    expect(lightbox.hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it("closes the enlarged image when the dialog backdrop is clicked", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");
    document.body.append(container);

    renderRoutineDetail(container, routine, { onBack() {} });
    const trigger = container.querySelector(".exercise__image-trigger");
    trigger.click();
    const lightbox = container.querySelector(".exercise-lightbox");
    lightbox.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(lightbox.hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it("renders an approved exercise image from the project deployment base path", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, {
      onBack() {},
      baseUrl: "/gym-coach/"
    });

    expect(container.querySelector(".exercise__image").getAttribute("src")).toBe(
      "/gym-coach/media/exercises/safe-routine/1-1.png"
    );
    expect(routine.blocks[0].exercises[0].demonstrationImage.src).toBe(
      "/media/exercises/safe-routine/1-1.png"
    );
  });

  it("removes a failed exercise image without removing its text or action", () => {
    const routine = published({ id: "safe-routine" });
    routine.blocks[0].exercises[0].demonstrationImage = {
      src: "/media/exercises/safe-routine/1-1.png",
      alt: "Exercise demonstration: Goblet squat"
    };
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });
    container.querySelector(".exercise__image").dispatchEvent(new Event("error"));

    const exercise = container.querySelector("[data-exercise='1']");
    expect(exercise.classList).not.toContain("exercise--with-image");
    expect(exercise.querySelector(".exercise__media")).toBeNull();
    expect(exercise.querySelector("h4").textContent).toBe("Goblet squat");
    expect(exercise.querySelector(".exercise__demonstration").textContent).toBe(
      "Watch demonstration at 0:10"
    );
  });

  it.each([
    {
      reason: "missing evidence",
      videoId: "a1B2c3D4e5F",
      evidence: null
    },
    {
      reason: "missing timestamp",
      videoId: "a1B2c3D4e5F",
      evidence: { startSeconds: null, endSeconds: 40, confidence: "high" }
    },
    {
      reason: "invalid timestamp",
      videoId: "a1B2c3D4e5F",
      evidence: { startSeconds: -1, endSeconds: 40, confidence: "high" }
    },
    {
      reason: "invalid video ID",
      videoId: "bad/id",
      evidence: { startSeconds: 10, endSeconds: 40, confidence: "high" }
    }
  ])("omits the demonstration link for $reason", ({ evidence, videoId }) => {
    const routine = published();
    routine.source.videoId = videoId;
    routine.blocks[0].exercises[0].evidence = evidence;
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector(".exercise__demonstration")).toBeNull();
    expect(container.textContent).not.toContain("Watch demonstration");
  });

  it("labels a source-grounded movement cue and renders untrusted note text literally", () => {
    const routine = published();
    routine.blocks[0].exercises[0].notes = "Start tall, then squat. <img src=x onerror=window.attacked=true>";
    const container = document.createElement("section");

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector(".exercise__notes-label").textContent).toBe("How to move");
    expect(container.querySelector(".exercise__notes-cue").textContent).toBe(
      "Start tall, then squat. <img src=x onerror=window.attacked=true>"
    );
    expect(container.querySelector("img")).toBeNull();

    routine.blocks[0].exercises[0].notes = null;
    renderRoutineDetail(container, routine, { onBack() {} });
    expect(container.querySelector(".exercise__notes-label")).toBeNull();
    expect(container.querySelector(".exercise__notes-cue")).toBeNull();
    expect(container.textContent).not.toContain("How to move");
  });
  it("labels Qwen evidence review without claiming human review", () => {
    const routine = published();
    const container = document.createElement("section");
    routine.review.reviewedBy = "Qwen through cc-suite";

    renderRoutineDetail(container, routine, { onBack() {} });

    expect(container.querySelector(".review-note").textContent).toContain("Qwen reviewed 2026-08-20");
    expect(container.querySelector(".review-note").textContent).not.toContain("Human reviewed");
  });

  it("renders an actionable not-found state", () => {
    const container = document.createElement("section");

    renderRoutineNotFound(container, "missing-routine", { onBack() {} });

    expect(container.textContent).toContain("Routine not found");
    expect(container.querySelector("button").textContent).toBe("Back to catalog");
  });
});
