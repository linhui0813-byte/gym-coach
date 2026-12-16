package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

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
        return new Coach(LIBRARY, new WorkoutStore(file));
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
        Coach missing = new Coach(Collections.emptyList(), new WorkoutStore(file));
        check(missing.rows().isEmpty() && missing.save() == EMPTY, "empty library");
    }

    private static void draft(Path file) {
        Coach c = launch(file);
        c.toggle(B);
        c.toggle(A);
        c.toggle(B);
        c.toggle(B);
        check(c.selected.equals(Arrays.asList(A, B)), "reselect at end");
        c.beginNaming();
        c.name = " \t\n\u00a0\u3000";
        check(c.save() == NAME_REQUIRED && c.naming && !Files.exists(file), "blank name rejected");
        c.name = "Lunch";
        c.cancelNaming();
        c.show(WORKOUTS);
        c.show(LIBRARY_TAB);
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
        Coach missing = new Coach(Collections.singletonList(A), new WorkoutStore(file));
        missing.show(WORKOUTS);
        missing.open(0);
        check(missing.rows().equals(Arrays.asList(C, B, A)), "missing references keep their positions");
    }

    private static void writeFailure(Path file) throws Exception {
        Coach c = launch(file);
        c.toggle(C);
        c.beginNaming();
        c.name = "Later";
        Files.createDirectory(file.resolveSibling(file.getFileName() + ".new"));
        check(c.save() == STORAGE_ERROR && !Files.exists(file), "failed write is not a save");
        check(c.tab == LIBRARY_TAB && c.naming && c.name.equals("Later")
                && c.selected.equals(Collections.singletonList(C)), "failed write keeps draft");
        Files.delete(file.resolveSibling(file.getFileName() + ".new"));
        check(c.save() == SAVED && launch(file).workouts.size() == 1, "retry once");
    }

    private static void corrupt(Path file) throws Exception {
        Coach c = launch(file);
        c.toggle(A);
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
            live.name = "Do not replace";
            check(live.save() == STORAGE_ERROR && live.unreadable, "recheck before writing");
            check(Arrays.equals(bytes, Files.readAllBytes(file)), "preserve every damaged file");
        }
    }

    interface Case { void run(Path file) throws Exception; }

    public static void main(String[] args) throws Exception {
        Case[] cases = {CoachTest::start, CoachTest::draft, CoachTest::roundTrip,
                CoachTest::writeFailure, CoachTest::corrupt};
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
