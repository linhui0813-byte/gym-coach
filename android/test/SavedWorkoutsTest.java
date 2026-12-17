package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static io.github.linhui0813byte.gymcoach.Coach.Change.*;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;

public final class SavedWorkoutsTest {
    private static final Workout FIRST = workout("Legs", "a", "b", "c");
    private static final Workout SECOND = workout("Legs", "b", "c", "a");
    private static final Workout THIRD = workout("Other", "c");

    private static Workout workout(String name, String... ids) {
        return new Workout(name, Arrays.asList(ids));
    }

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static Coach start(Path file, Workout... workouts) throws Exception {
        new WorkoutStore(file).write(Arrays.asList(workouts));
        Coach c = new Coach(FIRST.ids, id -> "back", new WorkoutStore(file));
        c.toggle("c");
        c.filter(Coach.Region.ARMS);
        c.name = "Unfinished";
        c.show(WORKOUTS);
        return c;
    }

    private static void saved(Path file, Workout... expected) throws Exception {
        List<Workout> stored = new WorkoutStore(file).read();
        check(stored.size() == expected.length, "saved count");
        for (int i = 0; i < expected.length; i++) {
            check(stored.get(i).name.equals(expected[i].name) && stored.get(i).ids.equals(expected[i].ids),
                    "saved name and exact exercise order at " + i);
        }
    }

    private static void orders(Path file) throws Exception {
        for (int expanded = 0; expanded < 3; expanded++) {
            for (int from = 0; from < 3; from++) for (int to = -1; to <= 3; to++) {
                Coach c = start(file, FIRST, SECOND, THIRD);
                c.open(expanded);
                Workout open = c.opened;
                List<Workout> before = c.workouts;
                SavedRows rows = new SavedRows(c);
                SavedRows.Row source = rows.at(rows.header(from));
                boolean valid = to >= 0 && to < 3 && from != to;
                check(c.moveSaved(source, to) == (valid ? APPLIED : IGNORED), "workout move bounds");
                check(c.opened == open && c.workouts.get(valid ? to : from) == before.get(from), "follow workout");
                List<Workout> others = new ArrayList<>(c.workouts);
                others.remove(before.get(from));
                check(others.size() == 2 && before.indexOf(others.get(0)) < before.indexOf(others.get(1)),
                        "preserve every other workout in order");
                saved(file, c.workouts.toArray(new Workout[0]));
                if (valid) {
                    check(c.moveSaved(source, from) == IGNORED, "discard old binding after commit");
                    check(c.moveSaved(source, to) == IGNORED, "do not apply the same move to its replacement");
                    rows = new SavedRows(c);
                    check(c.moveSaved(rows.at(rows.header(to)), from) == APPLIED, "inverse workout move");
                    saved(file, FIRST, SECOND, THIRD);
                }
            }
        }
        for (int from = 0; from < 3; from++) for (int to = -1; to <= 3; to++) {
            Coach c = start(file, FIRST, SECOND, THIRD);
            c.open(1);
            SavedRows.Row row = new SavedRows(c).at(2 + from);
            boolean valid = to >= 0 && to < 3 && from != to;
            check(c.moveSaved(row, to) == (valid ? APPLIED : IGNORED), "exercise move bounds");
            List<String> rest = new ArrayList<>(SECOND.ids);
            String moved = rest.remove(from);
            List<String> result = new ArrayList<>(c.rows());
            check(c.opened == c.workouts.get(1) && result.remove(valid ? to : from).equals(moved)
                    && result.equals(rest), "one exercise moves, siblings stay in order");
            saved(file, FIRST, new Workout("Legs", c.rows()), THIRD);
            check(c.name.equals("Unfinished") && c.selected.equals(THIRD.ids), "hidden draft intact");
        }
    }

    private static RowDrag drag(Coach c, SavedRows.Row row) {
        return new RowDrag(row.position, row::destination,
                to -> check(c.moveSaved(row, to) == APPLIED, "drop commits once"));
    }

    private static void longList(Path file) throws Exception {
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < 1000; i++) ids.add("movement-" + i);
        Workout longWorkout = new Workout("Long", ids);
        Coach c = start(file, FIRST, longWorkout, THIRD);
        c.open(1);
        SavedRows rows = new SavedRows(c);
        check(rows.size() == 1003 && rows.header(2) == 1002, "header after 1000 movements");
        for (int i = 0; i < ids.size(); i++) {
            SavedRows.Row row = rows.at(i + 2);
            check(row.workout == c.opened && row.exerciseIndex == i && row.index() == i
                    && row.count() == 1000, "number and parent for every movement");
        }
        byte[] before = Files.readAllBytes(file);
        for (int invalid : new int[]{-1, 0, 1, 2, 1002, 1003}) {
            drag(c, rows.at(2)).drop(invalid);
        }
        for (int invalid : new int[]{-1, 0, 2, 1001, 1003}) drag(c, rows.at(0)).drop(invalid);
        RowDrag cancelled = drag(c, rows.at(0));
        cancelled.cancel();
        cancelled.drop(1002);
        cancelled = drag(c, rows.at(1001));
        cancelled.cancel();
        cancelled.drop(2);
        check(Arrays.equals(before, Files.readAllBytes(file)), "cancelled and mixed-level drops are inert");

        RowDrag header = drag(c, rows.at(0));
        check(header.hit(1000, 3, 160, i -> i * 90 - 30, i -> i * 90 + 50) == 1002
                && header.hit(1000, 3, 149, i -> i * 90 - 30, i -> i * 90 + 50) == -1,
                "scrolled header is a valid target, gap above it is not");
        header.cancel();
        check(header.hit(1002, 1, 45, i -> 0, i -> 80) == -1, "cancel clears marker");
        RowDrag move = drag(c, rows.at(2));
        int hit = move.hit(999, 3, 166, i -> new int[]{-50, 30, 155}[i], i -> new int[]{18, 143, 370}[i]);
        check(hit == 1001 && move.hit(1001, 2, 10, i -> i == 0 ? -72 : 130, i -> i == 0 ? 118 : 300) == hit,
                "recycled and clipped viewports hit the same last exercise");
        check(move.hit(1001, 2, 145, i -> i * 130, i -> i * 130 + 118) == -1, "no marker over next header");
        check(move.hit(1001, 2, 121, i -> i * 130, i -> i * 130 + 118) == -1, "divider isn't a target");
        move.drop(hit);
        move.drop(3);
        Collections.rotate(ids, -1);
        saved(file, FIRST, new Workout("Long", ids), THIRD);
        drag(c, new SavedRows(c).at(1001)).drop(2);
        saved(file, FIRST, longWorkout, THIRD);
        drag(c, new SavedRows(c).at(0)).drop(1002);
        saved(file, longWorkout, THIRD, FIRST);
        check(c.opened == c.workouts.get(0), "expanded sibling follows reorder");
        drag(c, new SavedRows(c).at(0)).drop(1002);
        saved(file, THIRD, FIRST, longWorkout);
        check(c.opened == c.workouts.get(2), "moving expanded workout keeps all its children");
        Coach restored = new Coach(FIRST.ids, id -> "back", new WorkoutStore(file));
        restored.show(WORKOUTS);
        restored.open(2);
        check(restored.rows().equals(longWorkout.ids), "reload the expanded workout in its final position");
        drag(restored, new SavedRows(restored).at(2)).drop(0);
        saved(file, longWorkout, THIRD, FIRST);
    }

    private static void copy(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND);
        c.open(1);
        drag(c, new SavedRows(c).at(4)).drop(3);
        Workout reordered = workout("Legs", "b", "a", "c");
        c.back();
        check(c.copyToPreview(new SavedRows(c).at(1)) == APPLIED && c.tab == LIBRARY_TAB && c.preview
                && c.name.equals("Legs") && c.rows().equals(reordered.ids), "copy current order from collapsed header");
        c.deselect("b");
        c.move("c", 0);
        c.beginNaming();
        c.name = "Copy";
        c.cancelNaming();
        check(c.back() && c.browsing() && c.region == Coach.Region.ARMS, "close returns to previous filter");
        saved(file, FIRST, reordered);
        Coach restored = new Coach(FIRST.ids, id -> "back", new WorkoutStore(file));
        restored.restoreDraft(c.region.key, c.selected, c.name, c.preview);
        restored.openPreview();
        restored.beginNaming();
        Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(restored.save() == Coach.Result.STORAGE_ERROR && restored.preview && restored.naming
                && restored.name.equals("Copy") && restored.rows().equals(Arrays.asList("c", "a")), "retryable draft");
        saved(file, FIRST, reordered);
        Files.delete(blocked);
        check(restored.save() == Coach.Result.SAVED, "save independent copy");
        saved(file, workout("Copy", "c", "a"), FIRST, reordered);
    }

    private static void deletion(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND, SECOND, THIRD);
        c.open(0);
        SavedRows.Row target = new SavedRows(c).at(4);
        check(c.requestDelete(target) && target.workout.name.equals("Legs"), "confirm exact collapsed namesake");
        c.cancelDelete();
        check(c.confirmDelete(target) == IGNORED, "cancel prevents late confirmation");
        check(c.requestDelete(target) && c.back() && c.confirmDelete(target) == IGNORED
                && c.opened == c.workouts.get(0), "Back cancels confirmation without collapsing a sibling");
        saved(file, FIRST, SECOND, SECOND, THIRD);
        check(c.requestDelete(target) && c.confirmDelete(target) == APPLIED && c.opened == c.workouts.get(0),
                "only the confirmed row disappears");
        check(c.confirmDelete(target) == IGNORED && !c.requestDelete(target), "no replay on identical neighbor");
        saved(file, FIRST, SECOND, THIRD);
        while (!c.workouts.isEmpty()) {
            target = new SavedRows(c).at(0);
            check(c.requestDelete(target) && c.confirmDelete(target) == APPLIED && c.opened == null, "delete to empty");
        }
        saved(file);
        check(!c.unreadable && c.selected.equals(THIRD.ids) && c.name.equals("Unfinished"), "preserve draft");
        byte[] empty = Files.readAllBytes(file);
        Files.write(file, Arrays.copyOf(empty, empty.length + 1));
        check(new Coach(FIRST.ids, id -> null, new WorkoutStore(file)).unreadable, "reject trailing bytes after empty");
        empty[empty.length - 1] ^= 1;
        Files.write(file, empty);
        check(new Coach(FIRST.ids, id -> null, new WorkoutStore(file)).unreadable, "empty still needs a valid checksum");
    }

    private static void stale(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND, THIRD);
        c.open(0);
        SavedRows rows = new SavedRows(c);
        c.open(1);
        check(c.moveSaved(rows.at(1), 2) == IGNORED && !c.requestDelete(rows.at(0)), "reject old expansion");
        rows = new SavedRows(c);
        SavedRows.Row header = rows.at(1);
        check(c.requestDelete(header) && c.confirmDelete(rows.at(0)) == IGNORED, "cannot confirm another row");
        c.show(LIBRARY_TAB);
        c.show(WORKOUTS);
        check(c.confirmDelete(header) == IGNORED && c.copyToPreview(header) == IGNORED,
                "navigation invalidates old actions");
        c.open(1);
        header = new SavedRows(c).at(1);
        check(c.requestDelete(header), "open confirmation");
        new WorkoutStore(file).write(Arrays.asList(SECOND, FIRST, THIRD));
        check(c.confirmDelete(header) == STALE, "same count and names, changed IDs");
        saved(file, SECOND, FIRST, THIRD);
        c.show(WORKOUTS);
        c.open(0);
        rows = new SavedRows(c);
        new WorkoutStore(file).write(Arrays.asList(SECOND, FIRST, workout("Changed", "c")));
        check(c.moveSaved(rows.at(1), 2) == STALE, "changed unrelated record blocks stale overwrite");
        saved(file, SECOND, FIRST, workout("Changed", "c"));
        c.show(WORKOUTS);
        rows = new SavedRows(c);
        Files.delete(file);
        check(c.copyToPreview(rows.at(0)) == STALE && c.selected.equals(THIRD.ids), "removed source cannot be copied");
        check(!Files.exists(file), "no resurrection");
    }

    private static void failures(Path file) throws Exception {
        Workout missing = workout("Unknown", "b", "gone", "a");
        Coach c = start(file, FIRST, missing);
        c.open(1);
        SavedRows rows = new SavedRows(c);
        check(c.copyToPreview(rows.at(1)) == UNAVAILABLE && c.tab == WORKOUTS && !c.preview
                && c.name.equals("Unfinished") && c.selected.equals(THIRD.ids), "never copy only available IDs");
        byte[] before = Files.readAllBytes(file);
        Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.moveSaved(rows.at(1), 0) == STORAGE_ERROR && c.moveSaved(rows.at(3), 0) == STORAGE_ERROR,
                "explain failed moves");
        SavedRows.Row target = rows.at(1);
        check(c.requestDelete(target) && c.confirmDelete(target) == STORAGE_ERROR, "explain failed deletion");
        check(c.opened == c.workouts.get(1) && c.rows().equals(missing.ids) && Arrays.equals(before, Files.readAllBytes(file)),
                "no optimistic edits");
        Files.delete(blocked);
        check(c.moveSaved(rows.at(3), 0) == APPLIED, "retry preserves unavailable IDs");
        saved(file, FIRST, workout("Unknown", "gone", "b", "a"));
        rows = new SavedRows(c);
        Files.write(file, new byte[]{9});
        check(c.moveSaved(rows.at(0), 1) == STORAGE_ERROR && c.unreadable && Files.size(file) == 1,
                "recheck corrupt data and leave it untouched");
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        orders(dir.resolve("orders"));
        longList(dir.resolve("long"));
        copy(dir.resolve("copy"));
        deletion(dir.resolve("delete"));
        stale(dir.resolve("stale"));
        failures(dir.resolve("failures"));
        System.out.println("6 saved workout cases passed");
    }
}
