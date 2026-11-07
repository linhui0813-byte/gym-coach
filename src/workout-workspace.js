import { buildExerciseLibrary, EXERCISE_GROUPS, filterExercises } from "./exercise-library.js";
import { createExerciseLightbox, youtubeTimestampUrl, youtubeEmbedUrl } from "./detail.js";
import { publicPath } from "./public-path.js";
import { createWorkout, reorderWorkout, updateWorkout, loadWorkoutState, persistWorkoutState, serializeWorkout } from "./workout-plan.js";
import { renderWorkoutAccount } from "./workout-account-view.js";
import { cloudImportId } from "./cloud-workout.js";
import { mountExerciseReorder } from "./exercise-reorder.js";
import { MAX_SAVED_WORKOUT_ORDER, reorderSavedWorkouts } from './workout-list-order.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(text, attributes = {}, secondary = true) {
  const node = el("button", `button button--${secondary ? "secondary" : "primary"}`, text);
  node.type = "button";
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
  return node;
}
function sourceTargets(entry) {
  const p = entry.prescription;
  const parts = [];
  if (p.sets !== null) parts.push(`${p.sets} sets`);
  if (p.value !== null) parts.push(`${p.value} ${p.unit}${p.perSide ? " per side" : ""}`);
  if (entry.restAfterSeconds !== null) parts.push(`${entry.restAfterSeconds}s rest`);
  return parts.length ? `Source entry: ${parts.join(" · ")}` : "Targets not specified in this source entry.";
}
function sourceLinks(entry) {
  const links = el("div", "exercise-links");
  const timestampUrl = youtubeTimestampUrl(entry.source.videoId, entry.source.startSeconds);
  const videoUrl = youtubeEmbedUrl(entry.source.videoId) ? `https://www.youtube.com/watch?v=${entry.source.videoId}` : null;
  if (timestampUrl || videoUrl) {
    const link = el("a", "source-link", timestampUrl ? "Watch demonstration ↗" : "Open video ↗");
    link.href = timestampUrl || videoUrl; link.target = "_blank"; link.rel = "noopener noreferrer";
    link.dataset.demonstration = ""; links.append(link);
  }
  const original = el("a", "source-link", "Source routine");
  original.href = `?routine=${encodeURIComponent(entry.source.routineId)}#videos`;
  links.append(original);
  return links;
}
function sourceNotes(entry) {
  if (entry.illustration) return document.createDocumentFragment();
  const notes = el("details", "exercise-source-notes");
  notes.append(el("summary", "", "Source notes"),
    el("p", "", entry.notes || "Movement cue not recorded. Open the source routine for context."),
    el("p", "", sourceTargets(entry)), sourceLinks(entry));
  return notes;
}
function image(entry, className = "library-card__image") {
  const placeholder = () => el("div", `${className} image-placeholder`, "Image not available");
  if (!entry.image) return placeholder();
  const node = el("img", className);
  if (entry.illustration) node.classList.add("illustration-workout-image");
  node.src = publicPath(entry.image.src, import.meta.env.BASE_URL); node.alt = entry.image.alt;
  node.loading = "lazy"; node.decoding = "async"; node.width = 640; node.height = 360;
  node.addEventListener("error", () => node.replaceWith(placeholder()), { once: true });
  return node;
}

export function mountWorkoutWorkspace(root, routines, options = {}) {
  const entries = buildExerciseLibrary(routines, options.classifications);
  const byId = new Map([...entries, ...(options.selectionEntries ?? [])].map(entry => [entry.id, entry]));
  const selectionListeners = new Set();
  const selectionSnapshot = () => ({ ids: state.active.items.map(item => item.exerciseId), message: storageMessage || message });
  function notifySelection() { for (const listener of selectionListeners) listener(selectionSnapshot()); }
  let storage;
  try { storage = options.storage ?? window.localStorage; } catch { storage = null; }
  const loaded = loadWorkoutState(storage);
  let state = loaded.state;
  let storageReadable = !loaded.error;
  let storageMessage = loaded.error;
  let query = "", view = "exercises", message = "", newlySavedId = null;
  const groups = new Set();
  let sync = options.sync ?? null;
  let syncState = sync?.getSnapshot() ?? null;
  let importPreview = null;
  let deletePreview = null, deleteFocusId = null;
  let renderedUid = null;
  let expandedWorkouts = new Map();
  let reorderPending = null, reorderActive = false, deferredReorderRender = false;
  let reorderControllers = [];
  const busy = () => Boolean(reorderPending) || ["checking", "signing-in", "signing-out", "saving", "importing", "deleting", "reordering"].includes(syncState?.phase);
  function reorderActivity(owner, active) {
    reorderActive = active ? owner : false;
    reorderControllers.forEach(controller => controller.refresh());
    root.querySelectorAll('[data-delete-workout], [data-back-to-preview]').forEach(node => { node.disabled = busy() || Boolean(reorderActive); });
    if (!active && !reorderPending && deferredReorderRender) render();
  }
  const lightbox = createExerciseLightbox("workspace-exercise-lightbox");
  let refreshAfterImage = false, selectionImageId = null;
  lightbox.dialog.addEventListener("close", () => {
    const previewImageId = selectionImageId; selectionImageId = null;
    if (previewImageId && selectionPreview.open) {
      (previewList.querySelector(`[data-enlarge-exercise="${previewImageId}"]`) ?? previewClose).focus({ preventScroll: true });
    }
    if (!refreshAfterImage) return;
    const trigger = document.activeElement;
    const savedId = trigger?.closest("[data-saved-workout]")?.dataset.savedWorkout;
    const exerciseId = trigger?.dataset.enlargeExercise;
    render();
    const replacement = [...root.querySelectorAll("[data-enlarge-exercise]")].find(node =>
      node.dataset.enlargeExercise === exerciseId && node.closest("[data-saved-workout]")?.dataset.savedWorkout === savedId);
    (replacement ?? root.querySelector("[data-browse-exercises]"))?.focus({ preventScroll: true });
  });

  function exerciseImage(entry, kind = "library") {
    const saved = kind === "saved", inSelection = kind === "selection";
    const preview = image(entry, saved ? "saved-exercise__image" : inSelection ? "selection-preview__image" : "library-card__image");
    if (!entry.image) return preview;
    const trigger = el("button", saved ? "exercise__image-trigger saved-exercise__image-trigger" : "library-image-enlarge");
    trigger.type = "button";
    trigger.dataset.enlargeExercise = entry.id;
    trigger.setAttribute("aria-label", "Enlarge image for " + entry.name);
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", lightbox.dialog.id);
    trigger.addEventListener("click", () => {
      selectionImageId = inSelection ? entry.id : null;
      lightbox.open({ src: publicPath(entry.image.src, import.meta.env.BASE_URL), alt: entry.image.alt, exerciseName: entry.name }, trigger);
    });
    const hint = el("span", saved ? "exercise__image-hint" : "", "View larger");
    hint.setAttribute("aria-hidden", "true");
    if (saved) {
      trigger.append(preview, hint);
      preview.addEventListener("error", () => trigger.replaceWith(el("div", "saved-exercise__image image-placeholder", "Image not available")), { once: true });
      return trigger;
    }
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24"); icon.setAttribute("aria-hidden", "true");
    const circle = document.createElementNS(icon.namespaceURI, "circle");
    circle.setAttribute("cx", "10"); circle.setAttribute("cy", "10"); circle.setAttribute("r", "6");
    const handle = document.createElementNS(icon.namespaceURI, "path"); handle.setAttribute("d", "m15 15 5 5");
    icon.append(circle, handle); trigger.append(icon, hint);
    const media = el("div", "library-card__media" + (inSelection ? " selection-preview__media" : "")); media.append(preview, trigger);
    preview.addEventListener("error", () => trigger.remove(), { once: true });
    return media;
  }

  const dialog = el("dialog", "workout-name-dialog");
  dialog.setAttribute("aria-labelledby", "name-workout-title");
  dialog.setAttribute("aria-describedby", "name-workout-description");
  const title = el("h2", "", "Name your workout");
  title.id = "name-workout-title";
  const description = el("p");
  description.id = "name-workout-description";
  const form = el("form");
  form.dataset.nameWorkout = "";
  form.noValidate = true;
  const nameLabel = el("label", "workspace-field", "Workout name");
  const nameInput = el("input");
  nameInput.type = "text";
  nameInput.maxLength = 80;
  nameInput.required = true;
  nameInput.autofocus = true;
  nameInput.autocomplete = "off";
  nameInput.placeholder = "e.g. Chest + Back";
  nameInput.dataset.workoutName = "";
  nameLabel.append(nameInput);
  const saveError = el("p", "save-error");
  saveError.dataset.saveError = "";
  saveError.setAttribute("role", "alert");
  nameInput.addEventListener("input", () => { saveError.textContent = ""; });
  const dialogActions = el("div", "dialog-actions");
  const cancel = button("Cancel", { "data-cancel-save": "" });
  const confirm = button("Save workout", { "data-confirm-save": "" }, false);
  confirm.type = "submit";
  const localSave = button("Save in this browser", { "data-save-local": "" });
  localSave.hidden = true;
  localSave.addEventListener("click", () => saveSelection(true));
  dialogActions.append(cancel, localSave, confirm);
  form.append(nameLabel, saveError, dialogActions);
  dialog.append(title, description, form);

  function closeDialog() { dialog.close(); }
  cancel.addEventListener("click", closeDialog);
  dialog.addEventListener("cancel", event => { event.preventDefault(); if (!busy()) closeDialog(); });
  dialog.addEventListener("close", () => root.querySelector("[data-open-save]")?.focus({ preventScroll: true }));
  form.addEventListener("submit", event => { event.preventDefault(); saveSelection(false); });

  const selectionPreview = el("dialog", "workout-name-dialog selection-preview");
  selectionPreview.id = "selection-preview";
  selectionPreview.dataset.selectionPreview = "";
  selectionPreview.setAttribute("aria-labelledby", "selection-preview-title");
  selectionPreview.setAttribute("aria-describedby", "selection-preview-count");
  const previewHeader = el("header", "selection-preview__header");
  const previewTitle = el("h2", "", "Selected exercises"); previewTitle.id = "selection-preview-title";
  const previewCount = el("p", "exercise-count"); previewCount.id = "selection-preview-count";
  previewCount.setAttribute("role", "status");
  const previewClose = button("Close", { "data-close-preview": "" });
  const previewHelp = el("p", "selection-preview__help", "Drag a grip to reorder, or use the Up and Down arrow keys.");
  previewHelp.id = "selection-preview-reorder-help";
  previewHeader.append(previewTitle, previewClose, previewCount, previewHelp);
  const previewList = el("ol", "selection-preview__list");
  previewList.setAttribute("aria-label", "Selected exercises");
  const previewEmpty = el("p", "selection-preview__empty", "No exercises selected. Close this preview to choose exercises.");
  const previewNotice = el("p", "save-error"); previewNotice.setAttribute("role", "alert");
  const previewFooter = el("footer", "selection-preview__footer");
  const previewSave = button("Save workout", { "data-preview-save": "" }, false);
  previewFooter.append(previewNotice, previewSave);
  selectionPreview.append(previewHeader, previewList, previewEmpty, previewFooter);
  let previewKey = null, previewShouldRestoreFocus = true;
  let previewReorder = null, previewDragging = false;

  function closeSelectionPreview(restoreFocus = true) {
    if (!selectionPreview.open) return;
    previewReorder?.destroy(); previewReorder = null; previewKey = null;
    previewShouldRestoreFocus = restoreFocus;
    selectionPreview.close();
  }
  selectionPreview.addEventListener("close", () => {
    if (previewShouldRestoreFocus) {
      const trigger = root.querySelector("[data-open-preview]");
      (trigger && !trigger.disabled ? trigger : root.querySelector("[data-exercise-search]"))?.focus({ preventScroll: true });
    }
  });
  selectionPreview.addEventListener("cancel", event => { event.preventDefault(); closeSelectionPreview(); });
  previewClose.addEventListener("click", () => closeSelectionPreview());
  previewSave.addEventListener("click", () => {
    if (busy() || previewDragging || !state.active.items.length) return;
    closeSelectionPreview(false); openSaveDialog();
  });

  function refreshPreviewActions() {
    previewSave.disabled = !state.active.items.length || busy() || previewDragging;
    previewList.querySelectorAll("[data-deselect-exercise]").forEach(node => { node.disabled = busy() || previewDragging; });
  }

  function reorderSelection(nextIds, expectedIds, focusId) {
    if (busy()) return;
    try {
      if (JSON.stringify(state.active.items.map(item => item.exerciseId)) !== JSON.stringify(expectedIds)) {
        throw new Error("The selection changed. Review it and try again.");
      }
      state.active = reorderWorkout(state.active, nextIds); state.activeId = null;
      previewKey = JSON.stringify(nextIds); message = "";
      persistSelectionDraft();
    } catch (error) { message = error.message; }
    updateSelection();
    previewList.querySelector(`[data-preview-exercise="${focusId}"] [data-reorder-handle]`)?.focus({ preventScroll: true });
  }

  function updateSelectionPreview() {
    const ids = state.active.items.map(item => item.exerciseId);
    const key = JSON.stringify(ids);
    if (previewDragging && (key !== previewKey || busy())) {
      previewReorder?.destroy(); previewReorder = null; previewKey = null;
    }
    if (key !== previewKey) {
      const focused = document.activeElement;
      const focusedReorder = focused.matches("[data-reorder-handle], [data-reorder-step]")
        ? focused.closest("[data-preview-exercise]")?.dataset.previewExercise : null;
      const previousButtons = [...previewList.querySelectorAll("[data-deselect-exercise]")];
      const focusIndex = previousButtons.indexOf(focused);
      previewReorder?.destroy(); previewReorder = null;
      const fragment = document.createDocumentFragment();
      for (const id of ids) {
        const entry = byId.get(id);
        const name = entry?.name ?? "Exercise unavailable";
        const row = el("li", "selection-preview__exercise"); row.dataset.previewExercise = id;
        const body = el("div", "selection-preview__body");
        body.append(el("h3", "", name));
        if (entry) {
          if (!entry.illustration) body.append(el("p", "exercise-source-title", entry.source.title), sourceNotes(entry));
        } else body.append(el("p", "exercise-source-title", "This exercise is no longer in the library."));
        const remove = button("Deselect", { "data-deselect-exercise": id, "aria-label": "Deselect " + name });
        remove.addEventListener("click", () => {
          if (busy() || previewDragging || !selected(id)) return;
          remove.focus({ preventScroll: true }); toggleSelection(id);
        });
        row.append(entry ? exerciseImage(entry, "selection") : el("div", "selection-preview__image image-placeholder", "Image not available"), body, remove); fragment.append(row);
      }
      previewList.replaceChildren(fragment); previewKey = key;
      previewReorder = mountExerciseReorder(previewList, {
        kind: "selection", scrollContainer: previewList, canReorder: () => !busy(), onReorder: reorderSelection,
        onActivity: active => { previewDragging = active; refreshPreviewActions(); },
        onAnnounce: text => { previewNotice.textContent = text; }
      });
      previewList.querySelectorAll("[data-reorder-handle]").forEach(node => node.setAttribute("aria-describedby", previewHelp.id));
      if (focusedReorder) {
        (previewList.querySelector(`[data-preview-exercise="${focusedReorder}"] [data-reorder-handle]`) ?? previewClose).focus({ preventScroll: true });
      } else if (focusIndex !== -1) {
        const nextButtons = [...previewList.querySelectorAll("[data-deselect-exercise]")];
        (nextButtons.find(node => node.dataset.deselectExercise === focused.dataset.deselectExercise)
          ?? nextButtons[Math.min(focusIndex, nextButtons.length - 1)] ?? previewClose).focus({ preventScroll: true });
      }
    }
    previewCount.textContent = ids.length + (ids.length === 1 ? " exercise selected" : " exercises selected");
    previewEmpty.hidden = ids.length > 0;
    previewList.hidden = ids.length === 0;
    previewHelp.hidden = ids.length < 2;
    refreshPreviewActions(); previewReorder?.refresh();
    previewNotice.textContent = storageMessage || message;
    if (!ids.length && selectionPreview.open) previewClose.focus({ preventScroll: true });
  }

  function openSelectionPreview() {
    if (!state.active.items.length || busy()) return;
    previewShouldRestoreFocus = true;
    updateSelectionPreview(); selectionPreview.showModal(); previewClose.focus();
  }

  const importDialog = el("dialog", "workout-name-dialog import-dialog");
  importDialog.dataset.importDialog = "";
  importDialog.setAttribute("aria-labelledby", "import-workout-title");
  importDialog.addEventListener("cancel", event => { event.preventDefault(); if (!busy()) { importPreview = null; importDialog.close(); } });

  const deleteDialog = el("dialog", "workout-name-dialog delete-dialog");
  deleteDialog.dataset.deleteDialog = "";
  deleteDialog.setAttribute("aria-labelledby", "delete-workout-title");
  deleteDialog.setAttribute("aria-describedby", "delete-workout-description");
  const deleteTitle = el("h2", "", "Delete workout?"); deleteTitle.id = "delete-workout-title";
  const deleteDescription = el("p"); deleteDescription.id = "delete-workout-description";
  const deleteError = el("p", "save-error"); deleteError.dataset.deleteError = ""; deleteError.setAttribute("role", "alert");
  const deleteActions = el("div", "dialog-actions");
  const cancelDelete = button("Cancel", { "data-cancel-delete": "" });
  const confirmDelete = button("Delete workout", { "data-confirm-delete": "" }); confirmDelete.classList.add("button--danger");
  deleteActions.append(cancelDelete, confirmDelete); deleteDialog.append(deleteTitle, deleteDescription, deleteError, deleteActions);
  function restoreDeleteFocus() {
    (root.querySelector('[data-delete-workout="' + deleteFocusId + '"]') ?? root.querySelector("[data-browse-exercises]"))?.focus({ preventScroll: true });
  }
  function cancelDeletion() { if (!busy()) { deletePreview = null; deleteDialog.close(); } }
  cancelDelete.addEventListener("click", cancelDeletion);
  deleteDialog.addEventListener("cancel", event => { event.preventDefault(); cancelDeletion(); });
  deleteDialog.addEventListener("close", restoreDeleteFocus);
  function openDeleteDialog(saved) {
    if (busy()) return;
    const uid = syncState?.user?.uid ?? null;
    deletePreview = { id: saved.id, name: saved.workout.name, uid }; deleteFocusId = saved.id;
    deleteDescription.textContent = uid
      ? `Delete “${saved.workout.name}” from your Google account and all synced devices? This cannot be undone. Browser-only copies are kept.`
      : `Delete “${saved.workout.name}” from this browser? This cannot be undone. Any online copy is kept.`;
    deleteError.textContent = ""; updateAccount(); deleteDialog.showModal(); cancelDelete.focus();
  }
  confirmDelete.addEventListener("click", async () => {
    const preview = deletePreview;
    if (!preview || busy() || preview.uid !== (syncState?.user?.uid ?? null)) return;
    deleteError.textContent = "";
    try {
      if (preview.uid) await sync.remove(preview.id);
      else {
        const latest = loadWorkoutState(storage);
        if (latest.error) throw new Error(latest.error);
        const next = { ...latest.state, activeId: latest.state.activeId === preview.id ? null : latest.state.activeId,
          workouts: latest.state.workouts.filter(saved => saved.id !== preview.id) };
        const failure = persistWorkoutState(storage, next);
        if (failure) throw new Error(failure);
        state = next;
      }
      if (deletePreview !== preview || preview.uid !== (syncState?.user?.uid ?? null)) return;
      message = `Deleted “${preview.name}”.`; deletePreview = null; deleteDialog.close(); render(); restoreDeleteFocus();
    } catch (error) {
      if (deletePreview === preview) deleteError.textContent = error.message || "The workout could not be deleted. Please try again.";
    } finally { updateAccount(); }
  });

  function localWorkouts() { return loadWorkoutState(storage).state.workouts; }
  function updateAccount() {
    reorderControllers.forEach(controller => controller.refresh());
    if (!syncState) return;
    const previous = root.querySelector("[data-account-panel]");
    const next = renderWorkoutAccount(syncState, {
      signIn: () => { sync.signIn().catch(error => { message = error.message; updateNotices(); }); },
      signOut: () => { sync.signOut().catch(error => { message = error.message; updateNotices(); }); },
      refresh: () => sync.refresh()
    });
    if (previous) previous.replaceWith(next);
    else root.querySelector(".workspace-header").after(next);
    confirm.disabled = busy(); cancel.disabled = busy(); localSave.disabled = busy();
    confirm.textContent = syncState.phase === "saving" ? "Saving…" : syncState.phase === "signing-in" ? "Signing in…" : syncState.configured && !syncState.user ? "Sign in and save" : "Save workout";
    localSave.hidden = !syncState.configured || Boolean(syncState.user);
    importDialog.querySelectorAll("button").forEach(node => { node.disabled = busy(); });
    confirmDelete.disabled = busy(); cancelDelete.disabled = busy();
    confirmDelete.textContent = syncState.phase === "deleting" ? "Deleting…" : "Delete workout";
    root.querySelectorAll("[data-delete-workout], [data-back-to-preview]").forEach(node => { node.disabled = busy() || Boolean(reorderActive); });
  }

  function backToPreview(id, ownerUid) {
    if (busy() || reorderActive || ownerUid !== (sync?.getSnapshot().user?.uid ?? null)) return;
    try {
      const latest = ownerUid ? sync.getSnapshot() : loadWorkoutState(storage);
      if (!ownerUid && latest.error) throw new Error(latest.error);
      const saved = (ownerUid ? latest.workouts : latest.state.workouts).find(saved => saved.id === id);
      if (!saved) throw new Error("This workout is no longer available. Refresh your workouts and try again.");
      const workout = structuredClone(saved.workout);
      if (ownerUid) {
        sync.setDraft(workout);
        syncState = sync.getSnapshot();
        state.active = workout;
        state.activeId = null;
      } else {
        const next = { ...latest.state, activeId: null, active: workout };
        const failure = persistWorkoutState(storage, next);
        if (failure) throw new Error(failure);
        state = next;
        storageReadable = true;
        storageMessage = null;
      }
      message = `“${workout.name}” is ready to edit. Saving creates a new workout.`;
      view = options.browseView ? "selection" : "exercises";
      render();
      options.onNavigate?.(options.browseView ?? "exercises");
      // Navigation may synchronously render the workspace and close its dialogs.
      openSelectionPreview();
    } catch (error) {
      message = error.message;
      updateNotices();
    }
  }

  async function saveWorkoutListOrder(expectedIds, nextIds, focusId) {
    if (busy()) return;
    const ticket = { uid: syncState?.user?.uid ?? null }; reorderPending = ticket;
    message = 'Saving workout order…'; updateAccount(); updateNotices();
    try {
      if (ticket.uid) await sync.reorderWorkouts(expectedIds, nextIds);
      else {
        const latest = loadWorkoutState(storage);
        if (latest.error) throw new Error(latest.error);
        state = latest.state;
        const current = JSON.stringify(state.workouts.map(record => record.id));
        if (current !== JSON.stringify(expectedIds) && current !== JSON.stringify(nextIds)) throw new Error('The workout order changed in another tab. Review the latest order and try again.');
        const next = { ...state, workouts: reorderSavedWorkouts(state.workouts, nextIds) };
        const error = persistWorkoutState(storage, next);
        if (error) throw new Error(error);
        state = next;
      }
      if (reorderPending === ticket) message = 'Workout order saved.';
    } catch (error) {
      if (reorderPending === ticket) message = error.message || 'The workout order could not be saved. Please try again.';
    } finally {
      if (reorderPending === ticket) {
        reorderPending = null; render();
        if (view === 'workouts') {
          const row = [...root.querySelectorAll('[data-saved-workout-shell]')].find(node => node.dataset.savedWorkoutShell === focusId);
          (row?.querySelector('[data-workout-reorder-handle]') ?? root.querySelector('[data-browse-exercises]'))?.focus({ preventScroll: true });
        }
      }
    }
  }

  async function saveExerciseOrder(id, expectedIds, nextIds, focusId) {
    if (busy()) return;
    const ticket = { id, uid: syncState?.user?.uid ?? null }; reorderPending = ticket;
    message = "Saving exercise order…"; updateAccount(); updateNotices();
    try {
      if (ticket.uid) await sync.reorder(id, expectedIds, nextIds);
      else {
        const latest = loadWorkoutState(storage);
        if (latest.error) throw new Error(latest.error);
        state = latest.state;
        const saved = state.workouts.find(record => record.id === id);
        if (!saved) throw new Error("This workout is no longer available.");
        const current = JSON.stringify(saved.workout.items.map(item => item.exerciseId));
        if (current !== JSON.stringify(expectedIds) && current !== JSON.stringify(nextIds)) throw new Error("The order changed in another tab. Review the latest order and try again.");
        const workout = reorderWorkout(saved.workout, nextIds);
        const next = { ...state, workouts: state.workouts.map(record => record.id === id ? { ...record, workout } : record) };
        const error = persistWorkoutState(storage, next);
        if (error) throw new Error(error);
        state = next;
      }
      if (reorderPending === ticket && ticket.uid === (syncState?.user?.uid ?? null)) message = "Exercise order saved.";
    } catch (error) {
      if (reorderPending === ticket && ticket.uid === (syncState?.user?.uid ?? null)) message = error.message || "The new order could not be saved. Please try again.";
    } finally {
      if (reorderPending === ticket) {
        reorderPending = null; render();
        if (view === "workouts") {
          const card = [...root.querySelectorAll('[data-saved-workout]')].find(node => node.dataset.savedWorkout === id);
          const row = [...(card?.querySelectorAll('[data-saved-exercise]') ?? [])].find(node => node.dataset.savedExercise === focusId);
          (row?.querySelector('[data-reorder-handle]') ?? root.querySelector('[data-browse-exercises]'))?.focus({ preventScroll: true });
        }
      }
    }
  }

  function openImportDialog() {
    if (!syncState?.user || busy()) return;
    importPreview = { uid: syncState.user.uid, records: structuredClone(localWorkouts()) };
    const title = el("h2", "", "Import local workouts"); title.id = "import-workout-title";
    const account = syncState.user.email || syncState.user.displayName || "your Google account";
    const description = el("p", "", "Save these workouts to " + account + ". Local originals stay in this browser. Existing online workouts will not be replaced.");
    const list = el("ul", "import-preview-list");
    for (const saved of importPreview.records) {
      const exists = syncState.workouts.some(record => record.id === cloudImportId(saved.id));
      list.append(el("li", "", saved.workout.name + (exists ? " — already online; will be skipped" : "")));
    }
    const error = el("p", "save-error"); error.dataset.importError = ""; error.setAttribute("role", "alert");
    const actions = el("div", "dialog-actions");
    const cancel = button("Cancel"); cancel.addEventListener("click", () => { importPreview = null; importDialog.close(); });
    const confirm = button("Import workouts", { "data-confirm-import": "" }, false);
    confirm.addEventListener("click", async () => {
      const preview = importPreview;
      if (!preview || preview.uid !== sync.getSnapshot().user?.uid) return;
      try {
        const result = await sync.importWorkouts(preview.records);
        if (sync.getSnapshot().user?.uid !== preview.uid) return;
        message = `Imported ${result.created}; ${result.skipped} already online. Local originals are unchanged.`;
        importPreview = null; importDialog.close(); render();
      } catch (failure) { if (importPreview === preview) error.textContent = failure.message || "Import could not finish. Your local workouts are unchanged."; }
    });
    actions.append(cancel, confirm); importDialog.replaceChildren(title, description, list, error, actions); importDialog.showModal();
  }

  function selected(id) { return state.active.items.some(item => item.exerciseId === id); }

  function updateNotices() {
    root.querySelector("[data-workspace-message]").textContent = message;
    const existing = root.querySelector(".storage-notice");
    if (!storageMessage) { existing?.remove(); return; }
    const notice = existing ?? el("p", "storage-notice");
    notice.setAttribute("role", "alert");
    notice.textContent = storageMessage;
    if (!existing) root.querySelector("[data-workspace-message]").after(notice);
  }

  function updateSelection() {
    root.querySelectorAll("[data-exercise-card]").forEach(card => {
      const checked = selected(card.dataset.exerciseCard);
      card.classList.toggle("library-card--selected", checked);
      card.querySelector("[data-select-exercise]").checked = checked;
    });
    const count = state.active.items.length;
    root.querySelector("[data-selection-count]").textContent = count + (count === 1 ? " exercise selected" : " exercises selected");
    root.querySelector("[data-open-save]").disabled = count === 0 || busy();
    root.querySelector("[data-open-preview]").disabled = count === 0 || busy();
    if (selectionPreview.open) updateSelectionPreview();
    updateNotices();
    notifySelection();
  }

  function toggleSelection(id) {
    if (!byId.has(id) && !selected(id)) return;
    try {
      state.active = updateWorkout(state.active, { type: selected(id) ? "remove" : "add", exerciseId: id });
      state.activeId = null;
      message = "";
      persistSelectionDraft();
    } catch (error) { message = error.message; }
    updateSelection();
  }

  function persistSelectionDraft() {
    if (syncState?.user) sync.setDraft(state.active);
    else if (storageReadable) {
      const latest = loadWorkoutState(storage);
      if (latest.error) { storageMessage = latest.error; storageReadable = false; }
      else {
        state.workouts = latest.state.workouts;
        storageMessage = persistWorkoutState(storage, state);
      }
    }
  }

  function openSaveDialog() {
    if (!state.active.items.length) return;
    nameInput.value = state.active.name === "Today's workout" ? "" : state.active.name;
    saveError.textContent = "";
    const count = state.active.items.length;
    description.textContent = count + (count === 1 ? " selected exercise. " : " selected exercises. ") + (syncState?.configured ? "Save to your Google account to use it on another device." : "Saved in this browser.");
    updateAccount();
    dialog.showModal();
    nameInput.focus();
  }

  async function saveSelection(forceLocal = false) {
    if (!nameInput.value.trim()) { saveError.textContent = "Give your workout a name."; nameInput.focus(); return; }
    if (!state.active.items.length) { saveError.textContent = "Select at least one exercise."; return; }
    if (syncState?.configured && !forceLocal) {
      let account;
      const workout = updateWorkout(state.active, { type: "rename", name: nameInput.value });
      state.active = workout;
      try {
        if (!syncState.user) {
          const guest = loadWorkoutState(storage);
          if (guest.error) throw new Error(guest.error);
          const failure = persistWorkoutState(storage, { ...guest.state, active: workout });
          if (failure) throw new Error(failure);
          closeDialog();
          await sync.signIn();
        }
        account = sync.getSnapshot().user?.uid;
        if (!account) throw new Error("Sign in to save this workout online.");
        sync.setDraft(workout);
        const saved = await sync.save(workout);
        if (sync.getSnapshot().user?.uid !== account) return;
        const guest = loadWorkoutState(storage);
        if (!guest.error && serializeWorkout(guest.state.active) === serializeWorkout(workout)) {
          persistWorkoutState(storage, { ...guest.state, active: createWorkout() });
        }
        state.active = sync.getSnapshot().draft;
        newlySavedId = saved.id; message = "Saved “" + workout.name + "” online.";
        if (dialog.open) closeDialog();
        view = "workouts"; render(); options.onNavigate?.("workouts");
      } catch (error) {
        if (account && sync.getSnapshot().user?.uid !== account) return;
        if (!dialog.open && state.active.items.length) openSaveDialog();
        nameInput.value = workout.name; saveError.textContent = error.message || "Your workout could not be saved online. Your selection is kept.";
      }
      return;
    }
    try {
      if (!storageReadable) throw new Error(storageMessage);
      const latest = loadWorkoutState(storage);
      if (latest.error) throw new Error(latest.error);
      if (latest.state.workouts.length >= 30) throw new Error("You can save up to 30 workouts.");
      const workout = updateWorkout(state.active, { type: "rename", name: nameInput.value });
      const id = crypto.randomUUID();
      const next = {
        ...latest.state, activeId: null, active: createWorkout(),
        workouts: [{ id, workout }, ...latest.state.workouts]
      };
      const failure = persistWorkoutState(storage, next);
      if (failure) throw new Error(failure);
      state = next;
      storageMessage = null;
      message = "Saved “" + workout.name + "”.";
      newlySavedId = id;
      closeDialog();
      view = "workouts";
      render();
      options.onNavigate?.("workouts");
    } catch (error) { saveError.textContent = error.message; }
  }

  function render() {
    closeSelectionPreview(false);
    deferredReorderRender = false; reorderActive = false;
    const previousReorderControllers = reorderControllers; reorderControllers = [];
    previousReorderControllers.forEach(controller => controller.destroy());
    refreshAfterImage = false;
    lightbox.close();
    if (dialog.open) closeDialog();
    const uid = syncState?.user?.uid ?? null;
    expandedWorkouts = renderedUid === uid
      ? new Map([...root.querySelectorAll("[data-saved-workout]")].map(card => [card.dataset.savedWorkout, card.open]))
      : new Map();
    renderedUid = uid;
    const fragment = document.createDocumentFragment();
    root.classList.toggle("workspace--selection-only", view === "selection");
    if (view === "selection") {
      const status = el("p", "workspace-message"); status.dataset.workspaceMessage = ""; status.setAttribute("role", "status");
      root.replaceChildren(el("header", "workspace-header"), status, renderSelectionBar(), dialog, importDialog, deleteDialog, selectionPreview, lightbox.dialog);
      updateAccount(); updateSelection(); return;
    }
    const header = el("header", "workspace-header");
    header.append(
      el("p", "eyebrow", "Your exercise notebook"),
      el("h1", "workspace-title", view === "workouts" ? "My Workouts" : "Your exercise library"),
      el("p", "workspace-lede", view === "workouts"
        ? syncState?.user ? "Your private workouts, synced to your Google account." : "Your saved exercise selections, kept in this browser."
        : "Select exercise cards, then save your selection as a workout.")
    );
    header.querySelector("h1").tabIndex = -1;
    const status = el("p", "workspace-message");
    status.dataset.workspaceMessage = "";
    status.setAttribute("role", "status");
    fragment.append(header, status, view === "workouts" ? renderSavedWorkouts() : renderLibrary(), dialog, importDialog, deleteDialog, selectionPreview, lightbox.dialog);
    root.replaceChildren(fragment);
    updateAccount();
    updateNotices();
    if (view === "exercises") updateSelection();
    else notifySelection();
  }

  function renderLibrary() {
    const section = el("section", "exercise-browser");
    section.setAttribute("aria-label", "Exercise library");
    const controls = el("div", "exercise-controls");
    const searchLabel = el("label", "workspace-field", "Search exercises");
    const search = el("input");
    search.type = "search"; search.value = query;
    search.placeholder = "Find a movement or source routine";
    search.dataset.exerciseSearch = "";
    searchLabel.append(search);
    controls.append(searchLabel);
    const fieldset = el("fieldset", "muscle-picker");
    fieldset.append(el("legend", "", "Choose muscle groups"));
    const chips = el("div", "muscle-chips");
    for (const [group, label] of EXERCISE_GROUPS) {
      const count = entries.filter(entry => entry.group === group).length;
      chips.append(button(label + " " + count, { "data-group": group, "aria-pressed": String(groups.has(group)) }));
    }
    fieldset.append(chips);
    const count = el("p", "exercise-count");
    count.setAttribute("role", "status");
    controls.append(fieldset,
      el("p", "classification-note", "Browsing groups are cto’s classifications. Each card keeps its original source demonstration."), count);
    const cards = el("div", "exercise-card-grid");
    section.append(controls, cards);
    section.append(renderSelectionBar());
    renderCardsInto(cards, count);
    return section;
  }

  function renderSelectionBar() {
    const bar = el("div", "selection-bar");
    bar.setAttribute("aria-label", "Workout selection");
    const selectedCount = el("p");
    selectedCount.dataset.selectionCount = "";
    selectedCount.setAttribute("role", "status");
    const actions = el("div", "selection-bar__actions");
    actions.append(button("Preview", { "data-open-preview": "", "aria-haspopup": "dialog", "aria-controls": selectionPreview.id }),
      button("Save workout", { "data-open-save": "" }, false));
    bar.append(selectedCount, actions);
    return bar;
  }

  function renderCardsInto(cards, count) {
    const filtered = filterExercises(entries, { query, groups: [...groups] });
    count.textContent = filtered.length + " of " + entries.length + " exercises";
    const fragment = document.createDocumentFragment();
    if (!filtered.length) fragment.append(el("p", "catalog-state", "No exercises match. Try another muscle group or search term."));
    for (const entry of filtered) {
      const card = el("article", "library-card");
      card.dataset.exerciseCard = entry.id;
      const checkbox = el("input", "card-selection-input");
      checkbox.type = "checkbox";
      checkbox.dataset.selectExercise = entry.id;
      checkbox.setAttribute("aria-label", "Select " + entry.name);
      card.append(checkbox, exerciseImage(entry));
      const body = el("div", "library-card__body");
      const groupLabel = EXERCISE_GROUPS.find(([id]) => id === entry.group)[1];
      body.append(
        el("p", "exercise-category", groupLabel + " · " + entry.equipment),
        el("h2", "", entry.name), el("p", "exercise-source-title", entry.source.title),
        el("p", "exercise-authority", entry.source.authority === "curator_authored" ? "Curator-authored source routine" : "Source-evidenced routine"),
        sourceNotes(entry)
      );
      card.append(body); fragment.append(card);
    }
    cards.replaceChildren(fragment);
  }

  function refreshCards() {
    renderCardsInto(root.querySelector(".exercise-card-grid"), root.querySelector(".exercise-count"));
    updateSelection();
  }

  function renderSavedWorkouts() {
    const section = el("section", "saved-workouts");
    section.setAttribute("aria-label", "Saved workouts");
    const savedWorkouts = syncState?.user ? syncState.workouts : state.workouts;
    if (!savedWorkouts.length) {
      const loading = syncState?.user && syncState.phase === "loading";
      section.append(el("p", "catalog-state", loading ? "Loading your online workouts…" : !syncState?.user && loaded.error ? "Your saved workouts are unavailable." : "No saved workouts yet. Select exercise cards to create your first one."));
    }
    section.append(button("Browse exercises", { "data-browse-exercises": "" }));
    if (syncState?.user && localWorkouts().length) {
      const notice = el("aside", "local-import-notice");
      const count = localWorkouts().length;
      notice.append(el("p", "", `${count} ${count === 1 ? "workout is" : "workouts are"} saved only in this browser. Review them before importing to this Google account.`), button("Review local workouts", { "data-open-import": "" }));
      section.append(notice);
    }
    const workoutList = el('ol', 'saved-workouts-list'); workoutList.setAttribute('aria-label', 'Your saved workouts');
    const listHelp = el('p', 'workout-list-reorder-help', 'Drag a workout’s grip to change its position, or use the Up and Down arrow keys.');
    listHelp.hidden = savedWorkouts.length < 2; section.append(listHelp, workoutList);
    for (const saved of savedWorkouts) {
      const shell = el("li", "saved-workout-shell"); shell.dataset.savedWorkoutShell = saved.id;
      const card = el("details", "saved-workout-card");
      card.dataset.savedWorkout = saved.id;
      card.open = expandedWorkouts.get(saved.id) ?? saved.id === newlySavedId;
      const summary = el("summary");
      const name = el("span", "saved-workout-name", saved.workout.name);
      name.dataset.savedName = "";
      summary.append(name, el("span", "saved-workout-count", saved.workout.items.length + (saved.workout.items.length === 1 ? " exercise" : " exercises")));
      const actions = el("span", "saved-workout-actions");
      const preview = button("Back to preview", { "data-back-to-preview": saved.id, "aria-label": "Back to preview: " + saved.workout.name });
      preview.disabled = busy() || Boolean(reorderActive);
      const ownerUid = syncState?.user?.uid ?? null;
      preview.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); backToPreview(saved.id, ownerUid); });
      const remove = button("Delete", { "data-delete-workout": saved.id, "aria-label": "Delete " + saved.workout.name });
      remove.classList.add("saved-workout-delete"); remove.disabled = busy();
      remove.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); openDeleteDialog(saved); });
      actions.append(preview, remove);
      const list = el("ol", "saved-exercise-list");
      list.setAttribute("aria-label", "Exercises in " + saved.workout.name);
      const reorderHelp = el("p", "exercise-reorder-help", "Drag the grip to reorder, or click it for move buttons. You can also use the Up and Down arrow keys.");
      reorderHelp.hidden = saved.workout.items.length < 2;
      for (const item of saved.workout.items) {
        const row = el("li", "saved-exercise");
        row.dataset.savedExercise = item.exerciseId;
        const entry = byId.get(item.exerciseId);
        if (entry) {
          row.append(exerciseImage(entry, "saved"));
          const body = el("div", "saved-exercise__body");
          body.append(el("h3", "", entry.name));
          if (!entry.illustration) body.append(el("p", "exercise-source-title", entry.source.title), sourceNotes(entry));
          row.append(body);
        } else {
          const body = el("div", "saved-exercise__body");
          body.append(el("h3", "", "Exercise unavailable"), el("p", "", "This movement is no longer in the current library."));
          row.append(el("div", "saved-exercise__image image-placeholder", "Image not available"), body);
        }
        list.append(row);
      }
      const controller = mountExerciseReorder(list, {
        canReorder: () => !busy() && (!reorderActive || reorderActive === 'exercise-' + saved.id),
        onReorder: (next, previous, exerciseId) => { void saveExerciseOrder(saved.id, previous, next, exerciseId); },
        onActivity: active => {
          reorderActivity('exercise-' + saved.id, active);
        },
        onAnnounce: text => { message = text; updateNotices(); }
      });
      reorderControllers.push(controller);
      card.append(summary, reorderHelp, list); shell.append(card, actions); workoutList.append(shell);
    }
    reorderControllers.push(mountExerciseReorder(workoutList, {
      kind: 'workout',
      canReorder: () => !busy() && (!reorderActive || reorderActive === 'workout-list') && savedWorkouts.length <= MAX_SAVED_WORKOUT_ORDER && (!syncState?.user || syncState.orderRevision !== null),
      onReorder: (next, previous, id) => { void saveWorkoutListOrder(previous, next, id); },
      onActivity: active => reorderActivity('workout-list', active),
      onAnnounce: text => { message = text; updateNotices(); }
    }));
    return section;
  }

  root.addEventListener("click", event => {
    const target = event.target;
    const groupButton = target.closest("button[data-group]");
    if (groupButton && root.contains(groupButton)) {
      const group = groupButton.dataset.group;
      groups.has(group) ? groups.delete(group) : groups.add(group);
      groupButton.setAttribute("aria-pressed", String(groups.has(group)));
      refreshCards(); return;
    }
    if (target.closest("[data-open-preview]")) { openSelectionPreview(); return; }
    if (target.closest("[data-open-save]")) { openSaveDialog(); return; }
    if (target.closest("[data-open-import]")) { openImportDialog(); return; }
    if (target.closest("[data-browse-exercises]")) {
      view = options.browseView ? "selection" : "exercises"; render(); options.onNavigate?.(options.browseView ?? "exercises"); return;
    }
    const card = target.closest("[data-exercise-card]");
    if (card && root.contains(card) && !target.closest("a,button,input,label,details")) {
      toggleSelection(card.dataset.exerciseCard);
    }
  });
  root.addEventListener("change", event => {
    if (event.target.matches("[data-select-exercise]")) toggleSelection(event.target.dataset.selectExercise);
  });
  root.addEventListener("input", event => {
    if (event.target.matches("[data-exercise-search]")) {
      query = event.target.value; refreshCards();
    }
  });

  let unsubscribe = () => {};
  function onSyncChange(next) {
    const previousUid = syncState?.user?.uid ?? null;
    const nextUid = next.user?.uid ?? null;
    syncState = next;
    if (previousUid !== nextUid) {
      reorderPending = null; deferredReorderRender = false;
      const guestSelection = state.active;
      newlySavedId = null; message = ""; importPreview = null; deletePreview = null;
      deleteDescription.textContent = ""; deleteError.textContent = ""; deleteFocusId = null;
      if (dialog.open) closeDialog();
      if (importDialog.open) importDialog.close();
      if (deleteDialog.open) deleteDialog.close();
      if (nextUid) {
        state.active = next.draft;
        if (!previousUid && !next.draft.items.length && guestSelection.items.length) {
          state.active = guestSelection;
          try { sync.setDraft(guestSelection); } catch (error) { message = error.message; }
        }
      } else state = loadWorkoutState(storage).state;
      syncState = sync.getSnapshot();
      render();
    } else {
      if (nextUid) state.active = next.draft;
      if (view === "workouts" && (reorderActive || reorderPending)) deferredReorderRender = true;
      if (view === "workouts" && lightbox.dialog.open) refreshAfterImage = true;
      if (!root.querySelector(".workspace-header") || view === "workouts" && !importDialog.open && !dialog.open && !deleteDialog.open && !lightbox.dialog.open && !reorderActive && !reorderPending) render();
      else { updateAccount(); if (["exercises", "selection"].includes(view)) updateSelection(); else updateNotices(); }
    }
  }
  function connectSync(next) {
    unsubscribe();
    sync = next;
    unsubscribe = sync.subscribe(onSyncChange);
  }
  if (sync) connectSync(sync);

  return { connectSync, selection: {
    toggle: toggleSelection,
    subscribe(listener) { selectionListeners.add(listener); listener(selectionSnapshot()); return () => selectionListeners.delete(listener); }
  }, destroy() { selectionListeners.clear(); unsubscribe(); reorderPending = null; deferredReorderRender = false; reorderControllers.forEach(controller => controller.destroy()); reorderControllers = []; refreshAfterImage = false; closeSelectionPreview(false); lightbox.close(); }, show(nextView) {
    view = nextView === "workouts" ? "workouts" : nextView === "selection" ? "selection" : "exercises";
    render();
    if (view === "workouts") root.querySelector("h1").focus({ preventScroll: true });
  } };
}
