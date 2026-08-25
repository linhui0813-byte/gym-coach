import { publicPath } from "./public-path.js";

export class CatalogDataError extends Error {}

const stateMessages = {
  loading: "Loading routines…",
  "data-error": "Routine data could not be loaded.",
  "unexpected-error": "Something unexpected happened.",
  empty: "No routines match your search.",
  "query-empty": "No published routines match those terms. Try a goal, muscle, equipment, or exercise.",
  "filter-empty": "No published routines match all selected filters. Change or clear a filter.",
  "catalog-empty": "No published routines are available yet."
};

const youtubeVideoIdPattern = /^[A-Za-z0-9_-]{11}$/;
const youtubeThumbnailVariants = new Set(["maxresdefault", "mqdefault"]);
const exerciseImagePathPattern = /^\/media\/exercises\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([1-9]\d*)-([1-9]\d*)\.(png|jpe?g|webp)$/;
const exerciseImageKeys = ["alt", "src"];

function compareRoutines(left, right) {
  const leftTitle = left.title.toLocaleLowerCase("en");
  const rightTitle = right.title.toLocaleLowerCase("en");
  if (leftTitle < rightTitle) return -1;
  if (leftTitle > rightTitle) return 1;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

function element(tagName, { className, text } = {}) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function metadata(label, values) {
  const item = element("li", { className: "routine-card__meta-item" });
  item.append(
    element("span", { className: "routine-card__meta-label", text: `${label}: ` }),
    document.createTextNode(Array.isArray(values) ? values.join(", ") : String(values))
  );
  return item;
}

function hasValidDemonstrationImage(routine, block, exercise) {
  const image = exercise.demonstrationImage;
  if (!image || Array.isArray(image) || typeof image !== "object") return false;
  if (Object.keys(image).sort().join(",") !== exerciseImageKeys.join(",")) return false;
  if (image.alt !== `Exercise demonstration: ${exercise.name}`) return false;
  const match = typeof image.src === "string" ? image.src.match(exerciseImagePathPattern) : null;
  return Boolean(
    match &&
    match[1] === routine.id &&
    Number(match[2]) === block.order &&
    Number(match[3]) === exercise.order
  );
}

export function youtubeThumbnailUrl(videoId, variant = "maxresdefault") {
  if (
    typeof videoId !== "string" ||
    !youtubeVideoIdPattern.test(videoId) ||
    !youtubeThumbnailVariants.has(variant)
  ) return null;
  return `https://i.ytimg.com/vi/${videoId}/${variant}.jpg`;
}

export function validateCatalogEnvelope(catalog) {
  if (!catalog || Array.isArray(catalog) || typeof catalog !== "object") {
    throw new CatalogDataError("CATALOG_INVALID: root must be an object");
  }
  if (catalog.catalogVersion !== 3 || catalog.schemaVersion !== 2) {
    throw new CatalogDataError("CATALOG_INVALID: unsupported catalog version");
  }
  if (!Array.isArray(catalog.routines) || !Number.isInteger(catalog.count)) {
    throw new CatalogDataError("CATALOG_INVALID: routines and count are required");
  }
  if (catalog.count !== catalog.routines.length) {
    throw new CatalogDataError("CATALOG_INVALID: count does not match routines");
  }

  const ids = new Set();
  for (const routine of catalog.routines) {
    if (!routine || typeof routine.id !== "string" || typeof routine.title !== "string") {
      throw new CatalogDataError("CATALOG_INVALID: routine identity is missing");
    }
    if (routine.status !== "published") {
      throw new CatalogDataError(`CATALOG_INVALID: routine ${routine.id} is not published`);
    }
    if (ids.has(routine.id)) {
      throw new CatalogDataError(`CATALOG_INVALID: duplicate routine ${routine.id}`);
    }
    ids.add(routine.id);

    for (const block of Array.isArray(routine.blocks) ? routine.blocks : []) {
      for (const exercise of Array.isArray(block.exercises) ? block.exercises : []) {
        if (
          Object.hasOwn(exercise, "demonstrationImage") &&
          !hasValidDemonstrationImage(routine, block, exercise)
        ) {
          throw new CatalogDataError(
            `CATALOG_INVALID: routine ${routine.id} exercise ${block.order}-${exercise.order} has invalid demonstration image`
          );
        }
      }
    }
  }

  return catalog;
}

export function catalogRoutines(catalog) {
  return [...catalog.routines].sort(compareRoutines);
}

export function createRoutineCard(routine) {
  const card = element("article", { className: "routine-card" });
  card.dataset.routineId = routine.id;
  const body = element("div", { className: "routine-card__body" });

  const heading = element("h3", { className: "routine-card__title", text: routine.title });
  const summary = element("p", { className: "routine-card__summary", text: routine.summary });
  const meta = element("ul", { className: "routine-card__meta" });
  meta.append(
    metadata("Difficulty", routine.difficulty.level),
    metadata("Type", routine.workoutType),
    metadata("Equipment", routine.equipment)
  );
  const action = element("button", { className: "button button--primary", text: "View routine" });
  action.type = "button";
  action.dataset.openRoutine = routine.id;
  action.setAttribute("aria-label", `View ${routine.title}`);

  body.append(heading, summary, meta, action);

  const thumbnailUrl = youtubeThumbnailUrl(routine.source?.videoId);
  if (thumbnailUrl) {
    card.classList.add("routine-card--with-cover");
    const cover = element("img", { className: "routine-card__cover" });
    const fallbackThumbnailUrl = youtubeThumbnailUrl(routine.source.videoId, "mqdefault");
    let fallbackUsed = false;
    cover.src = thumbnailUrl;
    cover.alt = `Video cover: ${routine.source.videoTitle}`;
    cover.width = 1280;
    cover.height = 720;
    cover.setAttribute("loading", "lazy");
    cover.setAttribute("decoding", "async");
    cover.setAttribute("referrerpolicy", "no-referrer");
    cover.addEventListener("error", () => {
      if (!fallbackUsed && fallbackThumbnailUrl) {
        fallbackUsed = true;
        cover.src = fallbackThumbnailUrl;
        cover.width = 320;
        cover.height = 180;
        return;
      }
      cover.remove();
      card.classList.remove("routine-card--with-cover");
    });
    card.append(cover);
  }

  card.append(body);
  return card;
}

export function renderCatalog(container, routines) {
  const fragment = document.createDocumentFragment();
  for (const routine of routines) fragment.append(createRoutineCard(routine));
  container.replaceChildren(fragment);
  container.dataset.state = "ready";
}

export function renderCatalogState(container, state) {
  if (!(state in stateMessages)) throw new Error(`CATALOG_STATE_INVALID: ${state}`);
  const message = element("p", { className: "catalog-state", text: stateMessages[state] });
  container.replaceChildren(message);
  container.dataset.state = state;
}

export async function loadCatalog(
  fetchImplementation = globalThis.fetch,
  { baseUrl = import.meta.env.BASE_URL } = {}
) {
  let response;
  try {
    response = await fetchImplementation(publicPath("/data/catalog.json", baseUrl), {
      headers: { Accept: "application/json" }
    });
  } catch (error) {
    throw new CatalogDataError(`CATALOG_FETCH_FAILED: ${error.message}`);
  }
  if (!response.ok) throw new CatalogDataError(`CATALOG_FETCH_FAILED: HTTP ${response.status}`);

  let catalog;
  try {
    catalog = await response.json();
  } catch {
    throw new CatalogDataError("CATALOG_INVALID: response is not JSON");
  }
  return validateCatalogEnvelope(catalog);
}
