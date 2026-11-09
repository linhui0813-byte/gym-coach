import "./illustration-library.css";
import { ILLUSTRATION_GROUPS, primaryClassification, classificationLabel } from "./illustration-taxonomy.mjs";

import { validateIllustrationDisplay } from "./illustration-data.mjs";
import { publicPath } from "./public-path.js";
const node = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};
function enlarge(entry, trigger) {
  const dialog = node("dialog", "illustration-dialog");
  dialog.setAttribute("aria-label", `${entry.name} illustration`);
  const header = node("div", "illustration-dialog__header");
  const close = node("button", "button button--secondary", "Close");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  header.append(node("h2", "", entry.name), close);
  const image = node("img"); image.src = publicPath(entry.image.src, import.meta.env.BASE_URL); image.alt = `${entry.name}, with ${entry.muscles.join(", ")} highlighted`;
  dialog.append(header, image, node("p", "", `Red highlights: ${entry.muscles.join(", ")}`));
  dialog.addEventListener("close", () => { dialog.remove(); trigger.focus(); });
  document.body.append(dialog);
  dialog.showModal();
}

export function validateIllustrationManifest(manifest, sourceEntries) {
  return validateIllustrationDisplay(manifest, sourceEntries);
}

export function renderIllustrationLibrary(container, manifest, sourceEntries, { selection } = {}) {
  const entries = [...validateIllustrationManifest(manifest, sourceEntries)].sort((a, b) =>
    a.name.toLocaleLowerCase("en").localeCompare(b.name.toLocaleLowerCase("en"), "en") ||
    a.sourceKey.localeCompare(b.sourceKey));
  container.replaceChildren();
  container.className = "illustration-library";
  const intro = node("header", "illustration-library__intro");
  intro.append(node("p", "eyebrow", "Exercise illustrations"), node("h1", "", "Exercises library"),
    node("p", "illustration-library__lede", `${entries.length} exercise illustrations. Select cards to build a workout.`), node("p", "illustration-library__legend", "Red highlights: target muscles"));
  const grid = node("div", "illustration-library__grid");
  const classified = entries.map(primaryClassification);
  const cards = [];
  for (const [index, entry] of entries.entries()) {
    const card = node("article", "illustration-card");
    if (selection) {
      const checkbox = node("input", "card-selection-input"); checkbox.type = "checkbox";
      checkbox.dataset.selectExercise = entry.sourceKey;
      checkbox.setAttribute("aria-label", `Select ${entry.name}`);
      checkbox.addEventListener("change", () => selection.toggle(entry.sourceKey));
      card.addEventListener("click", event => {
        if (!event.target.closest("button,input,label,a,details")) selection.toggle(entry.sourceKey);
      });
      card.append(checkbox);
    }
    const visual = node("div", "illustration-card__visual");
    if (entry.image) {
      const button = node("button", "illustration-card__enlarge"); button.type = "button";
      button.setAttribute("aria-label", `Enlarge ${entry.name} illustration`);
      const image = node("img"); image.src = publicPath(entry.image.src, import.meta.env.BASE_URL); image.alt = `${entry.name}, with ${entry.muscles.join(", ")} highlighted`; image.loading = "lazy"; image.width = 1024; image.height = 1024;
      button.append(node("span", "illustration-card__zoom", "Enlarge"));
      button.addEventListener("click", () => enlarge(entry, button)); visual.append(image, button);
    } else visual.append(node("p", "illustration-card__pending", "Illustration being prepared"));
    const body = node("div", "illustration-card__body");
    body.append(node("p", "illustration-card__equipment", entry.equipment ?? ""), node("h2", "", entry.name),
      node("p", "illustration-card__classification", classificationLabel(classified[index])),
      node("p", "illustration-card__muscles", entry.muscles.join(" · ")));
    card.dataset.exerciseId = entry.sourceKey;
    card.append(visual, body); cards.push(card);
  }
  const filters = node("div", "illustration-library__filters");
  const regions = node("fieldset", "illustration-library__filter-set");
  regions.append(node("legend", "", "Body region"));
  const regionOptions = node("div", "illustration-library__filter-options");
  regions.append(regionOptions);
  const muscles = node("fieldset", "illustration-library__filter-set");
  muscles.dataset.muscleFilters = "";
  const summary = node("div", "illustration-library__filter-summary");
  const results = node("p"); results.dataset.filterResults = "";
  results.setAttribute("role", "status"); results.setAttribute("aria-live", "polite");
  const clear = node("button", "button button--secondary", "Clear filters");
  clear.type = "button"; clear.dataset.clearFilters = "";
  summary.append(results, clear);
  const empty = node("p", "illustration-library__empty", "No exercises in this category yet.");
  let selectedGroup = "all", selectedSubgroup = "all";
  function option(label, count, kind, id, choose) {
    const button = node("button", "illustration-library__filter", `${label} (${count})`);
    button.type = "button"; button.dataset[kind] = id;
    button.setAttribute("aria-pressed", "false"); button.addEventListener("click", choose);
    return button;
  }
  const groups = [{ id: "all", label: "All" }, ...ILLUSTRATION_GROUPS];
  if (classified.some(c => c.group === "unclassified")) groups.push({ id: "unclassified", label: "Unclassified" });
  for (const group of groups) {
    const count = classified.filter(c => group.id === "all" || c.group === group.id).length;
    regionOptions.append(option(group.label, count, "group", group.id, () => {
      selectedGroup = group.id; selectedSubgroup = "all"; refresh(true);
    }));
  }
  function refresh(rebuildSubgroups = false) {
    const visible = classified.flatMap((c, index) =>
      (selectedGroup === "all" || c.group === selectedGroup) &&
      (selectedSubgroup === "all" || c.subgroup === selectedSubgroup) ? [cards[index]] : []);
    grid.replaceChildren(...visible);
    results.textContent = `Showing ${visible.length} of ${entries.length} exercises`;
    empty.hidden = visible.length > 0;
    clear.disabled = selectedGroup === "all";
    const parent = ILLUSTRATION_GROUPS.find(group => group.id === selectedGroup);
    muscles.hidden = !parent;
    if (parent && rebuildSubgroups) {
      muscles.replaceChildren(node("legend", "", "Muscle group"));
      const branches = node("div", "illustration-library__filter-options");
      for (const branch of [{ id: "all", label: `All ${parent.label.toLowerCase()}` }, ...parent.subgroups]) {
        const count = classified.filter(c => c.group === parent.id && (branch.id === "all" || c.subgroup === branch.id)).length;
        branches.append(option(branch.label, count, "subgroup", branch.id, () => { selectedSubgroup = branch.id; refresh(); }));
      }
      muscles.append(branches);
    }
    for (const button of regionOptions.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.group === selectedGroup));
    for (const button of muscles.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.subgroup === selectedSubgroup));
  }
  clear.addEventListener("click", () => {
    selectedGroup = "all"; selectedSubgroup = "all"; refresh();
    regionOptions.querySelector('button[data-group="all"]').focus();
  });
  filters.append(regions, muscles, summary);
  container.append(intro, filters, grid, empty, node("p", "illustration-library__footnote", "Select exercises to preview or save a workout."));
  selection?.subscribe(({ ids }) => {
    for (const card of cards) {
      const selected = ids.includes(card.dataset.exerciseId);
      card.classList.toggle("illustration-card--selected", selected);
      card.querySelector("[data-select-exercise]").checked = selected;
    }
  });
  refresh();
}
