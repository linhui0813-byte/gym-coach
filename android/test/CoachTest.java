package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import static io.github.linhui0813byte.gymcoach.Coach.Region.*;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;
import static io.github.linhui0813byte.gymcoach.Coach.Result.*;

public final class CoachTest {
    private static final String A = "test-session:1:3";
    private static final String B = "spike-00000000-0000-4000-8000-00000000000b";
    private static final String C = "test-session:2:1";
    private static final List<String> LIBRARY = Arrays.asList(A, B, C);

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static Coach launch(Path file) {
        return new Coach(LIBRARY, id -> id.equals(B) ? "chest" : "back", new WorkoutStore(file));
    }

    private static void regions(Path file) {
        String[] groups = {"arms", "back", null, "glutes", "legs", "chest", "core", "back", "shoulders", "other"};
        for (int size : new int[]{0, 1, 7, 37, 1000}) {
            List<String> ids = new ArrayList<>();
            for (int i = 0; i < size; i++) ids.add(Integer.toString(i));
            Coach c = new Coach(ids, id -> groups[Integer.parseInt(id) % groups.length], new WorkoutStore(file));
            check(c.region == ALL && c.rows().equals(ids), "default All, including unclassified");
            check(c.available() == (size > 0), "availability depends on full catalog");
            for (Coach.Region region : Coach.Region.values()) {
                List<String> expected = new ArrayList<>();
                for (int i = 0; i < size; i++) {
                    if (region == ALL || region.key.equals(groups[i % groups.length])) expected.add(ids.get(i));
                }
                c.filter(region);
                c.filter(region);
                check(c.region == region && c.rows().equals(expected), "stable subsequence for " + region);
                check(c.count(region) == expected.size() && c.count(ALL) == size, "independent counts");
                check(c.available() == (size > 0), "empty region is distinct from missing catalog");
            }
            c.filter(ALL);
            check(c.rows().equals(ids), "All restores every card");
        }
    }

    private static void filteredDraft(Path file) {
        Coach c = launch(file);
        c.filter(CHEST);
        c.toggle(B);
        c.filter(BACK);
        c.toggle(A);
        c.toggle(B); // A stale click from a now-hidden card must not deselect it.
        check(c.rows().equals(Arrays.asList(A, C)) && c.count(CHEST) == 1, "filter cards only");
        c.filter(LEGS);
        check(c.rows().isEmpty() && c.available(), "empty region");
        c.show(WORKOUTS);
        c.show(LIBRARY_TAB);
        check(c.region == LEGS && c.rows().isEmpty(), "tab switch keeps region");
        c.filter(ALL);
        check(c.rows().equals(LIBRARY) && c.selected.equals(Arrays.asList(B, A)), "global selection order");
        c.filter(CHEST);
        c.toggle(B);
        check(c.selected.equals(Collections.singletonList(A)), "visible deselection leaves hidden IDs alone");
    }

    private static void start(Path file) {
        Coach c = launch(file);
        check(Coach.Tab.values().length == 2 && c.tab == LIBRARY_TAB, "two tabs, library first");
        check(c.rows().equals(LIBRARY), "preserve packaged order");
        c.show(WORKOUTS);
        check(c.workouts.isEmpty() && !c.unreadable && c.opened == null, "first run is empty");
        c.show(LIBRARY_TAB);
        check(c.save() == EMPTY && !Files.exists(file), "no empty workouts");
        c.toggle("unknown");
        check(c.selected.isEmpty(), "unavailable exercises cannot be added");
        Coach missing = new Coach(Collections.emptyList(), id -> null, new WorkoutStore(file));
        check(missing.rows().isEmpty() && missing.save() == EMPTY, "empty library");
    }

    private static void draft(Path file) {
        Coach c = launch(file);
        c.toggle(B);
        c.toggle(A);
        c.toggle(B);
        c.toggle(B);
        check(c.selected.equals(Arrays.asList(A, B)), "reselect at end");
        c.openPreview();
        c.beginNaming();
        c.name = " \t\n\u00a0\u3000";
        check(c.save() == NAME_REQUIRED && c.naming && !Files.exists(file), "blank name rejected");
        c.name = "Lunch";
        c.cancelNaming();
        c.show(WORKOUTS);
        c.show(LIBRARY_TAB);
        c.openPreview();
        c.beginNaming();
        check(c.naming && c.name.equals("Lunch") && c.selected.equals(Arrays.asList(A, B)),
                "cancel and tabs keep the entire draft");
    }

    private static void roundTrip(Path file) {
        // Every permutation must survive save, new store, reopen and further saves.
        int n = 0;
        for (String first : LIBRARY) for (String second : LIBRARY) {
            if (first.equals(second)) continue;
            Coach c = launch(file);
            c.toggle(first);
            c.toggle(second);
            for (String id : LIBRARY) if (!c.selected.contains(id)) c.toggle(id);
            List<String> taps = Arrays.asList(c.selected.toArray(new String[0]));
            check(c.rows().equals(LIBRARY), "selection must never reorder browsing");
            c.openPreview();
            c.beginNaming();
            c.name = "  Strength 💪 " + ++n + "  ";
            check(c.save() == SAVED && c.tab == WORKOUTS && c.opened == null, "save opens list");
            check(c.selected.isEmpty() && !c.naming && c.name.isEmpty(), "clear only after success");
            c = launch(file);
            check(c.tab == LIBRARY_TAB && c.workouts.size() == n, "cold start");
            c.show(WORKOUTS);
            c.open(0);
            check(c.opened.name.equals("Strength 💪 " + n) && c.rows().equals(taps), "newest first, tap order");
            c.show(WORKOUTS);
            check(c.opened == null, "back to list");
            c.open(n - 1);
            check(c.opened.name.equals("Strength 💪 1") && c.rows().equals(LIBRARY), "first record intact");
        }
        Coach missing = new Coach(Collections.singletonList(A), id -> null, new WorkoutStore(file));
        missing.show(WORKOUTS);
        missing.open(0);
        check(missing.rows().equals(Arrays.asList(C, B, A)), "missing references keep their positions");
    }

    private static void writeFailure(Path file) throws Exception {
        Coach c = launch(file);
        c.toggle(C);
        c.openPreview();
        c.beginNaming();
        c.name = "Later";
        Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.save() == STORAGE_ERROR && !Files.exists(file), "failed write is not a save");
        check(c.tab == LIBRARY_TAB && c.naming && c.name.equals("Later")
                && c.selected.equals(Collections.singletonList(C)), "failed write keeps draft");
        Files.delete(file.resolveSibling(file.getFileName() + ".new"));
        check(c.save() == SAVED && launch(file).workouts.size() == 1, "retry once");
    }

    private static void namingGuards(Path file) {
        Coach c = launch(file);
        c.toggle(A);
        c.openPreview();
        c.beginNaming();
        c.toggle(A);
        c.toggle(C);
        check(c.naming && c.selected.equals(Collections.singletonList(A)), "ignore stale card taps during naming");
        c.cancelNaming();
        c.show(WORKOUTS);
        c.beginNaming();
        check(!c.naming && !Files.exists(file), "draft actions belong to the library");
    }

    private static void preview(Path file) {
        Coach c = launch(file);
        c.openPreview();
        c.beginNaming();
        check(!c.preview && !c.naming && !c.canUseSelection(), "empty actions disabled");
        c.filter(BACK);
        c.toggle(C);
        c.filter(CHEST);
        c.toggle(B);
        c.filter(BACK);
        c.toggle(A);
        c.openPreview();
        check(c.preview && c.tab == LIBRARY_TAB && c.rows().equals(Arrays.asList(C, B, A)), "include hidden choices");
        c.filter(LEGS);
        c.toggle(C);
        c.deselect(B);
        c.deselect(B);
        check(c.rows().equals(Arrays.asList(C, A)) && c.rows().equals(c.selected), "remove hidden ID only once");
        check(c.back() && !c.preview && c.region == BACK && c.rows().equals(Arrays.asList(A, C)), "Back to filter");
        check(!c.back() && !Files.exists(file), "no save on close");
        c.deselect(C);
        check(!c.move(A, 0) && c.selected.equals(Arrays.asList(C, A)), "stale preview actions ignored");
        c.filter(CHEST);
        c.toggle(B);
        c.openPreview();
        check(c.rows().equals(Arrays.asList(C, A, B)), "reselect at end and reopen");
        c.show(WORKOUTS);
        c.openPreview();
        check(!c.preview && !c.canUseSelection() && c.rows().isEmpty(), "no preview over workouts");
        c.show(LIBRARY_TAB);
        c.openPreview();
        c.deselect(A);
        c.deselect(B);
        check(c.preview && c.rows().equals(Collections.singletonList(C)) && !c.move(C, 1), "one left");
        c.deselect(C);
        check(!c.preview && c.region == CHEST && c.rows().equals(Collections.singletonList(B)), "last removal exits");
        c.openPreview();
        c.beginNaming();
        check(!c.canUseSelection() && !c.preview && !c.naming && c.save() == EMPTY && !Files.exists(file),
                "last removal disables both actions");
    }

    private static void moves(Path file) {
        for (String first : LIBRARY) for (String second : LIBRARY) {
            if (first.equals(second)) continue;
            Coach c = launch(file);
            c.toggle(first);
            c.toggle(second);
            for (String id : LIBRARY) if (!c.selected.contains(id)) c.toggle(id);
            List<String> start = new ArrayList<>(c.selected);
            c.openPreview();
            for (int from = 0; from < start.size(); from++) {
                String id = start.get(from);
                for (int to = -1; to <= start.size(); to++) {
                    boolean changed = to >= 0 && to < start.size() && to != from;
                    check(c.move(id, to) == changed, "move boundary");
                    List<String> others = new ArrayList<>(c.rows());
                    check(c.rows().equals(c.selected) && c.rows().indexOf(id) == (changed ? to : from), "exact destination");
                    others.remove(id);
                    List<String> untouched = new ArrayList<>(start);
                    untouched.remove(id);
                    check(others.equals(untouched), "no swapping, loss or duplication");
                    c.move(id, from);
                    check(c.rows().equals(start), "inverse restores order");
                }
            }
            check(!c.move("missing", 1) && c.selected.equals(start), "invalid ID");
            c.back();
            check(c.rows().equals(LIBRARY), "draft moves never reorder browsing");
        }
        List<String> ids = new ArrayList<>();
        for (int i = 0; i < 1000; i++) ids.add("id-" + i);
        Coach large = new Coach(ids, id -> "arms", new WorkoutStore(file));
        for (String id : ids) large.toggle(id);
        large.openPreview();
        check(large.move("id-0", 999) && large.rows().get(999).equals("id-0"), "drag to last");
        check(large.undoDraft(large.draftUndo()) && large.rows().equals(ids), "undo long drag");
        large.move("id-0", 999);
        check(large.move("id-0", 0) && large.rows().equals(ids), "drag to first");
    }

    private static Coach.DraftUndo offered(Coach c, String message) {
        Coach.DraftUndo undo = c.draftUndo();
        check(undo != null && message.equals(undo.message()) && c.feedback() == null,
                "expected only draft feedback: " + message);
        return undo;
    }

    private static void undoRemovals(Path file) {
        Coach c = launch(file);
        List<String> before = Arrays.asList(C, A, B);
        c.restoreAside(Arrays.asList(B, C), "Other");
        Workout other = c.aside();
        for (boolean preview : new boolean[]{false, true}) for (String id : before) {
            c.restoreDraft("all", before, "  Draft ", preview);
            if (preview) c.deselect(id);
            else c.toggle(id);
            List<String> remaining = new ArrayList<>(before);
            remaining.remove(id);
            check(c.selected.equals(remaining) && c.preview == preview, "remove exactly one choice");
            Coach.DraftUndo undo = offered(c, "Exercise removed");
            c.deselect(id);
            check(c.undoDraft(undo) && !c.undoDraft(undo) && c.draftUndo() == null, "single-use removal");
            check(c.selected.equals(before) && c.preview == preview && c.rows().equals(preview ? before : LIBRARY)
                    && c.name.equals("  Draft ") && c.aside() == other, "restore position, view and both drafts");
        }
        check(!Files.exists(file), "draft changes never create a saved workout");
    }

    private static void undoLast(Path file) {
        for (boolean preview : new boolean[]{false, true}) {
            Coach c = launch(file);
            c.toggle(preview ? B : A);
            c.filter(BACK);
            if (preview) {
                c.openPreview();
                c.deselect(B);
            } else c.toggle(A);
            check(c.browsing() && c.rows().equals(Arrays.asList(A, C)) && c.selected.isEmpty()
                    && !c.canUseSelection(), "last removal returns to filtered Library without Save");
            Coach.DraftUndo undo = offered(c, "Exercise removed");
            check(c.undoDraft(undo) && c.preview == preview && c.region == BACK && c.canUseSelection()
                    && c.selected.equals(Collections.singletonList(preview ? B : A)), "restore to originating view");
            check(c.rows().equals(preview ? Collections.singletonList(B) : Arrays.asList(A, C)),
                    "show selected row in Preview or preserve Library filter");
        }
    }

    private static void reverseDrag(Path file) {
        List<String> before = Arrays.asList("a", "b", "c", "d");
        Coach c = new Coach(before, id -> "back", new WorkoutStore(file));
        for (String id : before) c.toggle(id);
        c.openPreview();
        List<Integer> moves = new ArrayList<>();
        for (String finish : Arrays.asList("drop", "cancel", "return", "footer")) {
            RowDrag drag = new RowDrag(1, hit -> hit < before.size() ? hit : -1, to -> {
                moves.add(to);
                check(c.move("b", to), "only a changed drop reaches Preview");
            });
            drag.lift(1, i -> i);
            check(drag.hit(0, 5, 120, i -> i * 80, i -> i * 80 + 80) == 1, "B starts in a valid slot");
            int target = -1;
            for (int slot : new int[]{2, 3, 2}) {
                target = drag.hover(0, 5, slot * 80 + 40, slot * 80, 80, i -> i * 80, i -> i * 80 + 80);
                check(drag.originalAt(slot) == 1, "B follows the live gap");
                check(target == slot && c.rows().equals(before) && c.draftUndo() == null && moves.isEmpty(),
                        "cross C, D and reverse without editing the draft");
            }
            if (finish.equals("cancel")) drag.cancel();
            if (finish.equals("return")) {
                target = drag.hover(0, 5, 120, 80, 80, i -> i * 80, i -> i * 80 + 80);
                check(target == 1, "returning restores the gap to B's original slot");
            }
            if (finish.equals("footer")) {
                target = drag.hover(0, 5, 355, 315, 80, i -> i * 80, i -> i * 80 + 80);
                check(target == -1, "Add exercises is never a slot");
            }
            drag.drop(target);
            drag.drop(0);
            if (finish.equals("drop")) {
                check(moves.equals(Collections.singletonList(2)) && c.rows().equals(Arrays.asList("a", "c", "b", "d")),
                        "reverse commits the final position once");
                Coach.DraftUndo undo = offered(c, "Order changed");
                check(c.undoDraft(undo) && !c.undoDraft(undo), "one Undo for the whole drag");
                moves.clear();
            }
            check(moves.isEmpty() && c.rows().equals(before) && c.draftUndo() == null && !Files.exists(file),
                    "quiet finish and no implicit save: " + finish);
        }
    }

    private static void liveSlots(Path file) {
        RowDrag drag = new RowDrag(1, hit -> hit < 4 ? hit : -1, to -> { throw new AssertionError("hover saved"); });
        drag.lift(1, i -> i);
        // B is 60 high and grabbed 12 from its top. C and D are 120 and 80 high.
        int[] heights = {70, 60, 120, 80};
        int[] fingers = {140, 143, 243, 242, 241, 238, 141, 30, 310};
        String[] expected = {"abcd", "acbd", "acdb", "acdb", "acbd", "acbd", "abcd", "bacd", "acdb"};
        for (int step = 0; step < fingers.length; step++) {
            int[] edges = new int[5];
            for (int i = 0; i < 4; i++) edges[i + 1] = edges[i] + heights[drag.originalAt(i)];
            int y = fingers[step];
            int hit = drag.hover(0, 4, y, y - 12, 60, i -> edges[i], i -> edges[i + 1]);
            StringBuilder order = new StringBuilder();
            for (int i = 0; i < 4; i++) order.append("abcd".charAt(drag.originalAt(i)));
            check(order.toString().equals(expected[step]) && hit == order.indexOf("b") && drag.gap() == hit,
                    "unequal heights and grab offset at step " + step + ": " + order);
        }
        drag.cancel();
        for (int i = 0; i < 4; i++) check(drag.originalAt(i) == i, "cancel clears projection");
    }

    private static void undoMoves(Path file) {
        Coach c = launch(file);
        check(c.draftUndo() == null && !c.undoDraft(null), "quiet first run");
        List<String> before = Arrays.asList(B, C, A);
        for (String id : before) c.toggle(id);
        c.openPreview();
        RowDrag cancelled = new RowDrag(0, hit -> hit, to -> c.move(B, to));
        cancelled.cancel();
        cancelled.drop(2);
        check(!c.move(B, -1) && !c.move(B, 3) && !c.move("missing", 1) && !c.move(C, 1)
                && c.draftUndo() == null && c.selected.equals(before), "adds and ineffective moves stay quiet");
        for (String id : before) for (int to = 0; to < before.size(); to++) {
            int from = before.indexOf(id);
            if (from == to) continue;
            List<String> after = new ArrayList<>(before);
            after.add(to, after.remove(from));
            if (to > from) new RowDrag(from, hit -> hit, dest -> c.move(id, dest)).drop(to);
            else check(c.move(id, to), "move button");
            Coach.DraftUndo undo = offered(c, "Order changed");
            check(c.rows().equals(after) && !c.move(id, to) && c.draftUndo() == undo, "effective move only");
            check(c.undoDraft(undo) && c.preview && c.rows().equals(before) && c.draftUndo() == null
                    && !c.undoDraft(undo), "Undo restores exact order once");
        }
    }

    private static void draftUndoLifetime(Path file) {
        Coach c = launch(file);
        c.restoreDraft("all", LIBRARY, "Draft", true);
        c.move(A, 2);
        Coach.DraftUndo first = offered(c, "Order changed");
        c.move(A, 0);
        c.move(A, 2);
        Coach.DraftUndo latest = offered(c, "Order changed");
        c.expireDraftUndo(first);
        check(!c.undoDraft(first) && c.draftUndo() == latest && c.rows().equals(Arrays.asList(B, C, A)),
                "same order cannot revive an old tap or timeout");
        c.deselect(C);
        Coach.DraftUndo remove = offered(c, "Exercise removed");
        check(!c.undoDraft(latest) && c.undoDraft(remove) && c.rows().equals(Arrays.asList(B, C, A))
                && !c.undoDraft(latest), "only undo the last edit, never a stack");
        c.move(A, 0);
        Coach.DraftUndo expired = offered(c, "Order changed");
        c.expireDraftUndo(expired);
        check(c.draftUndo() == null && !c.undoDraft(expired) && c.rows().equals(LIBRARY), "expiry or pause");

        c.back();
        c.toggle(A);
        Coach.DraftUndo old = offered(c, "Exercise removed");
        c.toggle(A);
        check(!c.undoDraft(old) && c.draftUndo() == null && c.selected.equals(Arrays.asList(B, C, A)),
                "addition supersedes removal");
        c.toggle(B);
        old = offered(c, "Exercise removed");
        c.filter(BACK);
        check(!c.undoDraft(old) && c.draftUndo() == null, "filter change ends Undo");
        c.toggle(C);
        old = offered(c, "Exercise removed");
        c.toggle(B);
        check(c.draftUndo() == old && c.undoDraft(old), "hidden checkbox cannot replace Undo");
        c.toggle(A);
        old = offered(c, "Exercise removed");
        c.openPreview();
        check(!c.undoDraft(old) && c.draftUndo() == null, "opening Preview ends Library Undo");
        c.restoreDraft("all", Arrays.asList(C, A), "Draft", true);
        c.move(C, 1);
        old = offered(c, "Order changed");
        c.back();
        c.openPreview();
        check(!c.undoDraft(old) && c.draftUndo() == null, "leaving Preview ends Undo");
        c.move(C, 0);
        old = offered(c, "Order changed");
        c.beginNaming();
        c.cancelNaming();
        check(!c.undoDraft(old) && c.draftUndo() == null, "naming permanently dismisses Undo");
        c.move(C, 1);
        old = offered(c, "Order changed");
        c.show(WORKOUTS);
        c.show(LIBRARY_TAB);
        c.openPreview();
        check(!c.undoDraft(old) && c.draftUndo() == null, "tab navigation ends Undo");
        c.deselect(A);
        old = offered(c, "Exercise removed");
        c.restoreDraft("all", c.selected, "Replacement", true);
        check(!c.undoDraft(old) && c.draftUndo() == null && c.name.equals("Replacement"), "same IDs, new draft");
        c.restoreAside(Arrays.asList(A, B), "Other");
        c.deselect(C);
        old = offered(c, "Exercise removed");
        check(c.returnToDraft() && !c.undoDraft(old) && c.selected.equals(Arrays.asList(A, B))
                && c.name.equals("Other"), "last removal cannot overwrite a draft swap");
        c.move(A, 1);
        old = offered(c, "Order changed");
        check(c.save() == SAVED && !c.undoDraft(old) && c.draftUndo() == null && c.feedback() == null
                && c.selected.isEmpty() && launch(file).workouts.get(0).ids.equals(Arrays.asList(B, A)),
                "explicit Save keeps the edited order and ends Undo");
    }

    private static void restoreAndSave(Path file) throws Exception {
        Coach c = launch(file);
        c.toggle(A);
        c.openPreview();
        c.name = "Prior";
        check(c.save() == SAVED, "seed");
        byte[] prior = Files.readAllBytes(file);
        c.show(LIBRARY_TAB);
        c.filter(BACK);
        c.toggle(A);
        c.toggle(C);
        c.filter(CHEST);
        c.toggle(B);
        c.openPreview();
        c.move(B, 0);
        c.beginNaming();
        c.name = "  Morning  ";
        c.cancelNaming();
        Coach restored = launch(file);
        restored.restoreDraft(c.region.key, c.selected, c.name, c.preview);
        List<String> expected = Arrays.asList(B, A, C);
        check(restored.preview && restored.region == CHEST && restored.rows().equals(expected)
                && restored.name.equals("  Morning  ") && !restored.naming, "restore draft on recreation");
        c = restored;
        c.beginNaming();
        c.name = " ";
        check(c.save() == NAME_REQUIRED && c.preview && c.naming, "reject blank name");
        c.name = "  Morning  ";
        c.deselect(B);
        check(!c.move(C, 0), "no edits behind name dialog");
        Path blocked = Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.save() == STORAGE_ERROR && Arrays.equals(prior, Files.readAllBytes(file)), "failed write leaves bytes intact");
        check(c.preview && c.naming && c.name.equals("  Morning  ") && c.rows().equals(expected), "failed save keeps order");
        Files.delete(blocked);
        check(c.save() == SAVED && !c.preview && !c.naming && !c.canUseSelection() && c.tab == WORKOUTS, "retry consumes draft");
        c = launch(file);
        c.show(WORKOUTS);
        check(c.workouts.size() == 2, "one successful retry");
        c.open(0);
        check(c.rows().equals(expected) && c.opened.name.equals("Morning"), "preview order persists across reload");
        check(c.back() && c.opened == null, "Back to saved list");
        c.open(1);
        check(c.rows().equals(Collections.singletonList(A)), "prior workout intact");
        Coach missing = new Coach(Collections.emptyList(), id -> null, new WorkoutStore(file));
        missing.restoreDraft("invalid", expected, "", true);
        check(!missing.preview && !missing.available() && missing.region == ALL, "no empty preview on restore");
        missing.show(WORKOUTS);
        missing.open(0);
        check(missing.rows().equals(expected), "unavailable library keeps workouts readable");
        Coach partial = launch(file);
        partial.restoreDraft("back", Arrays.asList(B, "gone", B, C), "", false);
        check(partial.selected.equals(Arrays.asList(B, C)) && partial.rows().equals(Arrays.asList(A, C)),
                "drop stale and duplicate IDs but keep hidden selections");
    }

    private static void corrupt(Path file) throws Exception {
        Coach c = launch(file);
        c.toggle(A);
        c.openPreview();
        c.name = "Original";
        check(c.save() == SAVED, "seed storage");
        byte[] original = Files.readAllBytes(file);
        for (int length = 0; length <= original.length; length++) {
            byte[] bytes = Arrays.copyOf(original, length);
            if (length == original.length) bytes[length / 2] ^= 1;
            Files.write(file, original);
            Coach live = launch(file);
            Files.write(file, bytes);
            check(launch(file).unreadable, "corruption visible at open");
            live.toggle(B);
            live.openPreview();
            live.name = "Do not replace";
            check(live.save() == STORAGE_ERROR && live.unreadable, "recheck before writing");
            check(Arrays.equals(bytes, Files.readAllBytes(file)), "preserve every damaged file");
        }
    }

    private static void emptySnapshot(Path file) throws Exception {
        new WorkoutStore(file).write(Collections.emptyList());
        Coach c = launch(file);
        check(!c.unreadable && c.workouts.isEmpty(), "last deletion must reload as a readable empty list");
        c.toggle(A);
        c.openPreview();
        c.name = "Start over";
        check(c.save() == SAVED && launch(file).workouts.size() == 1, "save again after last deletion");
    }

    private static void expandInline(Path file) throws Exception {
        new WorkoutStore(file).write(Arrays.asList(new Workout("Same", LIBRARY),
                new Workout("Same", Collections.singletonList(C))));
        Coach c = launch(file);
        c.show(WORKOUTS);
        c.open(0);
        c.open(1);
        check(c.opened == c.workouts.get(1) && c.rows().equals(Collections.singletonList(C)),
                "only the second namesake is open");
        c.open(1);
        check(c.opened == null && !c.back(), "tap an expanded header again to collapse it");
    }

    private static void previewRequired(Path file) {
        Coach c = launch(file);
        c.toggle(B);
        c.name = "No shortcut";
        c.beginNaming();
        check(!c.naming, "naming must only open inside Preview");
        check(c.save() == EMPTY && !Files.exists(file), "no save while browsing");
        c.openPreview();
        c.back();
        check(c.save() == EMPTY && c.selected.equals(Collections.singletonList(B))
                && !Files.exists(file), "closing preview disables save and keeps draft");
        c.toggle(B);
        check(!c.canUseSelection(), "last toggle hides the selection actions");
    }

    private static void restoredRegions(Path file) {
        Coach c = launch(file);
        List<String> order = Arrays.asList(C, B, A);
        c.restoreDraft("back", order, "", false);
        check(c.region == BACK && c.rows().equals(Arrays.asList(A, C)) && c.count(BACK) == 2,
                "restored region includes every row in library order");
        for (Coach.Region region : Coach.Region.values()) {
            c.filter(region);
            check(c.rows().size() == c.count(region) && c.count(ALL) == LIBRARY.size(), "full counts for " + region);
            check(c.selected.equals(order) && c.canUseSelection(), "keep draft even in empty regions");
        }
        c.restoreDraft("legs", order, "", true);
        check(c.preview && c.rows().equals(order), "restore preview with only hidden choices");
        check(c.back() && c.region == LEGS && c.rows().isEmpty() && c.available(), "Back to empty region");
        c.restoreDraft("unknown", order, "", false);
        check(c.region == ALL && c.rows().equals(LIBRARY) && c.selected.equals(order), "unknown region restores All");
    }

    private static void equipmentLabels(Path file) {
        check(Coach.Equipment.summary("Two dumbbells").equals("Two dumbbells"), "keep concise descriptions");
        check(Coach.Equipment.summary("Low cable machine with two-ended rope attachment").equals("Cable"),
                "compact long attachment description");
        String smith = Coach.Equipment.summary("Smith machine and incline bench");
        check(smith.contains("Bench") && smith.contains("Smith"), "keep both items in a combination");
        check(!smith.contains("Machine"), "omit redundant machine label");
        String unfamiliar = "Unrecognized training equipment";
        check(Coach.Equipment.summary(unfamiliar).equals(unfamiliar), "unknown descriptions remain readable");
        check(Coach.Equipment.summary("BARBELL with adjustable plates").equals("Barbell"), "case-independent label");
    }

    private static void regionPreview(Path file) {
        Coach c = launch(file);
        c.filter(BACK);
        c.toggle(C);
        c.toggle(A);
        c.filter(CHEST);
        c.toggle(B);
        c.filter(BACK);
        c.openPreview();
        check(c.rows().equals(Arrays.asList(C, A, B)), "preview keeps tap order across regions");
        check(c.move(B, 0), "move hidden choice");
        c.deselect(C);
        Coach restored = launch(file);
        restored.restoreDraft(c.region.key, c.selected, "Edited", c.preview);
        List<String> order = Arrays.asList(B, A);
        check(restored.preview && restored.rows().equals(order), "restore reordered preview across regions");
        check(restored.back() && restored.region == BACK && restored.rows().equals(Arrays.asList(A, C))
                && restored.selected.equals(order) && !Files.exists(file), "Back restores full region without saving");
        restored.openPreview();
        restored.beginNaming();
        check(restored.save() == SAVED, "save preview");
        c = launch(file);
        c.filter(LEGS);
        c.show(WORKOUTS);
        c.open(0);
        check(c.rows().equals(order), "saved order after reopen");
        check(c.copyToPreview(new SavedRows(c).at(0)) == Coach.Change.APPLIED, "copy hidden exercises");
        c.deselect(A);
        c.deselect(B);
        check(c.browsing() && !c.canUseSelection() && c.region == LEGS && c.rows().isEmpty(),
                "last removal returns to empty region without footer");
        c.show(WORKOUTS);
        c.open(0);
        check(c.rows().equals(order), "editing copy leaves original unchanged");
    }

    private static void protectFilteredDraft(Path file) throws Exception {
        new WorkoutStore(file).write(Collections.singletonList(new Workout("Incoming", Arrays.asList(A, C))));
        byte[] before = Files.readAllBytes(file);
        Coach c = new Coach(LIBRARY, id -> id.equals(B) ? "chest" : id.equals(A) ? "back" : "legs",
                new WorkoutStore(file));
        c.filter(CHEST);
        c.toggle(B);
        c.filter(BACK);
        c.toggle(A);
        c.filter(LEGS);
        check(c.rows().equals(Collections.singletonList(C)) && c.selected.equals(Arrays.asList(B, A)),
                "both selections are hidden");
        c.show(WORKOUTS);
        check(c.copyToPreview(new SavedRows(c).at(0)) == Coach.Change.NEEDS_CHOICE && c.pendingPreview() != null,
                "hidden selections still require a choice");
        check(c.tab == WORKOUTS && !c.preview && c.selected.equals(Arrays.asList(B, A)) && c.name.isEmpty(),
                "Back to preview overwrote a filtered Library selection before any choice");
        check(Arrays.equals(before, Files.readAllBytes(file)), "request must not save");
    }

    interface Case { void run(Path file) throws Exception; }

    public static void main(String[] args) throws Exception {
        Case[] cases = {CoachTest::start, CoachTest::draft, CoachTest::roundTrip,
                CoachTest::writeFailure, CoachTest::corrupt, CoachTest::regions, CoachTest::filteredDraft,
                CoachTest::namingGuards, CoachTest::preview, CoachTest::moves, CoachTest::restoreAndSave,
                CoachTest::emptySnapshot, CoachTest::expandInline, CoachTest::previewRequired,
                CoachTest::restoredRegions, CoachTest::equipmentLabels, CoachTest::regionPreview,
                CoachTest::protectFilteredDraft, CoachTest::undoRemovals, CoachTest::undoLast,
                CoachTest::undoMoves, CoachTest::draftUndoLifetime, CoachTest::reverseDrag, CoachTest::liveSlots};
        int failed = 0;
        for (int i = 0; i < cases.length; i++) {
            try {
                cases[i].run(Paths.get(args[0], "workouts-" + i));
            } catch (AssertionError error) {
                failed++;
                System.err.println("Case " + (i + 1) + " failed: " + error.getMessage());
            }
        }
        System.out.println((cases.length - failed) + " passed, " + failed + " failed, " + cases.length + " total");
        if (failed > 0) throw new AssertionError("Coach flow");
    }
}
