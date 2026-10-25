export function renderWorkoutAccount(state, actions) {
  const panel = document.createElement("section");
  panel.className = "account-panel"; panel.dataset.accountPanel = "";
  panel.setAttribute("aria-label", "Account and workout sync");
  const description = document.createElement("div");
  const title = document.createElement("strong"), detail = document.createElement("p");
  detail.className = "account-detail";
  if (!state.configured) {
    title.textContent = "Saved in this browser";
    detail.textContent = "Online sync is not connected yet. Your local workouts are still available here.";
  } else if (state.user) {
    title.textContent = state.user.displayName || state.user.email || "Your Google account";
    detail.textContent = "Your online workouts are private to this Google account.";
  } else {
    title.textContent = "Use your workouts on any device";
    detail.textContent = "Sign in with Google to save online and open your workouts on your phone.";
  }
  description.append(title, detail); panel.append(description);
  if (state.configured) {
    const controls = document.createElement("div"); controls.className = "account-actions";
    const busy = ["checking", "signing-in", "signing-out", "saving", "importing", "deleting", "reordering"].includes(state.phase);
    const status = document.createElement("span"); status.className = "sync-status"; status.setAttribute("role", "status");
    const labels = { checking: "Checking account…", "signing-in": "Opening Google sign-in…", "signing-out": "Signing out…", loading: "Loading online workouts…", saving: "Saving online…", importing: "Importing…", deleting: "Deleting online…", reordering: "Saving order…", error: "Sync needs attention" };
    status.textContent = labels[state.phase] || (state.user ? state.pending ? "Unfinished save — retry to sync" : "Connected" : "Local saves stay in this browser");
    controls.append(status);
    const button = document.createElement("button"); button.type = "button"; button.disabled = busy;
    button.className = "button " + (state.user ? "button--secondary" : "button--google");
    button.textContent = state.user ? "Sign out" : "Continue with Google";
    button.dataset[state.user ? "signOut" : "signIn"] = "";
    button.addEventListener("click", state.user ? actions.signOut : actions.signIn);
    controls.append(button);
    if (state.user && state.phase === "error") {
      const retry = document.createElement("button"); retry.type = "button"; retry.className = "button button--secondary";
      retry.textContent = "Retry connection"; retry.dataset.retrySync = ""; retry.addEventListener("click", actions.refresh); controls.append(retry);
    }
    panel.append(controls);
  }
  for (const text of [state.error, state.warning].filter(Boolean)) {
    const notice = document.createElement("p"); notice.className = "account-notice"; notice.setAttribute("role", "alert"); notice.textContent = text; panel.append(notice);
  }
  return panel;
}
