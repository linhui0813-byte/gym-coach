package io.github.linhui0813byte.gymcoach;
import java.util.*;
import java.nio.file.*;

public class DraftTest {
    public static void main(String[] args) throws Exception {
        Path dir = Paths.get(args[0]);
        String a = "session:1:1", b = "retired:1:1", c = "session:1:2";
        List<String> order = Arrays.asList(a,b,c);
        WorkoutStore store = new WorkoutStore(dir.resolve("old.bin"));
        store.write(Collections.singletonList(new Workout("History",order)));
        Coach current = new Coach(Arrays.asList(a,c), id -> null,store);
        current.restoreDraft("all",order,"  Unfinished ",true);
        current.restoreAside(Arrays.asList(b,c),"Other");
        if (!current.selected.equals(order) || !current.aside().ids.equals(Arrays.asList(b,c)))
            throw new AssertionError("retired IDs dropped from draft");
        if (current.save()!=Coach.Result.EMPTY) throw new AssertionError("should surface unavailable");
        DraftStore drafts = new DraftStore(dir.resolve("drafts.bin"));
        drafts.save(current,current.name);
        Coach cold = new Coach(Arrays.asList(a,c),id -> null,store);
        drafts.restore(cold);
        if (!cold.selected.equals(order) || !cold.name.equals("  Unfinished ") || !cold.preview
                || !cold.aside().name.equals("Other") || !cold.aside().ids.equals(Arrays.asList(b,c)))
            throw new AssertionError("cold start lost draft contents");
        drafts.save(new Coach(order, id -> null, store), "");
        if (Files.exists(dir.resolve("drafts.bin"))) throw new AssertionError("stale draft not discarded");
        current.show(Coach.Tab.WORKOUTS); current.open(0);
        if (!current.rows().equals(order) || !current.opened.name.equals("History")) throw new AssertionError("lost history");
        System.out.println("Retired references preserved in both drafts and saved workout");
    }
}
