import { allowedFiltersFromRoutines } from "./router.js";

function labelFor(value) {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toLocaleUpperCase("en")}${part.slice(1)}`)
    .join(" ");
}

export function populateFilterOptions(form, routines) {
  const allowed = allowedFiltersFromRoutines(routines);
  for (const select of form.querySelectorAll("select[data-filter]")) {
    const category = select.dataset.filter;
    const values = [...(allowed[category] ?? [])].sort();
    const placeholder = select.options[0];
    select.replaceChildren(placeholder);
    for (const value of values) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = labelFor(value);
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
