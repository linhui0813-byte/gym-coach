import { publicPath } from "./public-path.js";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const formatLabels = {
  straight_sets: "Straight sets",
  circuit: "Circuit",
  superset: "Superset",
  interval: "Interval",
  emom: "EMOM",
  amrap: "AMRAP",
  follow_along: "Follow along",
  other: "Other"
};

function element(tagName, { className, text } = {}) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onClick) {
  const node = element("button", { className: "button button--secondary", text });
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export function createExerciseLightbox(id = "exercise-lightbox") {
  const dialog = element("dialog", { className: "exercise-lightbox" });
  dialog.id = id;
  dialog.setAttribute("aria-labelledby", `${id}-title`);

  const surface = element("div", { className: "exercise-lightbox__surface" });
  const header = element("div", { className: "exercise-lightbox__header" });
  const title = element("h2", { className: "exercise-lightbox__title" });
  title.id = `${id}-title`;
  const closeButton = element("button", {
    className: "exercise-lightbox__close",
    text: "Close enlarged image"
  });
  closeButton.type = "button";
  closeButton.setAttribute("autofocus", "");
  const image = element("img", { className: "exercise-lightbox__image" });

  let returnFocus = null;

  function cleanup() {
    image.removeAttribute("src");
    image.alt = "";
    title.textContent = "";
    const trigger = returnFocus;
    returnFocus = null;
    trigger?.focus();
  }

  function close() {
    if (!dialog.hasAttribute("open")) return;
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      cleanup();
    }
  }

  closeButton.addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("close", cleanup);
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", (event) => {
    const phoneImage = window.matchMedia?.("(max-width: 38rem), (max-height: 38rem) and (pointer: coarse)")?.matches;
    if (event.target === dialog || phoneImage && (event.target === image || event.target === surface)) close();
  });

  header.append(title, closeButton);
  surface.append(header, image);
  dialog.append(surface);

  return {
    dialog,
    close,
    open({ src, alt, exerciseName }, trigger) {
      returnFocus = trigger;
      title.textContent = exerciseName;
      image.src = src;
      image.alt = alt;
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
      closeButton.focus();
    }
  };
}

export function youtubeEmbedUrl(videoId) {
  return VIDEO_ID.test(String(videoId)) ? `https://www.youtube.com/embed/${videoId}` : null;
}

export function youtubeTimestampUrl(videoId, startSeconds) {
  if (!VIDEO_ID.test(String(videoId))) return null;
  if (!Number.isInteger(startSeconds) || startSeconds < 0 || startSeconds > 86400) return null;
  return `https://www.youtube.com/watch?v=${videoId}&t=${startSeconds}s`;
}

function timestampLabel(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function prescriptionText(prescription) {
  const side = prescription.perSide ? " per side" : "";
  if (prescription.mode === "source_only" || prescription.value === null) return null;
  if (prescription.mode === "reps") {
    const reps = `${prescription.value} reps${side}`;
    return prescription.sets === null ? reps : `${prescription.sets} sets × ${reps}`;
  }
  if (prescription.mode === "hold") return `Hold ${prescription.value} seconds${side}`;
  return `${prescription.value} ${prescription.unit}${side}`;
}

function blockSummary(block) {
  const details = [];
  if (Number.isInteger(block.formatConfig.rounds)) details.push(`${block.formatConfig.rounds} rounds`);
  if (Number.isInteger(block.formatConfig.sets)) details.push(`${block.formatConfig.sets} sets`);
  if (block.durationSeconds !== null) details.push(`${block.durationSeconds} sec total`);
  if (block.restBetweenRoundsSeconds !== null) {
    details.push(`${block.restBetweenRoundsSeconds} sec between rounds`);
  }
  return details;
}

function renderExercise(exercise, videoId, baseUrl, onEnlargeImage) {
  const item = element("li", { className: "exercise" });
  item.dataset.exercise = String(exercise.order);
  const content = element("div", { className: "exercise__content" });
  content.append(element("h4", { text: exercise.name }));
  const prescription = prescriptionText(exercise.prescription);
  if (prescription) content.append(element("p", { className: "exercise__prescription", text: prescription }));
  if (exercise.restAfterSeconds !== null) {
    content.append(element("p", { className: "exercise__rest", text: `Rest ${exercise.restAfterSeconds} sec` }));
  }
  if (exercise.notes) {
    const notes = element("p", { className: "exercise__notes" });
    notes.append(
      element("strong", { className: "exercise__notes-label", text: "How to move" }),
      document.createTextNode(": "),
      element("span", { className: "exercise__notes-cue", text: exercise.notes })
    );
    content.append(notes);
  }
  const startSeconds = exercise.evidence?.startSeconds;
  const timestampUrl = youtubeTimestampUrl(videoId, startSeconds);
  if (timestampUrl) {
    const link = element("a", {
      className: "exercise__demonstration",
      text: `Watch demonstration at ${timestampLabel(startSeconds)}`
    });
    link.href = timestampUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    content.append(link);
  }

  if (exercise.demonstrationImage) {
    const media = element("div", { className: "exercise__media" });
    const trigger = element("button", { className: "exercise__image-trigger" });
    trigger.type = "button";
    trigger.setAttribute("aria-label", `Enlarge image for ${exercise.name}`);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", "exercise-lightbox");
    const image = element("img", { className: "exercise__image" });
    const imageSrc = publicPath(exercise.demonstrationImage.src, baseUrl);
    image.src = imageSrc;
    image.alt = exercise.demonstrationImage.alt;
    image.width = 640;
    image.height = 360;
    image.setAttribute("loading", "lazy");
    image.setAttribute("decoding", "async");
    image.addEventListener("error", () => {
      media.remove();
      item.classList.remove("exercise--with-image");
    });
    const hint = element("span", { className: "exercise__image-hint", text: "View larger" });
    hint.setAttribute("aria-hidden", "true");
    trigger.addEventListener("click", () => {
      onEnlargeImage(
        {
          src: imageSrc,
          alt: exercise.demonstrationImage.alt,
          exerciseName: exercise.name
        },
        trigger
      );
    });
    trigger.append(image, hint);
    media.append(trigger);
    item.classList.add("exercise--with-image");
    item.append(media);
  }
  item.append(content);
  return item;
}

function renderBlock(block, videoId, baseUrl, onEnlargeImage) {
  const section = element("section", { className: "routine-block" });
  section.append(element("h3", { text: block.name }));
  const format = element("p", {
    className: "routine-block__format",
    text: block.format === "other" && block.formatConfig?.description
      ? block.formatConfig.description
      : formatLabels[block.format]
  });
  format.dataset.blockFormat = block.format;
  section.append(format);
  const summary = blockSummary(block);
  if (summary.length > 0) section.append(element("p", { className: "routine-block__summary", text: summary.join(" · ") }));
  const exercises = element("ol", { className: "exercise-list" });
  for (const exercise of [...block.exercises].sort((left, right) => left.order - right.order)) {
    exercises.append(renderExercise(exercise, videoId, baseUrl, onEnlargeImage));
  }
  section.append(exercises);
  return section;
}

function sourceAvailability(routine, sourceSection) {
  if (routine.source.availability === "available") {
    const embedUrl = youtubeEmbedUrl(routine.source.videoId);
    if (embedUrl) {
      const frame = document.createElement("iframe");
      frame.className = "video-frame";
      frame.src = embedUrl;
      frame.title = `YouTube video: ${routine.source.videoTitle}`;
      frame.loading = "lazy";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow = "encrypted-media; picture-in-picture";
      frame.allowFullscreen = true;
      sourceSection.append(frame);
      return;
    }
  }

  const messages = {
    unavailable: "Source video is unavailable. Use the original link to check its current status.",
    embedding_disabled: "Embedding is disabled for this source. Open the original video instead.",
    unknown: "Source availability has not been confirmed."
  };
  sourceSection.append(
    element("p", {
      className: "availability-notice",
      text: messages[routine.source.availability] ?? "Source playback is unavailable."
    })
  );
}

function renderSource(routine) {
  const section = element("section", { className: "routine-source" });
  const curatorAuthored = routine.contentAuthority?.mode === "curator_authored";
  const reviewLabel = curatorAuthored
    ? "Curator consistency reviewed"
    : routine.review.reviewedBy === "Qwen through cc-suite"
      ? "Qwen reviewed"
      : "Reviewed";
  section.append(element("h2", {
    text: curatorAuthored ? "Demonstration source and review" : "Source and review"
  }));
  section.append(
    element("p", {
      text: `${routine.source.videoTitle} by ${routine.source.channelName} · checked ${routine.source.checkedAt}`
    })
  );
  sourceAvailability(routine, section);
  const link = element("a", { className: "source-link", text: "Open original video" });
  link.href = routine.source.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  section.append(link);
  section.append(
    element("p", {
      className: "review-note",
      text: `${reviewLabel} ${routine.review.reviewedAt.slice(0, 10)} · ${routine.provenance.inputType.replaceAll("_", " ")}`
    })
  );
  return section;
}

export function renderRoutineDetail(
  container,
  routine,
  { onBack, baseUrl = import.meta.env.BASE_URL }
) {
  const fragment = document.createDocumentFragment();
  const hasExerciseImage = routine.blocks.some((block) =>
    block.exercises.some((exercise) => Boolean(exercise.demonstrationImage))
  );
  const lightbox = hasExerciseImage ? createExerciseLightbox() : null;
  fragment.append(button("Back to catalog", onBack));

  const header = element("header", { className: "routine-detail__header" });
  const curatorAuthored = routine.contentAuthority?.mode === "curator_authored";
  header.append(
    element("p", {
      className: "eyebrow",
      text: curatorAuthored ? "Curator-authored routine" : "Reviewed routine"
    }),
    element("h1", { text: routine.title }),
    element("p", { className: "hero__lede", text: routine.summary })
  );
  if (curatorAuthored) {
    header.append(element("p", {
      className: "routine-authority",
      text: routine.contentAuthority.disclosure
    }));
  }
  fragment.append(header);
  fragment.append(
    element("aside", {
      className: "safety-notice",
      text: "Stop if you feel pain, dizziness, or unusual symptoms. Ask a qualified professional about medical or injury-related needs."
    })
  );

  const overview = element("ul", { className: "detail-overview" });
  for (const text of [
    routine.difficulty.level,
    routine.workoutType,
    routine.equipment.join(", ")
  ]) overview.append(element("li", { text }));
  fragment.append(overview);

  const blocks = element("div", { className: "routine-blocks" });
  for (const block of [...routine.blocks].sort((left, right) => left.order - right.order)) {
    blocks.append(renderBlock(block, routine.source.videoId, baseUrl, lightbox?.open));
  }
  fragment.append(blocks, renderSource(routine));
  if (lightbox) fragment.append(lightbox.dialog);
  container.replaceChildren(fragment);
}

export function renderRoutineNotFound(container, routineId, { onBack }) {
  const section = element("section", { className: "not-found" });
  section.append(
    element("p", { className: "eyebrow", text: "Unknown routine" }),
    element("h1", { text: "Routine not found" }),
    element("p", { text: `No published routine matches “${routineId}”.` }),
    button("Back to catalog", onBack)
  );
  container.replaceChildren(section);
}
