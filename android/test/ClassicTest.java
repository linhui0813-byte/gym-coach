package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.List;

import static io.github.linhui0813byte.gymcoach.Coach.Change.*;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;

public final class ClassicTest {
    private static final List<String> IDS = Arrays.asList("a", "b", "c", "d", "e", "f", "g");
    private static final Workout LONG = new Workout("Day", IDS);
    private static final Workout SHORT = new Workout("Day", Arrays.asList("c"));

    private static void check(boolean result, String why) {
        if (!result) throw new AssertionError(why);
    }

    private static Coach start(Path path) throws Exception {
        WorkoutStore store = new WorkoutStore(path);
        store.write(Arrays.asList(LONG, SHORT));
        Coach c = new Coach(IDS, id -> id.equals("c") ? "back" : "legs", store);
        c.show(WORKOUTS);
        c.open(0);
        return c;
    }

    private static void staleExpansion(Path path) throws Exception {
        Coach c = start(path);
        SavedRows.Row old = new SavedRows(c).at(0);
        c.open(1);
        check(c.copyToPreview(old) == IGNORED, "a delayed tap cannot open a different day");
        c.open(0);
        check(c.copyToPreview(old) == IGNORED && c.selected.isEmpty() && !c.preview,
                "returning to the same day must not revive an obsolete Open in preview action");
        check(c.moveSaved(old, 1) == IGNORED && !c.requestDelete(old), "old edits must also expire");
    }

    private static void pinned(Path path) throws Exception {
        Coach c = start(path);
        SavedRows rows = new SavedRows(c);
        check(rows.pinned().workout == c.opened && rows.size() == 9 && rows.at(7).exerciseIndex == 6,
                "all seven children precede the second header, with a separate pin");
        c.open(1);
        SavedRows.Row pin = new SavedRows(c).pinned();
        check(pin.workout == c.workouts.get(1) && pin.isHeader(), "pin follows the second namesake");
        check(c.toggleEdit() && c.editing() && c.rows().equals(SHORT.ids) && new SavedRows(c).pinned() == null,
                "Edit hides the pin and retains movements");
        check(c.copyToPreview(pin) == IGNORED, "no queued open in edit mode");
        c.open(0);
        check(c.moveSaved(new SavedRows(c).at(7), 0) == APPLIED, "edit the last movement");
        check(c.back() && !c.editing() && c.opened == c.workouts.get(0), "Back leaves Edit first");
        SavedRows.Row active = new SavedRows(c).pinned();
        check(c.copyToPreview(active) == APPLIED && c.preview && c.selected.get(0).equals("g"),
                "pin uses the new saved order");
        c.show(WORKOUTS);
        check(new SavedRows(c).pinned() == null, "no pin after navigation");
        c.open(1);
        check(c.copyToPreview(new SavedRows(c).pinned()) == NEEDS_CHOICE && c.back()
                && c.selected.equals(active.workout.ids) && c.aside() == null, "cancel preserves the active draft");
        check(c.copyToPreview(new SavedRows(c).pinned()) == NEEDS_CHOICE
                && c.pendingPreview().choose(Coach.PreviewChoice.COPY) == APPLIED, "open the shorter copy");
        byte[] before = Files.readAllBytes(path);
        check(c.deselect("c") && c.browsing() && c.undoDraft(c.draftUndo()) && c.preview
                && c.selected.equals(SHORT.ids) && c.aside().ids.equals(active.workout.ids)
                && Arrays.equals(before, Files.readAllBytes(path)), "undo last removal without editing either source");
    }

    private static void rename(Path path) throws Exception {
        Coach c = start(path);
        c.restoreDraft("legs", Arrays.asList("g", "b"), "Draft", false);
        c.restoreAside(Arrays.asList("c"), "Other");
        check(c.rename(new SavedRows(c).at(0), "No") == IGNORED, "rename requires Edit");
        c.toggleEdit();
        SavedRows rows = new SavedRows(c);
        byte[] original = Files.readAllBytes(path);
        check(c.rename(rows.at(1), "No") == IGNORED, "never rename a movement");
        for (String invalid : Arrays.asList(null, "", "  ", String.join("", java.util.Collections.nCopies(81, "z")))) {
            check(c.rename(rows.at(0), invalid) == NAME_REQUIRED && Arrays.equals(original, Files.readAllBytes(path)),
                    "reject empty and oversized names without writing");
        }
        check(c.rename(rows.at(0), " Day ") == IGNORED && c.feedback() == null, "trimmed no-op");
        check(c.rename(rows.at(0), "  Pull ") == APPLIED, "rename the expanded namesake");
        List<Workout> stored = new WorkoutStore(path).read();
        check(WorkoutStore.sameContents(stored, Arrays.asList(new Workout("Pull", IDS), SHORT))
                && c.opened == c.workouts.get(0) && c.opened.name.equals("Pull"), "round-trip only the changed name");
        check(c.selected.equals(Arrays.asList("g", "b")) && c.name.equals("Draft")
                && c.aside().ids.equals(SHORT.ids) && c.aside().name.equals("Other"), "rename leaves both drafts intact");
        check(c.rename(rows.at(0), "Late") == IGNORED && c.applyFeedback(c.feedback()) == APPLIED
                && Arrays.equals(original, Files.readAllBytes(path)), "undo restores the original bytes");
        SavedRows.Row other = new SavedRows(c).at(8);
        Path blocked = Files.createDirectory(path.resolveSibling(path.getFileName() + ".new"));
        check(c.rename(other, "New") == STORAGE_ERROR && c.workouts.get(1).name.equals("Day")
                && Arrays.equals(original, Files.readAllBytes(path)), "failed write changes neither snapshot");
        Files.delete(blocked);
        check(c.applyFeedback(c.feedback()) == APPLIED && c.opened == c.workouts.get(0)
                && new WorkoutStore(path).read().get(1).name.equals("New"), "retry updates only the intended sibling");
        SavedRows.Row late = new SavedRows(c).at(0);
        new WorkoutStore(path).write(Arrays.asList(SHORT, LONG));
        check(c.rename(late, "Late") == STALE && c.opened == null
                && WorkoutStore.sameContents(new WorkoutStore(path).read(), Arrays.asList(SHORT, LONG)),
                "never overwrite an externally changed order");
    }

    private static void editLifetime(Path path) throws Exception {
        WorkoutStore store = new WorkoutStore(path);
        Workout offline = new Workout("Archived", Arrays.asList("g", "retired:1:1", "a"));
        store.write(Arrays.asList(offline, SHORT));
        Coach c = new Coach(IDS, id -> "legs", store);
        c.show(WORKOUTS);
        c.open(0);
        check(c.copyToPreview(new SavedRows(c).pinned()) == UNAVAILABLE, "never open a partial copy");
        c.toggleEdit();
        SavedRows old = new SavedRows(c);
        c.toggleEdit();
        c.toggleEdit();
        check(c.rename(old.at(0), "Late") == IGNORED && c.moveSaved(old.at(1), 2) == IGNORED
                && !c.requestDelete(old.at(0)), "re-entering Edit cannot revive queued changes");
        String limit = String.join("", java.util.Collections.nCopies(Workout.MAX_NAME, "W"));
        check(c.rename(new SavedRows(c).at(0), limit) == APPLIED && c.opened.ids.equals(offline.ids)
                && store.read().get(0).name.equals(limit), "a full-length name preserves retired IDs");
        c.toggleEdit();
        SavedRows.Row changed = new SavedRows(c).pinned();
        check(changed.workout.name.equals(limit) && c.applyFeedback(c.feedback()) == APPLIED
                && c.copyToPreview(changed) == IGNORED, "Undo in browsing mode invalidates its pin");
        check(WorkoutStore.sameContents(store.read(), Arrays.asList(offline, SHORT)),
                "undo restores exact names, IDs and order even offline");
    }

    private static void library(Path path) throws Exception {
        Coach c = new Coach(IDS, id -> id.equals("c") ? "back" : "legs", new WorkoutStore(path));
        check(c.browsing() && c.selected.isEmpty() && !c.canUseSelection(), "default unselected Library");
        c.toggle("g");
        c.filter(Coach.Region.BACK);
        java.util.ArrayList<String> seen = new java.util.ArrayList<>();
        c.inspect("c", seen::add);
        c.inspect("g", seen::add);
        check(seen.equals(SHORT.ids) && c.selected.equals(Arrays.asList("g")), "details neither toggle nor inspect stale rows");
        check(c.toggle("c") && c.canUseSelection(), "add across groups");
        c.openPreview();
        check(c.rows().equals(Arrays.asList("g", "c")) && c.back() && c.region == Coach.Region.BACK,
                "preview and return to the same group");
    }

    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        staleExpansion(dir.resolve("switch"));
        pinned(dir.resolve("pin"));
        rename(dir.resolve("rename"));
        library(dir.resolve("inspect"));
        editLifetime(dir.resolve("lifetime-classic"));
        System.out.println("5 Classic navigation, selection and persistence cases passed");
    }
}
