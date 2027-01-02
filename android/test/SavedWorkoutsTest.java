package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static io.github.linhui0813byte.gymcoach.Coach.Change.*;
import static io.github.linhui0813byte.gymcoach.Coach.PreviewChoice.*;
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

    private static void identicalOrder(Path file) throws Exception {
        Coach c = start(file, FIRST, FIRST, FIRST, SECOND);
        c.open(1);
        SavedRows rows = new SavedRows(c);
        Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.moveSaved(rows.at(0), 2) == IGNORED && rows.current(c),
                "moving across identical workouts must not even attempt a write");
        check(c.feedback() == null, "no Retry for an unchanged order");
        Files.delete(blocked);
        saved(file, FIRST, FIRST, FIRST, SECOND);
    }

    private static Coach.SaveFeedback feedback(Coach c, boolean retry) {
        Coach.SaveFeedback action = c.feedback();
        check(action != null && action.message().equals(retry ? "Couldn't save changes" : "✓ Changes saved")
                && action.action().equals(retry ? "Retry" : "Undo"), "one matching save message and action");
        return action;
    }

    private static void undoOrders(Path file) throws Exception {
        for (boolean header : new boolean[]{true, false}) {
            for (int from = 0; from < 3; from++) for (int to = 0; to < 3; to++) {
                Coach c = start(file, FIRST, SECOND, THIRD);
                c.open(1);
                SavedRows before = new SavedRows(c);
                byte[] original = Files.readAllBytes(file);
                SavedRows.Row source = before.at(header ? before.header(from) : 2 + from);
                if (from == to) {
                    check(c.moveSaved(source, to) == IGNORED && c.feedback() == null, "same index is quiet");
                    continue;
                }
                check(c.moveSaved(source, to) == APPLIED, "real reorder");
                Coach.SaveFeedback undo = feedback(c, false);
                check(!Arrays.equals(original, Files.readAllBytes(file)), "success follows a changed file");
                check(c.applyFeedback(undo) == APPLIED && c.feedback() == null, "one Undo, no redo");
                check(c.opened == c.workouts.get(1) && c.rows().equals(SECOND.ids), "expanded namesake restored");
                check(!before.current(c) && c.moveSaved(source, to) == IGNORED, "Undo cannot revive old rows");
                check(c.applyFeedback(undo) == IGNORED && Arrays.equals(original, Files.readAllBytes(file)),
                        "Undo restores the exact original file once");
            }
        }
    }

    private static void rapidChanges(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND, THIRD);
        c.restoreAside(Arrays.asList("a", "c"), "Aside");
        c.open(0);
        RowDrag move = drag(c, new SavedRows(c).at(1));
        check(c.feedback() == null, "silent while dragging");
        move.drop(3);
        Coach.SaveFeedback first = feedback(c, false);
        saved(file, SECOND, SECOND, THIRD);
        Coach fresh = recreate(file, c);
        check(fresh.feedback() == null && fresh.applyFeedback(first) == IGNORED,
                "a new screen cannot use an old action against the same saved order");
        SavedRows rows = new SavedRows(c);
        check(c.moveSaved(rows.at(0), 1) == IGNORED && c.moveSaved(rows.at(1), -1) == IGNORED
                && c.feedback() == first, "no-op and invalid moves leave the same timer running");
        drag(c, rows.at(3)).drop(1);
        drag(c, new SavedRows(c).at(1)).drop(3);
        Coach.SaveFeedback last = feedback(c, false);
        c.expireFeedback(first);
        check(first != last && c.applyFeedback(first) == IGNORED && c.feedback() == last,
                "stale action and timer are inert even after returning to identical bytes");
        c.open(1);
        Workout sibling = c.opened;
        check(c.applyFeedback(last) == APPLIED && c.opened == sibling && c.opened == c.workouts.get(1),
                "Undo changes the original workout and keeps the newly opened namesake");
        saved(file, FIRST, SECOND, THIRD);
        drag(c, new SavedRows(c).at(2)).drop(4);
        Workout edited = workout("Legs", "c", "a", "b");
        Coach.SaveFeedback exercise = feedback(c, false);
        drag(c, new SavedRows(c).at(0)).drop(5);
        Coach.SaveFeedback header = feedback(c, false);
        check(c.applyFeedback(exercise) == IGNORED && c.applyFeedback(header) == APPLIED,
                "only the last of two different edits can be undone");
        saved(file, FIRST, edited, THIRD);
        check(c.opened == c.workouts.get(1) && c.rows().equals(edited.ids), "previous edit stays open");
        Coach reopened = recreate(file, c);
        check(reopened.feedback() == null && reopened.workouts.get(1).ids.equals(edited.ids)
                && reopened.selected.equals(THIRD.ids) && reopened.name.equals("Unfinished")
                && reopened.aside().ids.equals(Arrays.asList("a", "c")) && reopened.aside().name.equals("Aside"),
                "reopen with the saved order and both drafts, without feedback");
    }

    private static void retryChanges(Path file) throws Exception {
        Path staging = file.resolveSibling(file.getFileName() + ".new");
        for (boolean header : new boolean[]{true, false}) {
            Coach c = start(file, FIRST, SECOND, THIRD);
            c.open(0);
            SavedRows rows = new SavedRows(c);
            Files.createDirectory(staging);
            check(c.moveSaved(rows.at(header ? 0 : 1), 2) == STORAGE_ERROR && rows.current(c),
                    "failed reorder keeps the original rows");
            Coach.SaveFeedback retry = feedback(c, true);
            check(c.applyFeedback(retry) == STORAGE_ERROR && rows.current(c), "failed retry keeps the same order");
            Coach.SaveFeedback again = feedback(c, true);
            saved(file, FIRST, SECOND, THIRD);
            Files.delete(staging);
            check(c.applyFeedback(retry) == IGNORED && c.applyFeedback(again) == APPLIED
                    && c.applyFeedback(again) == IGNORED, "only the latest Retry may apply, once");
            if (header) saved(file, SECOND, THIRD, FIRST);
            else saved(file, SECOND, SECOND, THIRD);
            Coach.SaveFeedback undo = feedback(c, false);
            check(c.opened == c.workouts.get(header ? 2 : 0), "Retry follows the moved workout");
            SavedRows moved = new SavedRows(c);
            byte[] after = Files.readAllBytes(file);
            Files.createDirectory(staging);
            check(c.applyFeedback(undo) == STORAGE_ERROR && moved.current(c)
                    && Arrays.equals(after, Files.readAllBytes(file)), "failed Undo leaves memory and disk saved");
            Coach.SaveFeedback retryUndo = feedback(c, true);
            check(c.applyFeedback(retryUndo) == STORAGE_ERROR && moved.current(c),
                    "a second failure still targets Undo");
            Coach.SaveFeedback superseded = retryUndo;
            retryUndo = feedback(c, true);
            Files.delete(staging);
            check(c.applyFeedback(superseded) == IGNORED && c.feedback() == retryUndo,
                    "a delayed Retry tap cannot use the replacement action");
            c.back();
            check(c.applyFeedback(undo) == IGNORED && c.applyFeedback(retryUndo) == APPLIED
                    && c.opened == null && c.feedback() == null, "retry Undo without reopening or offering redo");
            check(c.applyFeedback(retryUndo) == IGNORED, "a repeated Retry cannot redo the edit");
            saved(file, FIRST, SECOND, THIRD);
        }
    }

    private static void staleFeedback(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND, THIRD);
        Path staging = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.moveSaved(new SavedRows(c).at(1), 2) == STORAGE_ERROR, "failed move");
        Coach.SaveFeedback retry = feedback(c, true);
        Files.delete(staging);
        drag(c, new SavedRows(c).at(0)).drop(2);
        Coach.SaveFeedback undo = feedback(c, false);
        check(c.applyFeedback(retry) == IGNORED && c.feedback() == undo, "later edit supersedes Retry");
        saved(file, SECOND, THIRD, FIRST);
        new WorkoutStore(file).write(Arrays.asList(SECOND, THIRD, SECOND));
        check(c.applyFeedback(undo) == STALE && c.feedback() == null
                && c.workouts.get(2).ids.equals(SECOND.ids), "changed disk refreshes instead of undoing");
        saved(file, SECOND, THIRD, SECOND);
        Files.createDirectory(staging);
        check(c.moveSaved(new SavedRows(c).at(0), 2) == STORAGE_ERROR, "failed move across different contents");
        retry = feedback(c, true);
        Files.delete(staging);
        Files.delete(file);
        check(c.applyFeedback(retry) == STALE && c.workouts.isEmpty() && !Files.exists(file)
                && c.feedback() == null, "Retry never resurrects deleted workouts");
        c = start(file, FIRST, SECOND);
        drag(c, new SavedRows(c).at(0)).drop(1);
        undo = feedback(c, false);
        Files.write(file, new byte[]{7});
        check(c.applyFeedback(undo) == STORAGE_ERROR && c.unreadable && c.feedback() == null
                && Files.size(file) == 1, "a read error is never a retryable write");
    }

    private static void feedbackLifetime(Path file) throws Exception {
        Coach c = new Coach(FIRST.ids, id -> "back", new WorkoutStore(file));
        c.show(WORKOUTS);
        check(c.feedback() == null && !Files.exists(file), "quiet first run");
        c = start(file, FIRST, SECOND, THIRD);
        drag(c, new SavedRows(c).at(0)).drop(1);
        Coach.SaveFeedback expired = feedback(c, false);
        c.expireFeedback(expired);
        check(c.feedback() == null && c.applyFeedback(expired) == IGNORED, "timeout revokes the action");
        drag(c, new SavedRows(c).at(0)).drop(1);
        Coach.SaveFeedback old = feedback(c, false);
        Coach.PreviewRequest prompt = request(c, 0);
        check(c.applyFeedback(old) == IGNORED && c.feedback() == null, "no Undo behind a draft decision");
        prompt.cancel();
        drag(c, new SavedRows(c).at(0)).drop(1);
        old = feedback(c, false);
        SavedRows.Row remove = new SavedRows(c).at(0);
        check(c.requestDelete(remove) && c.applyFeedback(old) == IGNORED && c.confirmDelete(remove) == APPLIED
                && c.feedback() == null && c.applyFeedback(old) == IGNORED, "delete remains confirmed and final");
        saved(file, FIRST, THIRD);
        drag(c, new SavedRows(c).at(0)).drop(1);
        old = feedback(c, false);
        c.show(LIBRARY_TAB);
        c.filter(Coach.Region.ALL);
        c.toggle("a");
        c.openPreview();
        check(c.move("a", 0) && c.feedback() == null && c.applyFeedback(old) == IGNORED, "draft edits stay quiet");
        check(c.save() == Coach.Result.SAVED && c.feedback() == null && c.applyFeedback(old) == IGNORED,
                "explicit save does not offer Undo or revive the previous action");
        saved(file, workout("Unfinished", "a", "c"), THIRD, FIRST);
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

    private static void dragInEdit(Path file) throws Exception {
        Workout day = workout("Day", "a", "b", "c", "d");
        for (boolean header : new boolean[]{true, false}) {
            Coach c = start(file, FIRST, day, SECOND, THIRD);
            c.open(1);
            c.toggleEdit();
            byte[] original = Files.readAllBytes(file);
            for (String end : Arrays.asList("cancel", "return", "invalid", "drop", "stale")) {
                SavedRows rows = new SavedRows(c);
                int b = header ? 1 : 3, next = header ? 6 : 4;
                SavedRows.Row source = rows.at(b);
                RowDrag drag = new RowDrag(b, source::destination, to -> c.moveSaved(source, to));
                int target = -1;
                for (int slot : new int[]{next, next + 1, next}) {
                    target = drag.hit(slot, 1, 25, i -> -10, i -> 60);
                    check(target == slot && rows.current(c) && c.feedback() == null
                            && Arrays.equals(original, Files.readAllBytes(file)), "no autosave during edge scrolling");
                }
                if (end.equals("cancel")) drag.cancel();
                if (end.equals("return")) {
                    target = drag.hit(b, 1, 30, i -> 0, i -> 60);
                    check(target == b, "restore the original slot inside the correct group");
                }
                if (end.equals("invalid")) {
                    target = drag.hit(header ? 3 : 6, 1, 30, i -> 0, i -> 60);
                    check(target == -1, "crossing levels invalidates the last good drop");
                }
                if (end.equals("stale")) {
                    c.toggleEdit();
                    c.toggleEdit();
                }
                drag.drop(target);
                drag.drop(0);
                if (end.equals("drop")) {
                    if (header) saved(file, FIRST, SECOND, day, THIRD);
                    else saved(file, FIRST, workout("Day", "a", "c", "b", "d"), SECOND, THIRD);
                    check(c.opened == c.workouts.get(header ? 2 : 1), "expanded day follows its header");
                    Coach.SaveFeedback undo = feedback(c, false);
                    check(c.applyFeedback(undo) == APPLIED && c.applyFeedback(undo) == IGNORED, "single Undo");
                }
                check(Arrays.equals(original, Files.readAllBytes(file)) && c.feedback() == null
                        && c.opened == c.workouts.get(1), "exact original order and expansion after " + end);
            }
        }
    }

    private static void liveGroups(Path file) throws Exception {
        for (int expanded = 0; expanded < 4; expanded++) {
            Coach c = start(file, FIRST, SECOND, THIRD, workout("Four", "x", "y"));
            c.open(expanded);
            c.toggleEdit();
            SavedRows rows = new SavedRows(c);
            for (int from = 0; from < 4; from++) {
                SavedRows.Row source = rows.at(rows.header(from));
                RowDrag drag = drag(c, source);
                drag.lift(from, source::positionAt);
                for (int to : new int[]{3, 1, 0, 2, from}) {
                    int flat = 0;
                    for (int n = 0; n < rows.size(); n++) {
                        SavedRows.Row peer = rows.at(drag.originalAt(n));
                        if (peer.isHeader() && flat++ == to) {
                            int y = n * 80 + 40;
                            check(drag.hover(0, rows.size(), y, y - 40, 80, i -> i * 80, i -> i * 80 + 80)
                                    == rows.header(to), "destination uses the original header snapshot");
                            check(drag.hover(0, rows.size(), y, y - 40, 80, i -> i * 80, i -> i * 80 + 80)
                                    == rows.header(to), "stationary release survives children sliding under the finger");
                            break;
                        }
                    }
                    List<Integer> headers = new ArrayList<>(Arrays.asList(0, 1, 2, 3));
                    headers.add(to, headers.remove(from));
                    int openedAt = drag.displayedAt(expanded);
                    check(openedAt == headers.indexOf(expanded), "expanded header follows the proposed order");
                    int cursor = 0;
                    for (int i : headers) {
                        if (i == from) check(drag.gap() == cursor, "only the moving header leaves a gap");
                        for (int p = rows.header(i); p < rows.header(i + 1); p++) {
                            check(drag.displayedAt(p) == cursor && rows.workoutAt(cursor, openedAt) == headers.indexOf(i),
                                    "each header and child names its displayed workout");
                            check(drag.originalAt(cursor++) == p, "all children stay with their own header");
                        }
                    }
                    check(cursor == rows.size() && rows.current(c) && c.feedback() == null, "conserve every row");
                }
                drag.cancel();
            }
        }
    }

    private static void liveRetry(Path file) throws Exception {
        for (boolean header : new boolean[]{true, false}) {
            Coach c = start(file, FIRST, SECOND, THIRD);
            c.open(0);
            c.toggleEdit();
            SavedRows rows = new SavedRows(c);
            SavedRows.Row source = rows.at(header ? 0 : 1);
            RowDrag drag = new RowDrag(source.position, source::destination,
                    to -> check(c.moveSaved(source, to) == STORAGE_ERROR, "only the drop attempts to save"));
            drag.lift(0, source::positionAt);
            int slot = header ? 5 : 3;
            int target = drag.hover(slot, 1, 30, 0, 60, i -> 0, i -> 60);
            check(target == slot && c.feedback() == null, "valid offscreen peer before release");
            Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
            drag.drop(target);
            drag.drop(target);
            check(rows.current(c) && drag.gap() == source.position, "failed drop clears the tentative order");
            saved(file, FIRST, SECOND, THIRD);
            Files.delete(blocked);
            check(c.applyFeedback(feedback(c, true)) == APPLIED, "retry the final slot");
            if (header) saved(file, SECOND, THIRD, FIRST);
            else saved(file, workout("Legs", "b", "c", "a"), SECOND, THIRD);
        }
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
        check(c.feedback() == null, "no message for cancelled or mixed-level drops");

        RowDrag grouped = drag(c, rows.at(0));
        grouped.lift(0, rows.at(0)::positionAt);
        check(grouped.hover(0, 3, 120, 80, 80, i -> i * 80, i -> i * 80 + 80) == 1
                && grouped.gap() == 1001, "place a header only after the expanded workout");
        grouped.scrolled();
        check(grouped.hover(1, 3, 120, 80, 80, i -> i * 80, i -> i * 80 + 80) == -1,
                "scrolling away from the crossed header invalidates the old landing area");
        grouped.cancel();

        RowDrag header = drag(c, rows.at(0));
        check(header.hit(1000, 3, 160, i -> i * 90 - 30, i -> i * 90 + 50) == 1002
                && header.hit(1000, 3, 149, i -> i * 90 - 30, i -> i * 90 + 50) == -1,
                "scrolled header is a valid target, gap above it is not");
        header.cancel();
        check(header.hit(1002, 1, 45, i -> 0, i -> 80) == -1, "cancel clears the target");
        RowDrag move = drag(c, rows.at(2));
        RowDrag floating = drag(c, rows.at(2));
        floating.lift(0, rows.at(2)::positionAt);
        check(floating.hover(999, 3, 184, 145, 80, i -> i * 80 - 25, i -> i * 80 + 55) == 1001
                && floating.originalAt(1001) == 2 && floating.originalAt(1000) == 1001,
                "offscreen source leaves the gap at the final sibling");
        check(floating.hover(1001, 2, 120, 80, 80, i -> i * 80, i -> i * 80 + 80) == -1,
                "next header is invalid even after the last sibling was valid");
        floating.cancel();
        int hit = move.hit(999, 3, 166, i -> new int[]{-50, 30, 155}[i], i -> new int[]{18, 143, 370}[i]);
        check(hit == 1001 && move.hit(1001, 2, 10, i -> i == 0 ? -72 : 130, i -> i == 0 ? 118 : 300) == hit,
                "recycled and clipped viewports hit the same last exercise");
        check(move.hit(1001, 2, 145, i -> i * 130, i -> i * 130 + 118) == -1, "no drop over next header");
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

    private static Coach.PreviewRequest request(Coach c, int index) {
        SavedRows rows = new SavedRows(c);
        check(c.copyToPreview(rows.at(rows.header(index))) == NEEDS_CHOICE && c.tab == WORKOUTS && !c.preview,
                "nonempty draft needs a choice before opening Preview");
        return c.pendingPreview();
    }

    private static Coach recreate(Path file, Coach original) {
        Coach restored = new Coach(FIRST.ids, id -> "back", new WorkoutStore(file));
        restored.restoreDraft(original.region.key, original.selected, original.name, original.preview);
        Workout aside = original.aside();
        if (aside != null) restored.restoreAside(aside.ids, aside.name);
        if (original.tab == WORKOUTS) restored.show(WORKOUTS);
        return restored;
    }

    private static void copy(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND);
        c.open(1);
        drag(c, new SavedRows(c).at(4)).drop(3);
        Workout reordered = workout("Legs", "b", "a", "c");
        c.back();
        check(request(c, 1).choose(COPY) == APPLIED && c.tab == LIBRARY_TAB && c.preview
                && c.name.equals("Legs") && c.rows().equals(reordered.ids), "copy current order from collapsed header");
        c.deselect("b");
        c.move("c", 0);
        c.beginNaming();
        c.name = "Copy";
        c.cancelNaming();
        check(c.back() && c.browsing() && c.region == Coach.Region.ARMS, "close returns to previous filter");
        saved(file, FIRST, reordered);
        Coach restored = recreate(file, c);
        restored.openPreview();
        restored.beginNaming();
        Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(restored.save() == Coach.Result.STORAGE_ERROR && restored.preview && restored.naming
                && restored.name.equals("Copy") && restored.rows().equals(Arrays.asList("c", "a")), "retryable draft");
        check(!restored.returnToDraft() && restored.aside().ids.equals(THIRD.ids)
                && restored.aside().name.equals("Unfinished"), "failed save protects both drafts during naming");
        saved(file, FIRST, reordered);
        Files.delete(blocked);
        check(restored.save() == Coach.Result.SAVED, "save independent copy");
        saved(file, workout("Copy", "c", "a"), FIRST, reordered);
        restored = recreate(file, restored);
        check(restored.tab == WORKOUTS && restored.returnToDraft() && restored.preview && restored.aside() == null
                && restored.name.equals("Unfinished") && restored.rows().equals(THIRD.ids), "return after saving");
        saved(file, workout("Copy", "c", "a"), FIRST, reordered);
    }

    private static void cancelPreview(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND);
        c.open(0);
        SavedRows rows = new SavedRows(c);
        SavedRows.Row target = rows.at(rows.header(1));
        check(c.copyToPreview(rows.at(1)) == IGNORED, "an exercise row cannot request a copy");
        check(c.copyToPreview(target) == NEEDS_CHOICE, "prompt on a collapsed sibling");
        Coach.PreviewRequest cancelled = c.pendingPreview();
        check(!c.requestDelete(target) && c.moveSaved(target, 0) == IGNORED
                && c.copyToPreview(rows.at(0)) == IGNORED, "ignore competing actions behind prompt");
        cancelled.cancel();
        check(c.copyToPreview(target) == NEEDS_CHOICE, "same row can prompt again");
        Coach.PreviewRequest next = c.pendingPreview();
        cancelled.cancel();
        check(cancelled.choose(COPY) == IGNORED && c.back() && next.choose(COMBINE) == IGNORED,
                "late dismiss and clicks cannot resolve a new prompt, Back cancels it");
        check(c.opened == c.workouts.get(0) && c.selected.equals(THIRD.ids) && c.name.equals("Unfinished")
                && c.aside() == null && c.tab == WORKOUTS, "keep expansion, tab and selection");
        Coach.PreviewRequest pending = request(c, 0);
        Coach restored = recreate(file, c);
        check(restored.pendingPreview() == null && restored.tab == WORKOUTS && restored.aside() == null
                && restored.selected.equals(THIRD.ids) && restored.name.equals("Unfinished"), "rotate during prompt");
        c.show(LIBRARY_TAB);
        c.show(WORKOUTS);
        check(pending.choose(COPY) == IGNORED && c.selected.equals(THIRD.ids), "navigation expires decision");
        saved(file, FIRST, SECOND);
    }

    private static void swapDrafts(Path file) throws Exception {
        Coach c = start(file, FIRST, SECOND, THIRD);
        byte[] before = Files.readAllBytes(file);
        c.show(LIBRARY_TAB);
        c.filter(Coach.Region.BACK);
        c.toggle("a");
        c.name = "  My draft  ";
        c.show(WORKOUTS);
        c.open(1);
        Coach.PreviewRequest copy = request(c, 1);
        check(copy.choose(COPY) == APPLIED && c.rows().equals(SECOND.ids) && copy.choose(COPY) == IGNORED,
                "copy an expanded namesake once");
        c.deselect("c");
        c.move("a", 0);
        c.beginNaming();
        c.name = "Edited";
        c.cancelNaming();
        check(c.back() && c.browsing() && c.save() == Coach.Result.EMPTY, "Back keeps edits without saving");
        c = recreate(file, c);
        for (int i = 0; i < 2; i++) {
            check(c.returnToDraft() && c.preview && c.rows().equals(Arrays.asList("c", "a"))
                    && c.name.equals("  My draft  "), "return restores original order and exact name");
            c = recreate(file, c);
            check(c.preview && c.returnToDraft() && c.rows().equals(Arrays.asList("a", "b"))
                    && c.name.equals("Edited"), "swap preserves the edited copy across rotation");
        }
        c.show(WORKOUTS);
        Coach.PreviewRequest full = request(c, 2);
        check(full.choose(COPY) == IGNORED && c.selected.equals(Arrays.asList("a", "b"))
                && c.name.equals("Edited"), "no third draft replaces either slot");
        check(full.choose(COMBINE) == APPLIED && c.rows().equals(FIRST.ids)
                && c.name.equals("Edited"), "combine remains available with both slots occupied");
        for (String id : FIRST.ids) c.deselect(id);
        check(c.browsing() && c.selected.isEmpty(), "clearing a copy exits Preview");
        c.show(WORKOUTS);
        check(c.copyToPreview(new SavedRows(c).at(0)) == APPLIED && c.rows().equals(FIRST.ids)
                && c.name.equals(FIRST.name), "empty selection opens directly even with one draft aside");
        c.back();
        for (String id : FIRST.ids) c.toggle(id);
        check(c.returnToDraft() && c.aside() == null && c.name.equals("  My draft  ")
                && c.rows().equals(Arrays.asList("c", "a")), "return after clearing via Library");
        check(!c.returnToDraft() && Arrays.equals(before, Files.readAllBytes(file)), "no automatic saves");
        check(new Coach(FIRST.ids, id -> "back", new WorkoutStore(file)).aside() == null, "session only");
    }

    private static void combine(Path file) throws Exception {
        Workout incoming = workout("Incoming", "a", "c", "b", "d");
        new WorkoutStore(file).write(Collections.singletonList(incoming));
        byte[] before = Files.readAllBytes(file);
        for (String first : incoming.ids) for (String second : incoming.ids) {
            if (first.equals(second)) continue;
            Coach c = new Coach(Arrays.asList("a", "b", "c", "d"), id -> "back", new WorkoutStore(file));
            c.toggle(first);
            c.toggle(second);
            c.filter(Coach.Region.CHEST);
            check(c.rows().isEmpty() && c.selected.equals(Arrays.asList(first, second)), "hide both selections");
            c.name = "Current";
            List<String> expected = new ArrayList<>(incoming.ids);
            expected.remove(first);
            expected.remove(second);
            expected.add(0, second);
            expected.add(0, first);
            for (int pass = 0; pass < 2; pass++) {
                c.show(WORKOUTS);
                check(request(c, 0).choose(COMBINE) == APPLIED && c.preview && c.rows().equals(expected)
                        && c.name.equals("Current") && c.aside() == null, "append missing IDs once in source order");
                check(c.back() && c.browsing() && c.rows().isEmpty() && c.region == Coach.Region.CHEST
                        && c.selected.equals(expected), "Back preserves the empty region and combined draft");
            }
        }
        check(Arrays.equals(before, Files.readAllBytes(file)), "partial and full overlap never touch storage");
    }

    private static void failedDecision(Path file) throws Exception {
        Workout missing = workout("Unavailable", "gone");
        for (Coach.PreviewChoice choice : Coach.PreviewChoice.values()) {
            Coach c = start(file, FIRST, SECOND, missing);
            Coach.PreviewRequest stale = request(c, 0);
            new WorkoutStore(file).write(Arrays.asList(SECOND, FIRST, missing));
            check(stale.choose(choice) == STALE && stale.choose(choice) == IGNORED && c.aside() == null
                    && c.selected.equals(THIRD.ids) && c.name.equals("Unfinished"), "recheck same-name row on choice");
            saved(file, SECOND, FIRST, missing);
            c.show(WORKOUTS);
            check(request(c, 0).choose(COPY) == APPLIED, "fresh copy");
            c.show(WORKOUTS);
            check(c.copyToPreview(new SavedRows(c).at(2)) == UNAVAILABLE, "reject unavailable IDs with both drafts");
            Coach.PreviewRequest read = request(c, 1);
            Files.write(file, new byte[]{9});
            check(read.choose(COMBINE) == STORAGE_ERROR && c.unreadable && Files.size(file) == 1,
                    "failed decision leaves unreadable store alone");
            check(c.tab == WORKOUTS && c.selected.equals(SECOND.ids) && c.name.equals("Legs")
                    && c.returnToDraft() && c.rows().equals(THIRD.ids) && c.name.equals("Unfinished"),
                    "both drafts survive unavailable and failed reads");
        }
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
        identicalOrder(dir.resolve("identical"));
        orders(dir.resolve("orders"));
        longList(dir.resolve("long"));
        dragInEdit(dir.resolve("drag-edit"));
        liveGroups(dir.resolve("drag-groups"));
        liveRetry(dir.resolve("drag-retry"));
        System.out.println("Live workout and exercise drops passed");
        copy(dir.resolve("copy"));
        cancelPreview(dir.resolve("cancel-preview"));
        swapDrafts(dir.resolve("swap"));
        combine(dir.resolve("combine"));
        failedDecision(dir.resolve("failed-decision"));
        deletion(dir.resolve("delete"));
        stale(dir.resolve("stale"));
        failures(dir.resolve("failures"));
        System.out.println("10 saved workout cases passed");
        undoOrders(dir.resolve("undo-orders"));
        rapidChanges(dir.resolve("rapid"));
        retryChanges(dir.resolve("saved-workout-retry"));
        staleFeedback(dir.resolve("stale-feedback"));
        feedbackLifetime(dir.resolve("lifetime"));
        System.out.println("6 autosave cases passed");
    }
}
