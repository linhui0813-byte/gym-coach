package io.github.linhui0813byte.gymcoach;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;

/** Navigation and draft state. Only a confirmed write consumes the draft. */
final class Coach {
    enum Tab { LIBRARY_TAB, WORKOUTS }
    enum Result { EMPTY, NAME_REQUIRED, STORAGE_ERROR, SAVED }
    enum Region {
        ALL, BACK, CHEST, SHOULDERS, ARMS, LEGS, CORE, GLUTES;
        final String key = name().toLowerCase(Locale.ROOT);

        static Region fromKey(String key) {
            for (Region region : values()) if (region.key.equals(key)) return region;
            return ALL;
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
    String name = "";
    boolean preview, naming, unreadable;

    Coach(Collection<String> ids, Function<String, String> group, WorkoutStore store) {
        // The bundled order is already the web library's A–Z order.
        for (Region r : Region.values()) library.put(r, new ArrayList<>());
        for (String id : ids) {
            library.get(Region.ALL).add(id);
            Region primary = Region.fromKey(group.apply(id));
            if (primary != Region.ALL) library.get(primary).add(id);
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

    private boolean reload() {
        try {
            workouts = store.read();
            unreadable = false;
            return true;
        } catch (IOException | SecurityException e) {
            unreadable = true;
            return false;
        }
    }

    void show(Tab destination) {
        tab = destination;
        opened = null;
        preview = false;
    }

    boolean browsing() { return tab == Tab.LIBRARY_TAB && !preview; }
    boolean canUseSelection() { return tab == Tab.LIBRARY_TAB && !selected.isEmpty(); }

    void restoreDraft(String key, List<String> ids, String name, boolean preview) {
        region = Region.fromKey(key);
        draft.clear();
        if (ids != null) {
            for (String id : ids) {
                if (library.get(Region.ALL).contains(id) && !draft.contains(id)) draft.add(id);
            }
        }
        this.name = name;
        this.preview = preview && canUseSelection();
    }

    void openPreview() {
        if (!naming && canUseSelection()) preview = true;
    }

    boolean back() {
        if (!preview && opened == null) return false;
        show(tab);
        return true;
    }

    void open(int index) {
        if (tab == Tab.WORKOUTS && !unreadable) opened = workouts.get(index);
    }

    List<String> rows() {
        if (opened != null) return opened.ids;
        if (preview) return selected;
        return tab == Tab.LIBRARY_TAB ? library.get(region) : Collections.emptyList();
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

    void beginNaming() { naming = canUseSelection(); }
    void cancelNaming() { naming = false; }

    Result save() {
        if (!canUseSelection() || !library.get(Region.ALL).containsAll(selected)) return Result.EMPTY;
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
        workouts = next;
        draft.clear();
        name = "";
        naming = false;
        show(Tab.WORKOUTS);
        return Result.SAVED;
    }
}
