package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Build;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityManager;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import static android.view.View.*;
import static android.view.ViewGroup.LayoutParams.*;
import static android.widget.LinearLayout.VERTICAL;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;
import static io.github.linhui0813byte.gymcoach.Views.*;
import static io.github.linhui0813byte.gymcoach.ClassicScreen.exerciseCount;

public final class CoachActivity extends Activity {
    private final Updater updater = new Updater(this);
    private Views ui;
    private Illustrations illustrations;
    private Artwork artwork;
    private ClassicScreen screen;
    private UpdatesSheet updates;
    private Map<String, Exercise> exercises;
    private Coach coach;
    private DraftStore drafts;
    private boolean protectDrafts;
    private LinearLayout feedbackBar;
    private Runnable feedbackTimeout;
    private ListDrag list;
    private EditText input;
    private AlertDialog dialog;
    private int libraryPosition, libraryOffset;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ui = new Views(this);
        java.nio.file.Path art = getNoBackupFilesDir().toPath().resolve("illustrations-v1");
        illustrations = new Illustrations(art);
        try {
            exercises = Exercise.read(getAssets());
        } catch (IOException | JSONException invalid) {
            exercises = Collections.emptyMap();
        }
        coach = new Coach(exercises.keySet(), id -> exercises.get(id).group,
                new WorkoutStore(getNoBackupFilesDir().toPath().resolve("workouts.bin")));
        drafts = new DraftStore(getNoBackupFilesDir().toPath().resolve("drafts.bin"));
        try { drafts.restore(coach); }
        catch (IOException | SecurityException failed) {
            protectDrafts = true;
            notice("Saved drafts couldn’t be read. The original file was left untouched.");
        }
        buildScreen();
        artwork = new Artwork(this, screen.artStatus, illustrations, exercises.keySet(), art, this::useCatalog);
        boolean restoreList = false;
        if (state != null) {
            coach.restoreDraft(state.getString("region"), state.getStringArrayList("selection"),
                    state.getString("name", ""), state.getBoolean("preview"));
            coach.restoreAside(state.getStringArrayList("aside"), state.getString("asideName", ""));
            libraryPosition = state.getInt("position");
            libraryOffset = state.getInt("offset");
            if (state.getBoolean("workouts")) {
                coach.show(WORKOUTS);
                int opened = state.getInt("opened", -1);
                restoreList = opened < 0;
                if (opened >= 0 && opened < coach.workouts.size()) {
                    Workout candidate = coach.workouts.get(opened);
                    // Only a scroll/expansion hint. Edits always check the full snapshot.
                    if (candidate.name.equals(state.getString("openedName"))
                            && candidate.ids.hashCode() == state.getInt("openedOrder")) {
                        coach.open(opened);
                        restoreList = true;
                    }
                }
                if (restoreList && state.getBoolean("editing")) coach.toggleEdit();
            }
        }
        render();
        if (state != null && (coach.preview || restoreList)) {
            list.setSelectionFromTop(state.getInt("listPosition"), state.getInt("listOffset"));
        }
        if (state != null && state.getBoolean("naming")) nameWorkout();
    }

    private ResourceManifest displayedCatalog;
    private void useCatalog(ResourceManifest manifest) {
        if (list.active()) {
            list.afterDrag = () -> useCatalog(manifest);
            return;
        }
        if (updates != null) updates.display(manifest);
        if (displayedCatalog == null || !manifest.identity.equals(displayedCatalog.identity)) {
            String anchor = null;
            if (coach.browsing()) {
                rememberPosition();
                if (libraryPosition < coach.rows().size() && libraryPosition >= 0) anchor = coach.rows().get(libraryPosition);
            }
            exercises = Exercise.from(manifest);
            coach.replaceLibrary(exercises.keySet(), id -> exercises.get(id).group);
            displayedCatalog = manifest;
            if (coach.browsing()) {
                int restored = coach.rows().indexOf(anchor);
                if (restored >= 0) libraryPosition = restored;
                render();
                return;
            }
        }
        if (list.getAdapter() instanceof BaseAdapter) ((BaseAdapter) list.getAdapter()).notifyDataSetChanged();
    }

    private void buildScreen() {
        screen = new ClassicScreen(this, ui, this::chooseRegion);
        list = screen.list;
        feedbackBar = screen.feedback;
        screen.more.setOnClickListener(v -> {
            if (!coach.browsing()) return;
            if (updates == null) {
                updates = new UpdatesSheet(this, ui, updater, artwork);
                if (displayedCatalog != null) updates.display(displayedCatalog);
            }
            updates.show();
        });
        screen.library.setOnClickListener(v -> navigate(LIBRARY_TAB));
        screen.workouts.setOnClickListener(v -> navigate(WORKOUTS));
        screen.edit.setOnClickListener(v -> {
            if (!list.active() && coach.toggleEdit()) renderAtCurrentPosition();
        });
        screen.back.setOnClickListener(v -> closeSubview());
        screen.save.setOnClickListener(v -> nameWorkout());
        OnClickListener swap = v -> {
            if (list.active()) return;
            rememberPosition();
            if (!coach.returnToDraft()) return;
            keepDrafts();
            render();
            notice(coach.aside() == null ? "Draft restored." : "Draft restored. Your other draft is set aside.");
        };
        screen.swap.setOnClickListener(swap);
        screen.previewSwap.setOnClickListener(swap);
        screen.preview.setOnClickListener(v -> {
            if (!coach.browsing() || !coach.canUseSelection()) return;
            rememberPosition();
            coach.openPreview();
            keepDrafts();
            render();
        });
        setContentView(screen);
    }

    private void chooseRegion(Coach.Region region) {
        if (!coach.browsing()) return;
        if (coach.region == region) {
            screen.filters.reveal();
            return;
        }
        coach.filter(region);
        libraryPosition = libraryOffset = 0;
        render();
    }

    private void rememberPosition() {
        if (coach.browsing() && list.getChildCount() > 0) {
            libraryPosition = list.getFirstVisiblePosition();
            libraryOffset = list.getChildAt(0).getTop() - list.getPaddingTop();
        }
    }

    private void navigate(Coach.Tab tab) {
        if (tab == coach.tab || list.active()) return;
        rememberPosition();
        coach.show(tab);
        render();
    }

    private void closeSubview() {
        if (list.active()) {
            list.cancel();
            return;
        }
        boolean editing = coach.editing();
        int opened = coach.workouts.indexOf(coach.opened);
        if (!coach.back()) return;
        if (editing) {
            renderAtCurrentPosition();
            return;
        }
        render();
        if (opened >= 0) list.setSelection(opened);
        if (coach.browsing()) keepDrafts();
    }

    private void renderAtCurrentPosition() {
        int first = list.getFirstVisiblePosition();
        int offset = list.getChildCount() == 0 ? 0 : list.getChildAt(0).getTop() - list.getPaddingTop();
        render();
        list.setSelectionFromTop(first, offset);
    }

    private void render() {
        list.cancel();
        if (coach.feedback() == null && coach.draftUndo() == null) hideFeedback();
        screen.bind(coach);
        if (coach.preview) {
            list.setAdapter(new Preview());
        } else if (coach.browsing()) {
            screen.empty.setText(coach.available() ? "No exercises in this region yet."
                    : "Exercise library unavailable.\nYour saved workouts are still on this device.");
            List<String> ids = coach.rows();
            list.setAdapter(new Library(ids));
            if (!ids.isEmpty()) {
                list.setSelectionFromTop(Math.min(libraryPosition, ids.size() - 1), libraryOffset);
            }
        } else {
            screen.empty.setText(coach.unreadable
                    ? "Can’t read saved workouts. Your data has been left untouched."
                    : "No workouts yet\n\nSelect exercises in the library, then preview and save your workout.");
            showWorkouts();
        }
    }

    private Workouts showWorkouts() {
        Workouts adapter = new Workouts();
        list.setAdapter(adapter);
        SavedRows.Row target = adapter.rows.pinned();
        screen.pin(coach, target, v -> {
            if (!adapter.current()) return;
            Coach.Change result = coach.copyToPreview(target);
            if (result == Coach.Change.NEEDS_CHOICE) askPreview(coach.pendingPreview());
            else if (applied(result)) showCopy();
        });
        return adapter;
    }

    private final class Library extends BaseAdapter {
        final List<String> ids;
        Library(List<String> ids) { this.ids = ids; }
        @Override public int getCount() { return ids.size(); }
        @Override public String getItem(int index) { return ids.get(index); }
        @Override public long getItemId(int index) { return index; }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            LibraryRow row = recycled == null
                    ? new LibraryRow(CoachActivity.this, ui, illustrations) : (LibraryRow) recycled;
            String id = getItem(index);
            Exercise exercise = exercises.get(id);
            row.bind(exercise, coach.selected.contains(id), v -> {
                if (list.getAdapter() == this) coach.inspect(id, key -> enlarge(exercises.get(key)));
            }, v -> {
                if (list.getAdapter() != this || !coach.toggle(id)) return;
                refreshDraft();
                showDraftFeedback(null);
            });
            return row;
        }
    }

    private void refreshDraft() {
        keepDrafts();
        if (coach.preview && list.getAdapter() instanceof Preview) {
            ((Preview) list.getAdapter()).refresh();
        } else if (coach.browsing() && list.getAdapter() instanceof Library) {
            screen.bindDraft(coach);
            ((Library) list.getAdapter()).notifyDataSetChanged();
        } else {
            // Removing the last Preview row and undoing it both change screens.
            render();
        }
    }

    private void move(String id, int destination) {
        if (!(list.getAdapter() instanceof Preview) || !coach.move(id, destination)) return;
        View target = list.getChildAt(destination - list.getFirstVisiblePosition());
        int offset = target == null ? 0 : Math.max(0, Math.min(target.getTop() - list.getPaddingTop(),
                list.getHeight() - list.getPaddingTop() - list.getPaddingBottom() - target.getHeight()));
        refreshDraft();
        if (!list.restoreDropPosition()) list.setSelectionFromTop(destination, offset);
        String name = exercises.containsKey(id) ? exercises.get(id).name : "Unavailable exercise";
        showDraftFeedback(name + " moved to position " + (destination + 1) + " of " + coach.selected.size());
    }

    private final class Preview extends BaseAdapter {
        // The adapter count must stay fixed until ListView receives its change notification.
        private final List<String> original = new ArrayList<>(coach.selected);
        private List<String> ids = original;

        void refresh() {
            ids = new ArrayList<>(coach.selected);
            notifyDataSetChanged();
            screen.bindDraft(coach);
        }

        // The final action scrolls with the movements and is never a drag destination.
        @Override public int getCount() { return ids.size() + 1; }
        @Override public String getItem(int index) { return index == ids.size() ? null : ids.get(list.originalAt(index)); }
        @Override public int getViewTypeCount() { return 2; }
        @Override public int getItemViewType(int index) { return index == ids.size() ? 1 : 0; }
        @Override public boolean hasStableIds() { return true; }
        @Override public long getItemId(int index) {
            return index == ids.size() ? Long.MAX_VALUE : original.indexOf(getItem(index));
        }
        @Override public View getView(int index, View recycled, ViewGroup parent) {
            if (index == ids.size()) {
                if (recycled != null) return recycled;
                Button add = ui.button("Add exercises", v -> {
                    if (list.getAdapter() == this && coach.preview && !coach.naming && !list.active()) closeSubview();
                });
                ui.surface(add, PAPER, 0);
                add.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
                add.setPaddingRelative(ui.dp(ui.edge), ui.dp(8), ui.dp(ui.edge), ui.dp(8));
                add.setCompoundDrawablePadding(ui.dp(8));
                add.setCompoundDrawablesRelativeWithIntrinsicBounds(ui.icon(ClassicIcon.Mark.ADD, BLUE, 18),
                        null, null, null);
                return add;
            }
            PreviewRow row = recycled == null
                    ? new PreviewRow(CoachActivity.this, ui, illustrations) : (PreviewRow) recycled;
            String id = getItem(index);
            Exercise exercise = exercises.get(id);
            List<String> bound = ids;
            String label = exercise == null ? "Unavailable exercise" : exercise.name;
            row.details.bind(exercise, index + 1, v -> {
                if (current(bound) && exercise != null) enlarge(exercise);
            });
            list.bindGrip(row.grip, label, list.originalAt(index), index, ids.size(), i -> i, () -> valid(bound),
                    hit -> hit < bound.size() ? hit : -1, to -> move(id, to));
            row.remove.setContentDescription("Remove " + label + ", exercise " + (index + 1));
            row.remove.setOnClickListener(v -> {
                if (!current(bound) || !coach.deselect(id)) return;
                refreshDraft();
                showDraftFeedback(null);
            });
            return list.bindRow(row, index);
        }

        private boolean valid(List<String> bound) {
            return list.getAdapter() == this && ids == bound && coach.preview && !coach.naming
                    && bound.equals(coach.selected);
        }

        private boolean current(List<String> bound) {
            return valid(bound) && !list.active();
        }
    }

    private final class Workouts extends BaseAdapter {
        private final SavedRows rows = new SavedRows(coach);
        private final int count = coach.unreadable ? 0 : rows.size();

        @Override public int getCount() { return count; }
        @Override public SavedRows.Row getItem(int index) { return rows.at(list.originalAt(index)); }
        @Override public long getItemId(int index) { return index; }
        @Override public int getViewTypeCount() { return 2; }
        @Override public int getItemViewType(int index) { return getItem(index).isHeader() ? 0 : 1; }

        private boolean valid() { return list.getAdapter() == this && rows.current(coach); }

        private boolean current() { return valid() && !list.active(); }

        @Override public View getView(int index, View recycled, ViewGroup parent) {
            SavedRows.Row row = getItem(index);
            // Look up content and actions by identity, but number the projected group.
            int expanded = list.displayedAt(rows.expanded);
            int workout = rows.workoutAt(index, expanded);
            String label = "workout " + (workout + 1) + ", " + row.workout.name;
            if (row.isHeader()) {
                WorkoutCard.Header card = recycled == null ? new WorkoutCard.Header(CoachActivity.this, ui)
                        : (WorkoutCard.Header) recycled;
                card.bind(row.workout.name, exerciseCount(row.workout.ids.size()), row.workout == coach.opened, label, coach.editing());
                card.summary.setOnClickListener(v -> {
                    if (!current()) return;
                    coach.open(row.workoutIndex);
                    render();
                    list.setSelectionFromTop(row.workoutIndex, 0);
                });
                if (coach.editing()) {
                    card.rename.setOnClickListener(v -> { if (current()) rename(row); });
                    card.delete.setOnClickListener(v -> { if (current()) askDelete(row); });
                    bindReorder(card, row, label, workout);
                }
                return list.bindRow(card, index);
            }
            WorkoutCard.Movement card = recycled == null
                    ? new WorkoutCard.Movement(CoachActivity.this, ui, illustrations) : (WorkoutCard.Movement) recycled;
            Exercise exercise = exercises.get(row.workout.ids.get(row.exerciseIndex));
            int slot = index - expanded - 1;
            card.detail.bind(exercise, slot + 1, v -> {
                if (current() && exercise != null) enlarge(exercise);
            });
            String name = exercise == null ? "unavailable exercise" : exercise.name;
            card.editing(coach.editing());
            if (coach.editing()) bindReorder(card, row, name + " in " + label, slot);
            return list.bindRow(card, index);
        }

        private void bindReorder(WorkoutCard card, SavedRows.Row row, String label, int slot) {
            list.bindGrip(card.grip, label, row.index(), slot, row.count(), row::positionAt, this::valid,
                    row::destination, to -> moveRow(row, to));
        }

        private void moveRow(SavedRows.Row row, int to) {
            if (!current()) return;
            Coach.Change result = coach.moveSaved(row, to);
            if (result == Coach.Change.APPLIED) {
                int first = list.getFirstVisiblePosition(), last = list.getLastVisiblePosition();
                int offset = list.getChildCount() == 0 ? 0 : list.getChildAt(0).getTop() - list.getPaddingTop();
                Workouts next = showWorkouts();
                int position = row.isHeader() ? next.rows.header(to) : next.rows.header(row.workoutIndex) + 1 + to;
                if (!list.restoreDropPosition()) {
                    if (position >= first && position <= last) list.setSelectionFromTop(first, offset);
                    else list.setSelection(position);
                }
            }
            String what = row.isHeader() ? row.workout.name : "Exercise";
            finishEdit(result, what + " moved to position " + (to + 1) + " of " + row.count());
        }
    }

    private void applyFeedback(Coach.SaveFeedback feedback, String move) {
        if (list.active()) return;
        Coach.Change result = coach.applyFeedback(feedback);
        if (result == Coach.Change.APPLIED) renderAtCurrentPosition();
        finishEdit(result, move);
    }

    private void finishEdit(Coach.Change result, String move) {
        if (result == Coach.Change.IGNORED) return;
        hideFeedback();
        Coach.SaveFeedback feedback = coach.feedback();
        if (feedback == null) {
            if (applied(result)) list.announceForAccessibility("Change undone.");
            return;
        }

        boolean saved = result == Coach.Change.APPLIED;
        showFeedback(feedback.message(), feedback.action(), saved ? "Undo last change" : "Retry saving changes",
                saved ? move : null, v -> applyFeedback(feedback, move), () -> coach.expireFeedback(feedback));
    }

    private void showDraftFeedback(String move) {
        hideFeedback();
        Coach.DraftUndo undo = coach.draftUndo();
        if (undo == null) return;
        showFeedback(undo.message(), "Undo", move == null ? "Undo exercise removal" : "Undo last move",
                move, v -> {
                    if (list.active() || !coach.undoDraft(undo)) return;
                    hideFeedback();
                    refreshDraft();
                    list.announceForAccessibility("Change undone.");
                }, () -> coach.expireDraftUndo(undo));
    }

    private void showFeedback(String text, String action, String description, String move,
                              OnClickListener click, Runnable expire) {
        TextView message = ui.text(text, 15, PAPER, true);
        message.setPaddingRelative(ui.dp(4), 0, ui.dp(8), 0);
        feedbackBar.addView(message, ui.share());
        // A posted click on an old button must never pick up a newer listener.
        Button button = ui.button(action, null);
        button.setMinWidth(ui.dp(64));
        ui.surface(button, INK, 12);
        button.setTextColor(0xffbcd8ff);
        button.setContentDescription(description);
        button.setOnClickListener(click);
        feedbackBar.addView(button, WRAP_CONTENT, WRAP_CONTENT);
        feedbackBar.setVisibility(VISIBLE);
        // Announce the position and action together, even if the filtered list is empty and hidden.
        feedbackBar.announceForAccessibility((move == null ? "" : move + ". ") + text + ". " + action + " available.");
        feedbackTimeout = new Runnable() {
            @Override public void run() {
                if (feedbackTimeout != this) return;
                expire.run();
                hideFeedback();
            }
        };
        feedbackBar.postDelayed(feedbackTimeout, feedbackDuration());
    }

    private int feedbackDuration() {
        int normal = 2000;
        AccessibilityManager manager = getSystemService(AccessibilityManager.class);
        if (manager == null) return normal;
        if (Build.VERSION.SDK_INT >= 29) {
            return manager.getRecommendedTimeoutMillis(normal,
                    AccessibilityManager.FLAG_CONTENT_TEXT | AccessibilityManager.FLAG_CONTENT_CONTROLS);
        }
        return manager.isTouchExplorationEnabled() ? 10000 : normal;
    }

    private void hideFeedback() {
        if (feedbackTimeout != null) feedbackBar.removeCallbacks(feedbackTimeout);
        feedbackTimeout = null;
        feedbackBar.setVisibility(GONE);
        feedbackBar.removeAllViews();
    }

    private void showCopy() {
        keepDrafts();
        render();
        notice("Editing a copy. Saving creates a new workout.");
    }

    private void askPreview(Coach.PreviewRequest request) {
        hideFeedback();
        Workout incoming = request.row.workout;
        LinearLayout options = ui.box(VERTICAL, 20, 16);
        TextView title = ui.text("Open in preview", 20, INK, true);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        options.addView(title, ui.fill());
        options.addView(ui.text("Your draft has " + exerciseCount(coach.selected.size()) + ".\n“"
                + incoming.name + "” has " + exerciseCount(incoming.ids.size())
                + ".\nSaved workouts stay unchanged.", 16, INK, false), ui.fill());

        // Keep the explanations and all three actions reachable at large font sizes.
        ScrollView scroll = new ScrollView(this);
        scroll.addView(options, MATCH_PARENT, WRAP_CONTENT);
        AlertDialog prompt = new AlertDialog.Builder(this).setView(scroll)
                .setOnDismissListener(d -> request.cancel()).create();
        boolean full = coach.aside() != null;
        Button copy = previewOption(options, "Open a copy", full
                ? "You have two drafts. To make room, save one in Preview or deselect all its exercises."
                : "Set your draft aside and edit a copy. Tap Return to draft to switch back without losing edits.",
                v -> choosePreview(prompt, request, Coach.PreviewChoice.COPY));
        copy.setEnabled(!full);
        if (full) copy.setTextColor(MUTED);
        previewOption(options, "Combine",
                "Keep your draft’s name and order. Add missing exercises at the end in saved order.",
                v -> choosePreview(prompt, request, Coach.PreviewChoice.COMBINE));
        previewOption(options, "Cancel", "Stay here without changes.", v -> prompt.cancel());
        dialog = prompt;
        prompt.show();
    }

    private Button previewOption(LinearLayout options, String label, String help, OnClickListener action) {
        TextView description = ui.text(help, 15, MUTED, false);
        description.setPadding(0, ui.dp(16), 0, ui.dp(6));
        options.addView(description, ui.fill());
        Button button = ui.button(label, null);
        button.setOnClickListener(action);
        options.addView(button, ui.fill());
        return button;
    }

    private void choosePreview(AlertDialog prompt, Coach.PreviewRequest request, Coach.PreviewChoice choice) {
        if (!prompt.isShowing()) return;
        int before = coach.selected.size();
        Coach.Change result = request.choose(choice);
        prompt.dismiss();
        if (!applied(result)) return;
        if (choice == Coach.PreviewChoice.COPY) {
            showCopy();
        } else {
            render();
            keepDrafts();
            int added = coach.selected.size() - before;
            notice(added == 0 ? "All exercises are already in your draft." : "Added " + exerciseCount(added) + ".");
        }
    }

    private void rename(SavedRows.Row row) {
        // This field is deliberately independent of the active draft name.
        EditText field = nameField(row.workout.name);
        LinearLayout fields = ui.box(VERTICAL, 20, 8);
        fields.addView(field, ui.fill());
        AlertDialog prompt = new AlertDialog.Builder(this).setTitle("Rename workout").setView(fields)
                .setNegativeButton("Cancel", null).setPositiveButton("Save", null).create();
        prompt.setOnShowListener(d -> {
            field.requestFocus();
            field.selectAll();
            prompt.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
                if (!prompt.isShowing() || isDestroyed()) return;
                Coach.Change result = coach.rename(row, field.getText().toString());
                if (result == Coach.Change.NAME_REQUIRED) {
                    field.setError("Enter a workout name");
                    return;
                }
                prompt.dismiss();
                if (result == Coach.Change.APPLIED) renderAtCurrentPosition();
                finishEdit(result, "Workout renamed");
            });
        });
        dialog = prompt;
        prompt.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        prompt.show();
    }

    private void askDelete(SavedRows.Row row) {
        if (!coach.requestDelete(row)) return;
        hideFeedback();
        dialog = new AlertDialog.Builder(this).setTitle("Delete workout?")
                .setMessage("Delete “" + row.workout.name + "” (workout " + (row.workoutIndex + 1)
                        + ") from this device? This can’t be undone.")
                .setNegativeButton("Cancel", (d, which) -> coach.cancelDelete())
                .setOnCancelListener(d -> coach.cancelDelete())
                .setPositiveButton("Delete", (d, which) -> {
                    if (!applied(coach.confirmDelete(row))) return;
                    render();
                    if (!coach.workouts.isEmpty()) list.setSelection(Math.min(row.position, list.getCount() - 1));
                }).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(RED);
    }

    private boolean applied(Coach.Change result) {
        switch (result) {
            case APPLIED:
                return true;
            case STALE:
                render();
                notice("Saved workouts changed. Review the refreshed list and try again.");
                break;
            case STORAGE_ERROR:
                if (coach.unreadable) render();
                else notice("Couldn’t save changes. Check free space and try again.");
                break;
            case UNAVAILABLE:
                notice("This workout has unavailable exercises. Your selection hasn’t changed.");
                break;
        }
        return false;
    }

    private void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private EditText nameField(String value) {
        EditText field = new EditText(this);
        field.setHint("Workout name");
        field.setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        field.setSingleLine(true);
        field.setMinHeight(ui.dp(48));
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(Workout.MAX_NAME)});
        field.setText(value);
        field.setSelection(field.length());
        return field;
    }

    private void nameWorkout() {
        if (!coach.preview || !coach.canUseSelection() || coach.naming || list.active()) return;
        coach.beginNaming();
        hideFeedback();
        LinearLayout fields = ui.box(VERTICAL, 24, 8);
        fields.addView(ui.text(exerciseCount(coach.selected.size()) + " in preview order", 15, MUTED, false));
        input = nameField(coach.name);
        input.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence t,int start,int count,int after) {}
            @Override public void onTextChanged(CharSequence t,int start,int before,int count) {}
            @Override public void afterTextChanged(android.text.Editable t) {
                if (coach.naming) keepDrafts();
            }
        });
        fields.addView(input, ui.fill());
        dialog = new AlertDialog.Builder(this).setTitle("Name your workout").setView(fields)
                .setNegativeButton("Cancel", (d, which) -> cancelNaming())
                .setOnCancelListener(d -> cancelNaming())
                .setPositiveButton("Save", null).create();
        dialog.setOnShowListener(d -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> confirmSave());
            input.requestFocus();
        });
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        dialog.show();
    }

    private void cancelNaming() {
        coach.name = input.getText().toString();
        coach.cancelNaming();
        keepDrafts();
    }

    private void confirmSave() {
        coach.name = input.getText().toString();
        switch (coach.save()) {
            case SAVED:
                keepDrafts();
                dialog.dismiss();
                render();
                break;
            case NAME_REQUIRED:
                input.setError("Enter a workout name");
                break;
            case STORAGE_ERROR:
                input.setError(coach.unreadable ? "Can’t read existing workouts. Nothing was changed."
                        : "Couldn’t save on this device. Check free space and try again.");
                break;
            case EMPTY:
                input.setError("Deselect unavailable exercises before saving a copy. Your draft is unchanged.");
        }
    }

    private void enlarge(Exercise exercise) {
        FrameLayout visual = new FrameLayout(this);
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setContentDescription(exercise.name);
        visual.addView(image, MATCH_PARENT, MATCH_PARENT);
        TextView status = ui.text("", 15, MUTED, false);
        status.setGravity(Gravity.CENTER);
        visual.addView(status, MATCH_PARENT, MATCH_PARENT);
        int width = getResources().getDisplayMetrics().widthPixels;
        int height = getResources().getDisplayMetrics().heightPixels;
        illustrations.load(image, status, exercise.image, width, height);
        ScrollView scroll = new ScrollView(this);
        LinearLayout details = ui.box(VERTICAL, 12, 12);
        details.addView(ui.text(exercise.name, 20, INK, true), ui.fill());
        details.addView(visual, MATCH_PARENT, Math.min(width, height * 2 / 3));
        details.addView(ui.text("Equipment: " + exercise.equipment, 16, INK, false), ui.fill());
        TextView muscles = ui.text("Highlighted muscles: " + exercise.muscles, 16, MUTED, false);
        muscles.setPadding(0, ui.dp(8), 0, 0);
        details.addView(muscles, ui.fill());
        scroll.addView(details, MATCH_PARENT, WRAP_CONTENT);
        dialog = new AlertDialog.Builder(this).setView(scroll).setPositiveButton("Close", null)
                .setOnDismissListener(d -> illustrations.clear(image)).show();
        dialog.getWindow().setLayout(MATCH_PARENT, WRAP_CONTENT);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        rememberPosition();
        state.putInt("position", libraryPosition);
        state.putInt("offset", libraryOffset);
        state.putString("region", coach.region.key);
        state.putBoolean("preview", coach.preview);
        if ((coach.preview || coach.tab == WORKOUTS) && list.getChildCount() > 0) {
            state.putInt("listPosition", list.getFirstVisiblePosition());
            state.putInt("listOffset", list.getChildAt(0).getTop() - list.getPaddingTop());
        }
        state.putStringArrayList("selection", new ArrayList<>(coach.selected));
        Workout aside = coach.aside();
        if (aside != null) {
            state.putStringArrayList("aside", new ArrayList<>(aside.ids));
            state.putString("asideName", aside.name);
        }
        state.putBoolean("workouts", coach.tab == WORKOUTS);
        state.putBoolean("editing", coach.editing());
        state.putInt("opened", coach.workouts.indexOf(coach.opened));
        if (coach.opened != null) {
            state.putString("openedName", coach.opened.name);
            state.putInt("openedOrder", coach.opened.ids.hashCode());
        }
        state.putBoolean("naming", coach.naming);
        state.putString("name", coach.naming ? input.getText().toString() : coach.name);
    }

    @Override public void onBackPressed() {
        if (list.active()) list.cancel();
        else if (coach.preview || coach.opened != null || coach.editing()) closeSubview();
        else super.onBackPressed();
    }

    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (!artwork.result(request, result, data)) updater.result(request, result);
    }

    private void keepDrafts() {
        if (protectDrafts) return;
        try { drafts.save(coach, coach.naming ? input.getText().toString() : coach.name); }
        catch (IOException | SecurityException failed) { notice("Draft not backed up. Check device storage."); }
    }

    @Override protected void onPause() {
        keepDrafts();
        list.cancel();
        coach.expireFeedback(coach.feedback());
        coach.expireDraftUndo(coach.draftUndo());
        hideFeedback();
        super.onPause();
    }

    @Override protected void onStart() {
        super.onStart();
        artwork.resume();
    }

    @Override protected void onStop() {
        artwork.stop();
        updater.stop();
        super.onStop();
    }

    @Override protected void onDestroy() {
        coach.cancelDelete();
        if (coach.pendingPreview() != null) coach.pendingPreview().cancel();
        if (updates != null) updates.close();
        artwork.close();
        updater.close();
        if (dialog != null) dialog.dismiss();
        illustrations.close();
        super.onDestroy();
    }
}
