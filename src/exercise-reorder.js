// Pointer events cover mouse, pen and touch. Only the grip disables touch
// scrolling; images and source notes keep their usual interactions.
export function mountExerciseReorder(list, { canReorder, onReorder, onActivity, onAnnounce, kind = 'exercise', scrollContainer = null }) {
  const workoutMode = kind === 'workout';
  const previewMode = kind === 'selection';
  const itemKey = workoutMode ? 'savedWorkoutShell' : previewMode ? 'previewExercise' : 'savedExercise';
  const itemSelector = workoutMode ? '[data-saved-workout-shell]' : previewMode ? '[data-preview-exercise]' : '[data-saved-exercise]';
  const handleKey = workoutMode ? 'workoutReorderHandle' : 'reorderHandle';
  const stepKey = workoutMode ? 'workoutReorderStep' : 'reorderStep';
  const handleSelector = workoutMode ? '[data-workout-reorder-handle]' : '[data-reorder-handle]';
  const stepSelector = workoutMode ? '[data-workout-reorder-step]' : '[data-reorder-step]';
  const prefix = workoutMode ? 'workout-reorder' : 'exercise-reorder';
  const draggingClass = workoutMode ? 'saved-workout--dragging' : 'saved-exercise--dragging';
  const listDraggingClass = workoutMode ? 'saved-workouts-list--dragging' : 'saved-exercise-list--dragging';
  const rows = () => [...list.children];
  const ids = () => rows().map(row => row.dataset[itemKey]);
  const arrange = order => {
    const left = window.scrollX, top = window.scrollY;
    const innerTop = scrollContainer?.scrollTop, innerLeft = scrollContainer?.scrollLeft;
    const byId = new Map(rows().map(row => [row.dataset[itemKey], row]));
    order.forEach(id => { if (byId.has(id)) list.append(byId.get(id)); });
    // Moving connected rows can shift Chromium's scroll anchor before saving.
    if (window.scrollX !== left || window.scrollY !== top) window.scrollTo({ left, top, behavior: 'instant' });
    if (scrollContainer) { scrollContainer.scrollTop = innerTop; scrollContainer.scrollLeft = innerLeft; }
  };
  let active = null, scrollTimer = null, suppressClick = null;
  const animations = new Map();
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  function stopAnimations() { animations.forEach(animation => animation.cancel()); animations.clear(); }
  function midpoint(row) {
    if (!row.offsetParent) { const rect = row.getBoundingClientRect(); return rect.top + rect.height / 2; }
    if (scrollContainer) return scrollContainer.getBoundingClientRect().top + row.offsetTop - scrollContainer.scrollTop + row.offsetHeight / 2;
    // Layout positions stay stable while the other cards are animating.
    let top = 0, node = row;
    while (node) { top += node.offsetTop; node = node.offsetParent; }
    return top - window.scrollY + row.offsetHeight / 2;
  }
  function floatCard() {
    const ghost = active.row.cloneNode(true);
    ghost.classList.add(workoutMode ? 'workout-drag-preview' : 'exercise-drag-preview'); ghost.removeAttribute(workoutMode ? 'data-saved-workout-shell' : previewMode ? 'data-preview-exercise' : 'data-saved-exercise'); ghost.removeAttribute('id');
    ghost.querySelectorAll('[data-saved-workout],[data-saved-exercise],[data-preview-exercise]').forEach(node => { node.removeAttribute('data-saved-workout'); node.removeAttribute('data-saved-exercise'); node.removeAttribute('data-preview-exercise'); });
    ghost.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('inert', ''); ghost.inert = true;
    ghost.style.width = `${active.width}px`; ghost.style.height = `${active.height}px`;
    ghost.style.transformOrigin = `${active.offsetX}px ${active.offsetY}px`;
    if (!workoutMode) ghost.style.counterReset = `saved-movement ${active.original.indexOf(active.row.dataset[itemKey]) + 1}`;
    ghost.style.counterIncrement = 'none';
    (list.closest('dialog') ?? document.body).append(ghost); active.ghost = ghost;
  }
  function positionCard() {
    if (!active?.ghost) return;
    const scale = active.scale, originShift = active.offsetX * (scale - 1);
    const x = Math.max(8 + originShift, Math.min(active.x - active.offsetX, window.innerWidth - active.width * scale + originShift - 8));
    const y = active.y - active.offsetY;
    active.ghost.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  }
  function refresh() {
    const items = rows();
    items.forEach((row, index) => {
      row.querySelector(handleSelector).disabled = !canReorder() || items.length < 2;
      row.querySelectorAll(stepSelector).forEach(button => {
        button.disabled = !canReorder() || index + Number(button.dataset[stepKey]) < 0 || index + Number(button.dataset[stepKey]) >= items.length;
      });
    });
  }
  function closeMenus() {
    list.querySelectorAll(handleSelector).forEach(button => button.setAttribute("aria-expanded", "false"));
    list.querySelectorAll(`.${prefix}-actions`).forEach(group => { group.hidden = true; });
  }
  for (const row of rows()) {
    const title = row.querySelector(workoutMode ? '[data-saved-name]' : 'h3')?.textContent || kind;
    const name = workoutMode ? 'workout ' + title : title;
    const controls = document.createElement('div'); controls.className = workoutMode ? 'workout-order-controls' : 'exercise-order-controls';
    const handle = document.createElement('button'); handle.type = 'button'; handle.className = prefix + '-handle';
    handle.dataset[handleKey] = ""; handle.textContent = "⠿";
    handle.setAttribute('aria-label', 'Reorder ' + name); handle.setAttribute('aria-expanded', 'false');
    handle.title = 'Drag to reorder, or use the Up and Down arrow keys';
    const actions = document.createElement('div'); actions.className = prefix + '-actions'; actions.hidden = true;
    for (const [direction, text, label] of [[-1, '↑', 'up'], [1, '↓', 'down']]) {
      const button = document.createElement('button'); button.type = 'button'; button.className = prefix + '-step';
      button.dataset[stepKey] = direction; button.textContent = text; button.setAttribute('aria-label', `Move ${name} ${label}`);
      actions.append(button);
    }
    controls.append(handle, actions); row.prepend(controls);
  }
  refresh();
  function requestStep(row, direction) {
    if (!canReorder() || active) return;
    const original = ids(), index = original.indexOf(row.dataset[itemKey]), target = index + direction;
    if (target < 0 || target >= original.length) return;
    const next = [...original]; [next[index], next[target]] = [next[target], next[index]];
    arrange(next); closeMenus(); onReorder(next, original, row.dataset[itemKey]);
  }
  function click(event) {
    const handle = event.target.closest(handleSelector);
    if (handle && list.contains(handle)) {
      if (suppressClick === handle || !canReorder()) return;
      const open = handle.getAttribute('aria-expanded') !== 'true'; closeMenus();
      handle.setAttribute('aria-expanded', String(open)); handle.nextElementSibling.hidden = !open;
      refresh(); return;
    }
    const step = event.target.closest(stepSelector);
    if (step && !step.disabled && list.contains(step)) requestStep(step.closest(itemSelector), Number(step.dataset[stepKey]));
  }
  function keydown(event) {
    const handle = event.target.closest?.(handleSelector);
    if (!handle || !list.contains(handle)) return;
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); requestStep(handle.closest(itemSelector), event.key === 'ArrowUp' ? -1 : 1);
    } else if (event.key === 'Escape') { closeMenus(); handle.focus({ preventScroll: true }); }
  }
  function previewAt(y) {
    if (!active?.moved) return;
    const others = rows().filter(row => row !== active.row);
    const center = y - active.offsetY + active.height / 2;
    const target = others.find(row => center < midpoint(row));
    if (active.row.nextElementSibling !== (target ?? null)) {
      const before = new Map(others.map(row => [row, row.getBoundingClientRect()]));
      stopAnimations();
      list.insertBefore(active.row, target ?? null);
      active.handle.setPointerCapture?.(active.pointerId);
      if (!reducedMotion()) for (const row of others) {
        const old = before.get(row), next = row.getBoundingClientRect();
        const x = old.left - next.left, y = old.top - next.top;
        if ((x || y) && typeof row.animate === 'function') {
          const animation = row.animate([{ transform: `translate3d(${x}px, ${y}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }], { duration: 180, easing: 'cubic-bezier(.2,.7,.2,1)' });
          animations.set(row, animation);
          animation.finished?.then(() => { if (animations.get(row) === animation) animations.delete(row); }, () => {});
        }
      }
    }
  }
  function scrollTick() {
    if (!active) return;
    if (active.moved) {
      const edge = 72, y = active.y;
      const bounds = scrollContainer?.getBoundingClientRect();
      const top = bounds ? Math.max(0, bounds.top) : 0;
      const bottom = bounds ? Math.min(window.innerHeight, bounds.bottom) : window.innerHeight;
      const distance = y < top + edge ? y - (top + edge) : y > bottom - edge ? y - (bottom - edge) : 0;
      if (distance) {
        const step = Math.max(-18, Math.min(18, distance / 4));
        if (scrollContainer) scrollContainer.scrollTop += step;
        else window.scrollBy(0, step);
        previewAt(y);
      }
    }
    scrollTimer = setTimeout(scrollTick, 16);
  }
  function finish(commit) {
    if (!active) return;
    const drag = active, next = ids(); active = null;
    stopAnimations();
    clearTimeout(scrollTimer); scrollTimer = null;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', escape);
    window.removeEventListener('blur', blur);
    document.removeEventListener('visibilitychange', visibility);
    drag.ghost?.remove(); drag.row.classList.remove(draggingClass); list.classList.remove(listDraggingClass);
    if (drag.handle.hasPointerCapture?.(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId);
    if (!commit) arrange(drag.original);
    if (drag.moved) {
      suppressClick = drag.handle; setTimeout(() => { suppressClick = null; }, 0);
      if (!commit) onAnnounce('Reordering canceled.');
    }
    if (commit && JSON.stringify(next) !== JSON.stringify(drag.original)) onReorder(next, drag.original, drag.row.dataset[itemKey]);
    onActivity(false); refresh();
  }
  function move(event) {
    if (!active || event.pointerId !== active.pointerId) return;
    event.preventDefault(); active.x = event.clientX; active.y = event.clientY;
    if (!active.moved && Math.hypot(active.x - active.startX, active.y - active.startY) >= 5) {
      active.moved = true; floatCard(); active.row.classList.add(draggingClass); list.classList.add(listDraggingClass);
    }
    positionCard();
    previewAt(active.y);
  }
  function up(event) {
    if (!active || event.pointerId !== active.pointerId) return;
    const bounds = list.getBoundingClientRect();
    finish(event.clientX >= bounds.left && event.clientX <= bounds.right &&
      event.clientY >= (scrollContainer ? Math.max(0, bounds.top) : 0) &&
      event.clientY <= (scrollContainer ? Math.min(window.innerHeight, bounds.bottom) : window.innerHeight));
  }
  function cancel(event) { if (event.pointerId === active?.pointerId) finish(false); }
  function escape(event) { if (event.key === 'Escape') { event.preventDefault(); finish(false); } }
  function blur() { finish(false); }
  function visibility() { if (document.hidden) finish(false); }
  function down(event) {
    const handle = event.target.closest(handleSelector);
    if (!handle || !list.contains(handle) || handle.disabled || !canReorder() || active || event.isPrimary === false || event.button !== 0) return;
    closeMenus(); handle.focus({ preventScroll: true });
    const row = handle.closest(itemSelector), rect = row.getBoundingClientRect();
    active = { handle, row, pointerId: event.pointerId, original: ids(), startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false,
      width: rect.width, height: rect.height, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, scale: reducedMotion() ? 1 : 1.01 };
    handle.setPointerCapture?.(event.pointerId); onActivity(true);
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', escape);
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    // Scrolling must continue even when the browser pauses rendering frames.
    scrollTimer = setTimeout(scrollTick, 16);
  }
  list.addEventListener('pointerdown', down); list.addEventListener('click', click); list.addEventListener('keydown', keydown);
  return { refresh, destroy() {
    finish(false); stopAnimations(); list.removeEventListener('pointerdown', down); list.removeEventListener('click', click); list.removeEventListener('keydown', keydown);
  } };
}
