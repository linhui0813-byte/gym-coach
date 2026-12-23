package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

/** Host-only round trip of the actual v1 projection with ephemeral test keys. */
final class LegPressTest {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]), cache = root.resolve("cache");
        String id = args[1];
        ResourceManifest old = verify(sign(Files.readString(root.resolve("previous"))));
        ResourceManifest next = verify(sign(Files.readString(root.resolve("next"))));
        ResourceStore store = new ResourceStore(cache, keys.getPublic());
        ResourceStore.Job job = new ResourceStore.Job();
        store.apply(store.plan(old, job), a -> Files.newInputStream(
                root.resolve("content/illustration-assets").resolve(a.path)), job);

        Path saved = root.resolve("saved"), drafts = root.resolve("drafts");
        String other = old.exercises.get(0).id;
        List<String> order = List.of(other, id), aside = List.of(id, other);
        WorkoutStore workouts = new WorkoutStore(saved);
        workouts.write(List.of(new Workout("Saved", order)));
        Coach coach = new Coach(old.entries.keySet(), key -> "legs", workouts);
        coach.restoreDraft("legs", order, "Current", true);
        coach.restoreAside(aside, "Aside");
        new DraftStore(drafts).save(coach, coach.name);
        byte[] before = Files.readAllBytes(saved), pending = Files.readAllBytes(drafts);

        ResourceStore.Plan delta = store.plan(next, job);
        check(delta.missing.size() == 1 && delta.missing.get(0).id.equals(id)
                && delta.reused() == old.entries.size() - 1, "wrong replacement set");
        rejects(() -> store.apply(delta, a -> InputStream.nullInputStream(), job));
        check(store.current().version == 1, "partial activation");
        int[] reads = {0};
        store.apply(store.plan(next, job), a -> {
            reads[0]++;
            return Files.newInputStream(root.resolve("replacement.png"));
        }, job);
        ResourceStore cold = new ResourceStore(cache, keys.getPublic());
        ResourceManifest active = cold.current();
        check(reads[0] == 1 && active.version == 2 && cold.plan(active, job).unchanged(), "offline cache");
        check(active.exercises.stream().filter(a -> id.equals(a.id)).count() == 1
                && active.exercises.get(0).name.equals("45-degree leg press"), "stale display");
        check(Files.mismatch(cold.blob(active.entries.get(id)), root.resolve("replacement.png")) == -1
                && !Files.exists(cold.blob(old.entries.get(id))), "stale image");
        Coach reopened = new Coach(active.entries.keySet(), key -> "legs", new WorkoutStore(saved));
        new DraftStore(drafts).restore(reopened);
        check(reopened.selected.equals(order) && reopened.aside().ids.equals(aside)
                && Arrays.equals(pending, Files.readAllBytes(drafts))
                && Arrays.equals(before, Files.readAllBytes(saved)), "private data changed");
    }
}
