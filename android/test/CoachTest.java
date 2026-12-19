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
        check(large.move("id-0", 0) && large.rows().equals(ids), "drag to first");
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

    private static Coach equipped(Path file) {
        return new Coach(LIBRARY, id -> id.equals(B) ? "chest" : "back",
                id -> id.equals(A) ? "Two independent dumbbells" : id.equals(B)
                        ? "Dumbbells and flat bench" : "Low cable pulley and rope attachment",
                new WorkoutStore(file));
    }

    private static void equipmentFilters(Path file) {
        Coach c = equipped(file);
        check(c.equipment == Coach.Equipment.ALL && c.rows().equals(LIBRARY), "all equipment by default");
        c.toggle(C);
        c.filter(Coach.Equipment.DUMBBELL);
        check(c.rows().equals(Arrays.asList(A, B)), "pairs and bench combinations in library order");
        c.toggle(B);
        c.filter(BACK);
        check(c.rows().equals(Collections.singletonList(A)) && c.count(BACK) == 2, "intersection, full counts");
        c.toggle(C);
        c.toggle(A);
        List<String> order = Arrays.asList(C, B, A);
        for (Coach.Region region : Coach.Region.values()) {
            for (Coach.Equipment equipment : c.equipmentOptions()) {
                c.filter(region);
                c.filter(equipment);
                check(c.selected.equals(order) && c.count(ALL) == 3, "filter preserves draft and counts");
            }
        }
        c.filter(CHEST);
        c.filter(Coach.Equipment.CABLE);
        check(c.rows().isEmpty() && c.available() && c.canUseSelection(), "empty intersection retains preview");
        c.filter(Coach.Equipment.ALL);
        check(c.rows().equals(Collections.singletonList(B)) && c.region == CHEST, "clear equipment only");
        c.filter(Coach.Equipment.BENCH);
        c.filter(ALL);
        check(c.rows().equals(Collections.singletonList(B)), "bench also matches combination");
        c.restoreDraft("back", "unknown", order, "", false);
        check(c.equipment == Coach.Equipment.ALL && c.rows().equals(Arrays.asList(A, C)), "invalid filter fallback");
        c.restoreDraft("chest", "SMITH", order, "", false);
        check(c.equipment == Coach.Equipment.ALL, "no longer available category falls back");
    }

    private static void equipmentLabels(Path file) {
        check(Coach.Equipment.summary("Two dumbbells").equals("Two dumbbells"), "keep concise descriptions");
        check(Coach.Equipment.summary("Low cable machine with two-ended rope attachment").equals("Cable"),
                "compact long attachment description");
        String smith = Coach.Equipment.summary("Smith machine and incline bench");
        check(smith.contains("Bench") && smith.contains("Smith"), "keep both items in a combination");
        String unfamiliar = "Unrecognized training equipment";
        check(Coach.Equipment.summary(unfamiliar).equals(unfamiliar), "unknown descriptions remain readable");
        Coach c = new Coach(LIBRARY, id -> "arms", id -> id.equals(B) ? unfamiliar : "BARBELL",
                new WorkoutStore(file));
        c.filter(Coach.Equipment.OTHER);
        check(c.rows().equals(Collections.singletonList(B)), "unknown equipment remains discoverable");
        c.filter(Coach.Equipment.BARBELL);
        check(c.rows().equals(Arrays.asList(A, C)), "case-independent matching");
    }

    private static void equipmentPreview(Path file) {
        Coach c = equipped(file);
        c.toggle(B);
        c.toggle(C);
        c.toggle(A);
        c.filter(BACK);
        c.filter(Coach.Equipment.CABLE);
        c.openPreview();
        c.filter(Coach.Equipment.ALL);
        check(c.move(A, 0), "move hidden choice");
        c.deselect(C);
        Coach restored = equipped(file);
        restored.restoreDraft(c.region.key, c.equipment.name(), c.selected, "Edited", c.preview);
        List<String> order = Arrays.asList(A, B);
        check(restored.preview && restored.rows().equals(order), "restore preview with only hidden choices");
        check(restored.back() && restored.rows().equals(Collections.singletonList(C))
                && restored.region == BACK && restored.equipment == Coach.Equipment.CABLE
                && !Files.exists(file), "back restores combined filters without saving");
        restored.openPreview();
        restored.beginNaming();
        check(restored.save() == SAVED, "save preview");
        c = equipped(file);
        c.filter(Coach.Equipment.CABLE);
        c.show(WORKOUTS);
        c.open(0);
        check(c.rows().equals(order), "saved order after reopen");
        check(c.copyToPreview(new SavedRows(c).at(0)) == Coach.Change.APPLIED, "copy hidden exercises");
        c.deselect(A);
        c.deselect(B);
        check(c.browsing() && !c.canUseSelection() && c.rows().equals(Collections.singletonList(C)),
                "last removal returns to filtered library without footer");
        c.show(WORKOUTS);
        c.open(0);
        check(c.rows().equals(order), "editing copy leaves original unchanged");
    }

    private static void protectFilteredDraft(Path file) throws Exception {
        new WorkoutStore(file).write(Collections.singletonList(new Workout("Incoming", Arrays.asList(A, C))));
        byte[] before = Files.readAllBytes(file);
        Coach c = equipped(file);
        c.filter(CHEST);
        c.toggle(B);
        c.filter(BACK);
        c.toggle(A);
        c.filter(Coach.Equipment.CABLE);
        check(c.rows().equals(Collections.singletonList(C)), "both selections are hidden");
        c.show(WORKOUTS);
        c.copyToPreview(new SavedRows(c).at(0));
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
                CoachTest::equipmentFilters, CoachTest::equipmentLabels, CoachTest::equipmentPreview,
                CoachTest::protectFilteredDraft};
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
