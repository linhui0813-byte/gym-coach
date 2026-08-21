import { allowedFiltersFromRoutines } from "./router.js";

const DURATION_ORDER = ["under-20", "20-30", "31-45", "46-plus"];
const DURATION_LABELS = {
  "under-20": "Under 20 min",
  "20-30": "20–30 min",
  "31-45": "31–45 min",
  "46-plus": "46+ min"
};

function labelFor(category, value) {
  if (category === "duration") return DURATION_LABELS[value];
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toLocaleUpperCase("en")}${part.slice(1)}`)
    .join(" ");
}

export function populateFilterOptions(form, routines) {
  const allowed = allowedFiltersFromRoutines(routines);
  for (const select of form.querySelectorAll("select[data-filter]")) {
    const category = select.dataset.filter;
    const values = category === "duration"
      ? DURATION_ORDER
      : [...(allowed[category] ?? [])].sort();
    const placeholder = select.options[0];
    select.replaceChildren(placeholder);
    for (const value of values) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = labelFor(category, value);
      select.append(option);
    }
  }
}

export function filtersFromControls(form) {
  const filters = {};
  for (const select of form.querySelectorAll("select[data-filter]")) {
    if (select.value) filters[select.dataset.filter] = [select.value];
  }
  return filters;
}

export function syncFilterControls(form, filters) {
  for (const select of form.querySelectorAll("select[data-filter]")) {
    const [value = ""] = filters[select.dataset.filter] ?? [];
    select.value = [...select.options].some((option) => option.value === value) ? value : "";
  }
}
