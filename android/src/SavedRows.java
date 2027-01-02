package io.github.linhui0813byte.gymcoach;

import java.util.List;

import static io.github.linhui0813byte.gymcoach.Coach.Tab.WORKOUTS;

/** One ListView snapshot. Only the expanded header contributes extra rows. */
final class SavedRows {
    private final List<Workout> workouts;
    private final Workout opened;
    private final long view;
    private final boolean editing;
    final int expanded;
    private final int children;

    SavedRows(Coach coach) {
        view = coach.savedView();
        editing = coach.editing();
        workouts = coach.workouts;
        opened = coach.opened;
        expanded = workouts.indexOf(opened);
        children = opened == null ? 0 : opened.ids.size();
    }

    boolean current(Coach coach) {
        return coach.tab == WORKOUTS && !coach.unreadable && coach.savedView() == view
                && coach.workouts == workouts && coach.opened == opened;
    }

    Row pinned() {
        return editing || expanded < 0 ? null : at(expanded);
    }

    int size() { return workouts.size() + children; }

    int header(int workoutIndex) {
        return workoutIndex > expanded ? workoutIndex + children : workoutIndex;
    }

    int workoutAt(int position, int openedAt) {
        if (position <= openedAt) return position;
        return position <= openedAt + children ? openedAt : position - children;
    }

    Row at(int position) {
        if (position < 0 || position >= size()) throw new IndexOutOfBoundsException();
        int child = position > expanded && position <= expanded + children ? position - expanded - 1 : -1;
        return new Row(position, workoutAt(position, expanded), child);
    }

    final class Row {
        final int position, workoutIndex, exerciseIndex;
        final Workout workout;

        private Row(int position, int workoutIndex, int exerciseIndex) {
            this.position = position;
            this.workoutIndex = workoutIndex;
            this.exerciseIndex = exerciseIndex;
            workout = workouts.get(workoutIndex);
        }

        boolean current(Coach coach) { return SavedRows.this.current(coach); }
        boolean isHeader() { return exerciseIndex < 0; }
        int index() { return isHeader() ? workoutIndex : exerciseIndex; }
        int count() { return isHeader() ? workouts.size() : children; }

        // The end boundary (index == count) also describes the last group's span.
        int positionAt(int index) { return isHeader() ? header(index) : expanded + 1 + index; }

        // A drop must hit a peer. Never interpret a child as its parent or vice versa.
        int destination(int hit) {
            if (hit < 0 || hit >= size() || hit == position) return -1;
            Row target = at(hit);
            if (isHeader() != target.isHeader() || (!isHeader() && workout != target.workout)) return -1;
            return target.index();
        }
    }
}
