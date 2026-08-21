export class CatalogDataError extends Error {}

const stateMessages = {
  loading: "Loading routines…",
  "data-error": "Routine data could not be loaded.",
  "unexpected-error": "Something unexpected happened.",
  empty: "No routines match your search.",
  "catalog-empty": "No published routines are available yet."
};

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

export function validateCatalogEnvelope(catalog) {
  if (!catalog || Array.isArray(catalog) || typeof catalog !== "object") {
    throw new CatalogDataError("CATALOG_INVALID: root must be an object");
  }
  if (catalog.catalogVersion !== 1 || catalog.schemaVersion !== 2) {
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
  }

  return catalog;
}

export function catalogRoutines(catalog) {
  return [...catalog.routines].sort(compareRoutines);
}

export function createRoutineCard(routine) {
  const card = element("article", { className: "routine-card" });
  card.dataset.routineId = routine.id;

  const heading = element("h3", { className: "routine-card__title", text: routine.title });
  const summary = element("p", { className: "routine-card__summary", text: routine.summary });
  const meta = element("ul", { className: "routine-card__meta" });
  meta.append(
    metadata("Duration", `${routine.durationMinutes} min`),
    metadata("Difficulty", routine.difficulty.level),
    metadata("Type", routine.workoutType),
    metadata("Equipment", routine.equipment)
  );
  const action = element("button", { className: "button button--primary", text: "View routine" });
  action.type = "button";
  action.dataset.openRoutine = routine.id;
  action.setAttribute("aria-label", `View ${routine.title}`);

  card.append(heading, summary, meta, action);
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

export async function loadCatalog(fetchImplementation = globalThis.fetch) {
  let response;
  try {
    response = await fetchImplementation("/data/catalog.json", {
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
