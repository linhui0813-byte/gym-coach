import {
  CatalogDataError,
  catalogRoutines,
  loadCatalog,
  renderCatalog,
  renderCatalogState
} from "./catalog.js";
import {
  filtersFromControls,
  populateFilterOptions,
  syncFilterControls
} from "./filters.js";
import { renderRoutineDetail, renderRoutineNotFound } from "./detail.js";
import { allowedFiltersFromRoutines, parseUrlState, serializeUrlState } from "./router.js";
import { searchRoutines } from "./search.js";

const results = document.querySelector("#routine-results");
const resultStatus = document.querySelector("#result-status");
const controls = document.querySelector("#catalog-controls");
const searchInput = document.querySelector("#routine-search");
const clearControls = document.querySelector("#clear-controls");
const catalogSection = document.querySelector(".catalog");
const detailSection = document.querySelector("#routine-detail");
const heroSection = document.querySelector(".hero");
let allRoutines = [];
let allowedFilters = allowedFiltersFromRoutines([]);
let currentState = { query: "", routineId: null, filters: {} };

function announceCount(count) {
  resultStatus.textContent = `${count} ${count === 1 ? "routine" : "routines"}`;
}

function stateFromControls() {
  return {
    query: searchInput.value,
    routineId: null,
    filters: filtersFromControls(controls)
  };
}

function renderState(state, { historyMode = "none" } = {}) {
  currentState = state;
  if (historyMode !== "none") {
    const url = `${location.pathname}${serializeUrlState(state)}`;
    window.history[historyMode === "push" ? "pushState" : "replaceState"]({}, "", url);
  }

  if (state.routineId) {
    heroSection.hidden = true;
    catalogSection.hidden = true;
    detailSection.hidden = false;
    const routine = allRoutines.find(({ id }) => id === state.routineId);
    const onBack = () => {
      const catalogState = { ...currentState, routineId: null };
      renderState(catalogState, { historyMode: "push" });
      searchInput.focus();
    };
    if (routine) renderRoutineDetail(detailSection, routine, { onBack });
    else renderRoutineNotFound(detailSection, state.routineId, { onBack });
    detailSection.focus();
    return;
  }

  heroSection.hidden = false;
  catalogSection.hidden = false;
  detailSection.hidden = true;
  const matches = searchRoutines(allRoutines, state);
  announceCount(matches.length);
  if (matches.length === 0) {
    renderCatalogState(results, allRoutines.length === 0 ? "catalog-empty" : "empty");
  } else {
    renderCatalog(results, matches);
  }
  results.setAttribute("aria-busy", "false");
}

function restoreState() {
  const state = parseUrlState(location.search, allowedFilters);
  searchInput.value = state.query;
  syncFilterControls(controls, state.filters);
  renderState(state, { historyMode: "replace" });
}

async function start() {
  renderCatalogState(results, "loading");

  try {
    allRoutines = catalogRoutines(await loadCatalog());
    allowedFilters = allowedFiltersFromRoutines(allRoutines);
    populateFilterOptions(controls, allRoutines);
    restoreState();
  } catch (error) {
    announceCount(0);
    renderCatalogState(results, error instanceof CatalogDataError ? "data-error" : "unexpected-error");
    results.setAttribute("aria-busy", "false");
  }
}

controls.addEventListener("submit", (event) => {
  event.preventDefault();
  renderState(stateFromControls(), { historyMode: "push" });
});
searchInput.addEventListener("input", () => {
  renderState(stateFromControls(), { historyMode: "replace" });
});
controls.addEventListener("change", (event) => {
  if (event.target.matches("select[data-filter]")) {
    renderState(stateFromControls(), { historyMode: "push" });
  }
});
clearControls.addEventListener("click", () => {
  searchInput.value = "";
  syncFilterControls(controls, {});
  renderState(stateFromControls(), { historyMode: "push" });
  searchInput.focus();
});
results.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-open-routine]");
  if (!trigger) return;
  renderState(
    { ...stateFromControls(), routineId: trigger.dataset.openRoutine },
    { historyMode: "push" }
  );
});
window.addEventListener("popstate", restoreState);

start();
