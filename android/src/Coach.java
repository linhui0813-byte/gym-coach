package io.github.linhui0813byte.gymcoach;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Function;

/** Navigation, saved snapshot and session drafts. */
final class Coach {
    enum Tab { LIBRARY_TAB, WORKOUTS }
    enum Result { EMPTY, NAME_REQUIRED, STORAGE_ERROR, SAVED }
    enum Change { APPLIED, NAME_REQUIRED, NEEDS_CHOICE, IGNORED, STALE, UNAVAILABLE, STORAGE_ERROR }
    enum PreviewChoice { COPY, COMBINE }
    enum Region {
        ALL, BACK, CHEST, SHOULDERS, ARMS, LEGS, CORE, GLUTES;
        final String key = name().toLowerCase(Locale.ROOT);

        static Region fromKey(String key) {
            for (Region region : values()) if (region.key.equals(key)) return region;
            return ALL;
        }
    }

    enum Equipment {
        AB_WHEEL("Ab wheel"), BARBELL("Barbell"), BENCH("Bench"), BODYWEIGHT("Bodyweight"),
        CABLE("Cable"), DUMBBELL("Dumbbell"), EZ_BAR("EZ-bar"), MACHINE("Machine"),
        MAT("Mat"), PULL_UP("Pull-up bar"), SMITH("Smith"), WEIGHT_PLATE("Weight plate");

        private final String label;
        Equipment(String label) { this.label = label; }

        static String summary(String description) {
            if (description.length() <= 24) return description;
            EnumSet<Equipment> matches = EnumSet.noneOf(Equipment.class);
            String text = description.toLowerCase(Locale.ROOT);
            for (Equipment option : values()) {
                if (text.contains(option.label.toLowerCase(Locale.ROOT))) matches.add(option);
            }
            if (matches.isEmpty()) return description;
            if (matches.contains(CABLE) || matches.contains(SMITH)) matches.remove(MACHINE);
            List<String> labels = new ArrayList<>();
            for (Equipment option : matches) labels.add(option.label);
            return String.join(" · ", labels);
        }
    }

    private final EnumMap<Region, List<String>> library = new EnumMap<>(Region.class);
    private final WorkoutStore store;
    private final List<String> draft = new ArrayList<>();
    final List<String> selected = Collections.unmodifiableList(draft);
    Tab tab = Tab.LIBRARY_TAB;
    Region region = Region.ALL;
    List<Workout> workouts = Collections.emptyList();
    Workout opened;
    private boolean editing;
    private long savedView;
    private SavedRows.Row pendingDelete;
    private PreviewRequest pendingPreview;
    private SaveFeedback feedback;
    private DraftUndo draftUndo;
    private Workout aside;
    String name = "";
    boolean preview, naming, unreadable;

    Coach(Collection<String> ids, Function<String, String> group, WorkoutStore store) {
        this.store = store;
        replaceLibrary(ids,group);
        reload();
    }

    // Replace only the browsing index, never session selections or private records.
    void replaceLibrary(Collection<String> ids, Function<String,String> group) {
        for (Region r : Region.values()) library.put(r, new ArrayList<>());
        for (String id : ids) {
            library.get(Region.ALL).add(id);
            Region primary = Region.fromKey(group.apply(id));
            if (primary != Region.ALL) library.get(primary).add(id);
        }
    }

    boolean available() { return count(Region.ALL) > 0; }
    int count(Region r) { return library.get(r).size(); }
    String chip(Region r) {
        return Character.toUpperCase(r.key.charAt(0)) + r.key.substring(1) + " (" + count(r) + ")";
    }

    void filter(Region r) {
        if (browsing() && !naming && region != r) {
            draftUndo = null;
            region = r;
        }
    }

    private boolean reload() {
        try {
            workouts = Collections.unmodifiableList(store.read());
            unreadable = false;
            return true;
        } catch (IOException | SecurityException e) {
            unreadable = true;
            return false;
        }
    }

    void show(Tab destination) {
        cancelDelete();
        pendingPreview = null;
        feedback = null;
        draftUndo = null;
        editing = false;
        savedView++;
        tab = destination;
        opened = null;
        preview = false;
        if (tab == Tab.WORKOUTS) reload();
    }

    boolean browsing() { return tab == Tab.LIBRARY_TAB && !preview; }
    boolean canUseSelection() { return tab == Tab.LIBRARY_TAB && !selected.isEmpty(); }

    void restoreDraft(String key, List<String> ids, String name, boolean preview) {
        pendingPreview = null;
        draftUndo = null;
        region = Region.fromKey(key);
        List<String> restored = restoredIds(ids);
        draft.clear();
        draft.addAll(restored);
        this.name = name;
        this.preview = preview && available() && canUseSelection();
    }

    private List<String> restoredIds(List<String> ids) {
        List<String> restored = new ArrayList<>();
        if (ids != null) {
            for (String id : ids) {
                // A valid retired ID is still part of the draft. Reject malformed/duplicate state.
                if (id != null && (library.get(Region.ALL).contains(id)
                        || id.matches("[a-z0-9-]+:[1-9][0-9]*:[1-9][0-9]*")
                        || id.matches("spike-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}"))
                        && !restored.contains(id)) restored.add(id);
            }
        }
        return restored;
    }

    Workout aside() { return aside; }

    void restoreAside(List<String> ids, String name) {
        pendingPreview = null;
        draftUndo = null;
        List<String> restored = restoredIds(ids);
        aside = restored.isEmpty() ? null : new Workout(name, restored);
    }

    void openPreview() {
        if (!preview && !naming && canUseSelection()) {
            draftUndo = null;
            preview = true;
        }
    }

    boolean back() {
        if (pendingPreview != null) {
            pendingPreview.cancel();
            return true;
        }
        if (pendingDelete != null) {
            cancelDelete();
            return true;
        }
        if (editing) return toggleEdit();
        if (!preview && opened == null) return false;
        savedView++;
        draftUndo = null;
        preview = false;
        opened = null;
        return true;
    }

    private boolean deciding() { return pendingDelete != null || pendingPreview != null; }

    void open(int index) {
        if (tab != Tab.WORKOUTS || unreadable || deciding() || index < 0 || index >= workouts.size()) return;
        Workout target = workouts.get(index);
        opened = opened == target ? null : target;
        savedView++;
    }

    long savedView() { return savedView; }
    boolean editing() { return editing; }

    boolean toggleEdit() {
        if (tab != Tab.WORKOUTS || unreadable || deciding() || workouts.isEmpty()) return false;
        editing = !editing;
        savedView++;
        return true;
    }

    Change rename(SavedRows.Row row, String value) {
        if (!editing || !row.current(this) || !row.isHeader() || deciding() || naming) return Change.IGNORED;
        String title = value == null ? "" : Workout.cleanName(value);
        if (title.isEmpty() || title.length() > Workout.MAX_NAME) return Change.NAME_REQUIRED;
        if (title.equals(row.workout.name)) return Change.IGNORED;
        List<Workout> next = new ArrayList<>(workouts);
        next.set(row.workoutIndex, new Workout(title, row.workout.ids));
        return saveEdit(next, false);
    }

    Change moveSaved(SavedRows.Row row, int to) {
        if (!row.current(this) || deciding() || naming || to < 0 || to >= row.count() || to == row.index()) {
            return Change.IGNORED;
        }
        List<Workout> next = new ArrayList<>(workouts);
        if (row.isHeader()) {
            next.add(to, next.remove(row.workoutIndex));
            if (WorkoutStore.sameContents(next, workouts)) return Change.IGNORED;
        } else {
            List<String> ids = new ArrayList<>(row.workout.ids);
            ids.add(to, ids.remove(row.exerciseIndex));
            next.set(row.workoutIndex, new Workout(row.workout.name, ids));
        }
        return saveEdit(next, false);
    }

    // Each attempt owns a distinct action, even when the same order occurs again.
    static final class SaveFeedback {
        private enum Kind { UNDO, RETRY_EDIT, RETRY_UNDO }
        private final Kind kind;
        private final List<Workout> expected, target;

        private SaveFeedback(Kind kind, List<Workout> expected, List<Workout> target) {
            this.kind = kind;
            this.expected = expected;
            this.target = target;
        }

        String message() { return kind == Kind.UNDO ? "✓ Changes saved" : "Couldn't save changes"; }
        String action() { return kind == Kind.UNDO ? "Undo" : "Retry"; }
    }

    SaveFeedback feedback() { return feedback; }

    void expireFeedback(SaveFeedback action) {
        if (feedback == action) feedback = null;
    }

    Change applyFeedback(SaveFeedback action) {
        if (action == null || action != feedback || action.expected != workouts || tab != Tab.WORKOUTS
                || unreadable || deciding() || naming || preview) return Change.IGNORED;
        // Publish a fresh list so Undo cannot make a previously bound row current again.
        return saveEdit(new ArrayList<>(action.target), action.kind != SaveFeedback.Kind.RETRY_EDIT);
    }

    private Change saveEdit(List<Workout> next, boolean undo) {
        feedback = null;
        List<Workout> before = workouts;
        // Header moves retain every object. Rename and movement edits replace just one workout in place.
        Workout expanded = opened;
        if (opened != null && !next.contains(opened)) expanded = next.get(before.indexOf(opened));
        Change result = commit(next, expanded);
        if (result == Change.APPLIED && !undo) {
            feedback = new SaveFeedback(SaveFeedback.Kind.UNDO, workouts, before);
        } else if (result == Change.STORAGE_ERROR && !unreadable) {
            feedback = new SaveFeedback(undo ? SaveFeedback.Kind.RETRY_UNDO : SaveFeedback.Kind.RETRY_EDIT,
                    before, Collections.unmodifiableList(next));
        }
        return result;
    }

    boolean requestDelete(SavedRows.Row row) {
        if (!row.current(this) || !row.isHeader() || deciding()) return false;
        feedback = null;
        pendingDelete = row;
        return true;
    }

    void cancelDelete() { pendingDelete = null; }

    Change confirmDelete(SavedRows.Row row) {
        if (pendingDelete != row || !row.current(this)) return Change.IGNORED;
        cancelDelete();
        List<Workout> next = new ArrayList<>(workouts);
        next.remove(row.workoutIndex);
        return commit(next, opened == row.workout ? null : opened);
    }

    private Change checkPreview(SavedRows.Row row) {
        if (editing || !row.current(this) || !row.isHeader() || deciding() || naming) return Change.IGNORED;
        Change check = checkSnapshot();
        if (check != Change.APPLIED) return check;
        return library.get(Region.ALL).containsAll(row.workout.ids) ? Change.APPLIED : Change.UNAVAILABLE;
    }

    Change copyToPreview(SavedRows.Row row) {
        Change check = checkPreview(row);
        if (check != Change.APPLIED) return check;
        feedback = null;
        if (!draft.isEmpty()) {
            pendingPreview = new PreviewRequest(row);
            return Change.NEEDS_CHOICE;
        }
        edit(row.workout);
        return Change.APPLIED;
    }

    PreviewRequest pendingPreview() { return pendingPreview; }

    // Each dialog owns a distinct decision, even when reopened on the same bound row.
    final class PreviewRequest {
        final SavedRows.Row row;

        private PreviewRequest(SavedRows.Row row) { this.row = row; }

        void cancel() {
            if (pendingPreview == this) pendingPreview = null;
        }

        Change choose(PreviewChoice choice) {
            if (pendingPreview != this || choice == null) return Change.IGNORED;
            if (choice == PreviewChoice.COPY && aside != null) return Change.IGNORED;
            cancel();
            Change check = checkPreview(row);
            if (check != Change.APPLIED) return check;
            if (choice == PreviewChoice.COPY) {
                aside = new Workout(name, draft);
                edit(row.workout);
            } else {
                Set<String> seen = new HashSet<>(draft);
                for (String id : row.workout.ids) if (seen.add(id)) draft.add(id);
                show(Tab.LIBRARY_TAB);
                openPreview();
            }
            return Change.APPLIED;
        }
    }

    boolean returnToDraft() {
        if (aside == null || naming || deciding()) return false;
        Workout previous = aside;
        aside = draft.isEmpty() ? null : new Workout(name, draft);
        edit(previous);
        return true;
    }

    private void edit(Workout source) {
        draft.clear();
        draft.addAll(source.ids);
        name = source.name;
        show(Tab.LIBRARY_TAB);
        openPreview();
    }

    private Change checkSnapshot() {
        try {
            List<Workout> stored = store.read();
            if (WorkoutStore.sameContents(stored, workouts)) return Change.APPLIED;
            feedback = null;
            workouts = Collections.unmodifiableList(stored);
            editing = false;
            opened = null;
            return Change.STALE;
        } catch (IOException | SecurityException error) {
            feedback = null;
            opened = null;
            editing = false;
            unreadable = true;
            return Change.STORAGE_ERROR;
        }
    }

    private Change commit(List<Workout> next, Workout expanded) {
        Change check = checkSnapshot();
        if (check != Change.APPLIED) return check;
        try {
            store.write(next);
        } catch (IOException | SecurityException error) {
            return Change.STORAGE_ERROR;
        }
        workouts = Collections.unmodifiableList(next);
        opened = expanded;
        if (next.isEmpty()) editing = false;
        return Change.APPLIED;
    }

    List<String> rows() {
        if (opened != null) return opened.ids;
        if (preview) return selected;
        return browsing() ? library.get(region) : Collections.emptyList();
    }

    // Identity binds a tap or timeout to one edit, even if the same order recurs.
    final class DraftUndo {
        private final List<String> before = new ArrayList<>(draft);
        private final boolean fromPreview = preview;
        private final String message;

        private DraftUndo(String message) { this.message = message; }
        String message() { return message; }
    }

    DraftUndo draftUndo() { return draftUndo; }

    void expireDraftUndo(DraftUndo action) {
        if (draftUndo == action) draftUndo = null;
    }

    boolean undoDraft(DraftUndo action) {
        if (action == null || action != draftUndo || tab != Tab.LIBRARY_TAB || naming || deciding()) return false;
        draftUndo = null;
        draft.clear();
        draft.addAll(action.before);
        preview = action.fromPreview;
        return true;
    }

    void inspect(String id, java.util.function.Consumer<String> showDetails) {
        if (browsing() && !naming && rows().contains(id)) showDetails.accept(id);
    }

    boolean toggle(String id) {
        if (!browsing() || naming || !rows().contains(id)) return false;
        int index = draft.indexOf(id);
        if (index >= 0) removeDraftExercise(index);
        else {
            draftUndo = null;
            draft.add(id);
        }
        return true;
    }

    boolean deselect(String id) {
        if (!preview || naming) return false;
        int index = draft.indexOf(id);
        if (index < 0) return false;
        removeDraftExercise(index);
        return true;
    }

    private void removeDraftExercise(int index) {
        draftUndo = new DraftUndo("Exercise removed");
        draft.remove(index);
        // Returning to the Library is part of the edit. Back would discard its Undo.
        if (draft.isEmpty()) preview = false;
    }

    boolean move(String id, int destination) {
        if (!preview || naming || destination < 0 || destination >= draft.size()) return false;
        int from = draft.indexOf(id);
        if (from < 0 || from == destination) return false;
        draftUndo = new DraftUndo("Order changed");
        draft.remove(from);
        draft.add(destination, id);
        return true;
    }

    void beginNaming() {
        naming = preview && canUseSelection();
        if (naming) draftUndo = null;
    }
    void cancelNaming() { naming = false; }

    Result save() {
        if (!preview || !canUseSelection()) return Result.EMPTY;
        draftUndo = null;
        if (!library.get(Region.ALL).containsAll(selected)) return Result.EMPTY;
        String title = Workout.cleanName(name);
        if (title.isEmpty() || title.length() > Workout.MAX_NAME) return Result.NAME_REQUIRED;
        // Re-read just before saving. Never replace unreadable data with a stale in-memory copy.
        if (!reload()) return Result.STORAGE_ERROR;
        List<Workout> next = new ArrayList<>(workouts);
        next.add(0, new Workout(title, selected));
        try {
            store.write(next);
        } catch (IOException | SecurityException e) {
            return Result.STORAGE_ERROR;
        }
        workouts = Collections.unmodifiableList(next);
        draft.clear();
        name = "";
        naming = false;
        tab = Tab.WORKOUTS;
        preview = false;
        return Result.SAVED;
    }
}
