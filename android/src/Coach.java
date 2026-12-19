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
    enum Change { APPLIED, NEEDS_CHOICE, IGNORED, STALE, UNAVAILABLE, STORAGE_ERROR }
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
        ALL("All equipment"), AB_WHEEL("Ab wheel"), BARBELL("Barbell"), BENCH("Bench"), BODYWEIGHT("Bodyweight"),
        CABLE("Cable"), DUMBBELL("Dumbbell"), EZ_BAR("EZ-bar"), MACHINE("Machine"),
        MAT("Mat"), PULL_UP("Pull-up bar"), SMITH("Smith"), WEIGHT_PLATE("Weight plate"), OTHER("Other");

        final String label;
        Equipment(String label) { this.label = label; }

        // A bench combination belongs under both the bench and the weight or machine.
        static EnumSet<Equipment> categories(String description) {
            EnumSet<Equipment> matches = EnumSet.noneOf(Equipment.class);
            String text = description.toLowerCase(Locale.ROOT);
            for (Equipment option : values()) {
                if (option != ALL && option != OTHER && text.contains(option.label.toLowerCase(Locale.ROOT))) {
                    matches.add(option);
                }
            }
            if (matches.isEmpty()) matches.add(OTHER);
            return matches;
        }

        static String summary(String description) {
            if (description.length() <= 24) return description;
            EnumSet<Equipment> matches = categories(description);
            if (matches.contains(OTHER)) return description;
            if (matches.contains(CABLE) || matches.contains(SMITH)) matches.remove(MACHINE);
            List<String> labels = new ArrayList<>();
            for (Equipment option : matches) labels.add(option.label);
            return String.join(" · ", labels);
        }
    }

    private final EnumMap<Equipment, Set<String>> byEquipment = new EnumMap<>(Equipment.class);
    private final EnumMap<Region, List<String>> library = new EnumMap<>(Region.class);
    private final WorkoutStore store;
    private final List<String> draft = new ArrayList<>();
    final List<String> selected = Collections.unmodifiableList(draft);
    Tab tab = Tab.LIBRARY_TAB;
    Region region = Region.ALL;
    Equipment equipment = Equipment.ALL;
    List<Workout> workouts = Collections.emptyList();
    Workout opened;
    private SavedRows.Row pendingDelete;
    private PreviewRequest pendingPreview;
    private Workout aside;
    String name = "";
    boolean preview, naming, unreadable;

    Coach(Collection<String> ids, Function<String, String> group, WorkoutStore store) {
        this(ids, group, id -> "", store);
    }

    Coach(Collection<String> ids, Function<String, String> group, Function<String, String> description,
            WorkoutStore store) {
        byEquipment.put(Equipment.ALL, Collections.emptySet());
        // The bundled order is already the web library's A–Z order.
        for (Region r : Region.values()) library.put(r, new ArrayList<>());
        for (String id : ids) {
            library.get(Region.ALL).add(id);
            Region primary = Region.fromKey(group.apply(id));
            if (primary != Region.ALL) library.get(primary).add(id);
            for (Equipment option : Equipment.categories(description.apply(id))) {
                byEquipment.computeIfAbsent(option, key -> new HashSet<>()).add(id);
            }
        }
        this.store = store;
        reload();
    }

    boolean available() { return count(Region.ALL) > 0; }
    int count(Region r) { return library.get(r).size(); }
    String chip(Region r) {
        return Character.toUpperCase(r.key.charAt(0)) + r.key.substring(1) + " (" + count(r) + ")";
    }

    void filter(Region r) {
        if (browsing() && !naming) region = r;
    }

    Set<Equipment> equipmentOptions() { return Collections.unmodifiableSet(byEquipment.keySet()); }

    void filter(Equipment option) {
        if (browsing() && !naming && byEquipment.containsKey(option)) equipment = option;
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
        tab = destination;
        opened = null;
        preview = false;
        if (tab == Tab.WORKOUTS) reload();
    }

    boolean browsing() { return tab == Tab.LIBRARY_TAB && !preview; }
    boolean canUseSelection() { return tab == Tab.LIBRARY_TAB && !selected.isEmpty(); }

    void restoreDraft(String key, List<String> ids, String name, boolean preview) {
        restoreDraft(key, null, ids, name, preview);
    }

    void restoreDraft(String key, String equipmentKey, List<String> ids, String name, boolean preview) {
        pendingPreview = null;
        region = Region.fromKey(key);
        equipment = Equipment.ALL;
        for (Equipment option : equipmentOptions()) {
            if (option.name().equals(equipmentKey)) equipment = option;
        }
        List<String> restored = restoredIds(ids);
        draft.clear();
        draft.addAll(restored);
        this.name = name;
        this.preview = preview && canUseSelection();
    }

    private List<String> restoredIds(List<String> ids) {
        List<String> restored = new ArrayList<>();
        if (ids != null) {
            for (String id : ids) {
                if (library.get(Region.ALL).contains(id) && !restored.contains(id)) restored.add(id);
            }
        }
        return restored;
    }

    Workout aside() { return aside; }

    void restoreAside(List<String> ids, String name) {
        pendingPreview = null;
        List<String> restored = restoredIds(ids);
        aside = restored.isEmpty() ? null : new Workout(name, restored);
    }

    void openPreview() {
        if (!naming && canUseSelection()) preview = true;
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
        if (!preview && opened == null) return false;
        preview = false;
        opened = null;
        return true;
    }

    private boolean deciding() { return pendingDelete != null || pendingPreview != null; }

    void open(int index) {
        if (tab != Tab.WORKOUTS || unreadable || deciding() || index < 0 || index >= workouts.size()) return;
        Workout target = workouts.get(index);
        opened = opened == target ? null : target;
    }

    Change moveSaved(SavedRows.Row row, int to) {
        if (!row.current(this) || deciding() || to < 0 || to >= row.count() || to == row.index()) {
            return Change.IGNORED;
        }
        List<Workout> next = new ArrayList<>(workouts);
        Workout expanded = opened;
        if (row.isHeader()) {
            next.add(to, next.remove(row.workoutIndex));
        } else {
            List<String> ids = new ArrayList<>(row.workout.ids);
            ids.add(to, ids.remove(row.exerciseIndex));
            expanded = new Workout(row.workout.name, ids);
            next.set(row.workoutIndex, expanded);
        }
        return commit(next, expanded);
    }

    boolean requestDelete(SavedRows.Row row) {
        if (!row.current(this) || !row.isHeader() || deciding()) return false;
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
        if (!row.current(this) || !row.isHeader() || deciding() || naming) return Change.IGNORED;
        Change check = checkSnapshot();
        if (check != Change.APPLIED) return check;
        return library.get(Region.ALL).containsAll(row.workout.ids) ? Change.APPLIED : Change.UNAVAILABLE;
    }

    Change copyToPreview(SavedRows.Row row) {
        Change check = checkPreview(row);
        if (check != Change.APPLIED) return check;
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
            return store.matches(workouts) ? Change.APPLIED : Change.STALE;
        } catch (IOException | SecurityException error) {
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
        return Change.APPLIED;
    }

    List<String> rows() {
        if (opened != null) return opened.ids;
        if (preview) return selected;
        if (!browsing()) return Collections.emptyList();
        if (equipment == Equipment.ALL) return library.get(region);
        List<String> filtered = new ArrayList<>(library.get(region));
        filtered.retainAll(byEquipment.get(equipment));
        return filtered;
    }

    void toggle(String id) {
        if (browsing() && !naming && rows().contains(id) && !draft.remove(id)) draft.add(id);
    }

    void deselect(String id) {
        if (preview && !naming && draft.remove(id) && draft.isEmpty()) back();
    }

    boolean move(String id, int destination) {
        if (!preview || naming || destination < 0 || destination >= draft.size()) return false;
        int from = draft.indexOf(id);
        if (from < 0 || from == destination) return false;
        draft.remove(from);
        draft.add(destination, id);
        return true;
    }

    void beginNaming() { naming = preview && canUseSelection(); }
    void cancelNaming() { naming = false; }

    Result save() {
        if (!preview || !canUseSelection() || !library.get(Region.ALL).containsAll(selected)) return Result.EMPTY;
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
