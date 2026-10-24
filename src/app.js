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
import { searchRoutineMatches } from "./search.js";
import { mountWorkoutWorkspace } from "./workout-workspace.js";
import { loadWorkoutSync } from "./workout-cloud-boot.js";
import { publicPath } from "./public-path.js";

const results = document.querySelector("#routine-results");
const resultStatus = document.querySelector("#result-status");
const catalogHeading = document.querySelector("#catalog-heading");
const controls = document.querySelector("#catalog-controls");
const searchInput = document.querySelector("#routine-search");
const clearControls = document.querySelector("#clear-controls");
const catalogSection = document.querySelector(".catalog");
const detailSection = document.querySelector("#routine-detail");
const heroSection = document.querySelector(".hero");
const workspaceSection = document.querySelector("#exercise-workspace");
let workspace = null;
let allRoutines = [];
let allowedFilters = allowedFiltersFromRoutines([]);
let currentState = { query: "", routineId: null, filters: {} };

function announceSearchResult({ routines, matchKind }) {
  const count = routines.length;
  const closest = matchKind === "closest";
  const noun = count === 1 ? "routine" : "routines";
  resultStatus.textContent = closest ? `${count} closest ${noun}` : `${count} ${noun}`;
  catalogHeading.textContent = closest ? "Closest published routines" : "Published routines";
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
    const url = `${location.pathname}${serializeUrlState(state)}${location.hash}`;
    window.history[historyMode === "push" ? "pushState" : "replaceState"]({}, "", url);
  }

  const view = ["#exercises", "#workouts"].includes(location.hash) ? location.hash.slice(1) : "videos";
  document.querySelectorAll(".primary-nav [data-view]").forEach(link => {
    if (link.dataset.view === view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  workspaceSection.hidden = view === "videos" || !workspace;
  if (view !== "videos" && workspace) {
    heroSection.hidden = true;
    catalogSection.hidden = true;
    detailSection.hidden = true;
    workspace.show(view);
    return;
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
  const searchResult = searchRoutineMatches(allRoutines, state);
  announceSearchResult(searchResult);
  if (searchResult.routines.length === 0) {
    const emptyState = allRoutines.length === 0
      ? "catalog-empty"
      : searchResult.emptyReason === "filters"
        ? "filter-empty"
        : "query-empty";
    renderCatalogState(results, emptyState);
  } else {
    renderCatalog(results, searchResult.routines);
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
    workspace = mountWorkoutWorkspace(workspaceSection, allRoutines, { onNavigate: navigateToView });
    allowedFilters = allowedFiltersFromRoutines(allRoutines);
    populateFilterOptions(controls, allRoutines);
    restoreState();
    let storage = null;
    try { storage = window.localStorage; } catch { /* Browsing still works when storage is blocked. */ }
    loadWorkoutSync({ storage, configUrl: publicPath("firebase-config.json", import.meta.env.BASE_URL) })
      .then(sync => workspace.connectSync(sync));
  } catch (error) {
    announceSearchResult({ routines: [], matchKind: "none" });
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
window.addEventListener("hashchange", restoreState);

function navigateToView(view) {
  if (!["exercises", "workouts", "videos"].includes(view)) return;
  const nextState = { ...currentState, routineId: null };
  window.history.pushState({}, "", `${location.pathname}${serializeUrlState(nextState)}#${view}`);
  renderState(nextState);
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", event => {
  const link = event.target.closest("a[data-view]");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigateToView(link.dataset.view);
});

start();
