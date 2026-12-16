package io.github.linhui0813byte.gymcoach;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Navigation and draft state. Only a confirmed write consumes the draft. */
final class Coach {
    enum Tab { LIBRARY_TAB, WORKOUTS }
    enum Result { EMPTY, NAME_REQUIRED, STORAGE_ERROR, SAVED }

    private final List<String> library;
    private final WorkoutStore store;
    final ArrayList<String> selected = new ArrayList<>();
    Tab tab = Tab.LIBRARY_TAB;
    List<Workout> workouts = Collections.emptyList();
    Workout opened;
    String name = "";
    boolean naming, unreadable;

    Coach(List<String> ids, WorkoutStore store) {
        library = ids;
        this.store = store;
        reload();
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
    }

    void open(int index) {
        if (tab == Tab.WORKOUTS && !unreadable) opened = workouts.get(index);
    }

    List<String> rows() {
        if (opened != null) return opened.ids;
        return tab == Tab.LIBRARY_TAB ? library : Collections.emptyList();
    }

    void toggle(String id) {
        if (tab == Tab.LIBRARY_TAB && library.contains(id) && !selected.remove(id)) selected.add(id);
    }

    void beginNaming() { naming = !selected.isEmpty(); }
    void cancelNaming() { naming = false; }

    Result save() {
        if (selected.isEmpty() || !library.containsAll(selected)) return Result.EMPTY;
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
        selected.clear();
        name = "";
        naming = false;
        show(Tab.WORKOUTS);
        return Result.SAVED;
    }
}
