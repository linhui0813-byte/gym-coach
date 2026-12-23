package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

/** Exercise the projected snapshots on the host, with disposable test signatures. */
final class HammerRowTest {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]), cache = root.resolve("cache");
        String id = args[1], paired = args[2], press = args[3];
        ResourceManifest old = verify(sign(Files.readString(root.resolve("before"))));
        ResourceManifest next = verify(sign(Files.readString(root.resolve("after"))));
        ResourceStore.Job job = new ResourceStore.Job();
        ResourceStore store = new ResourceStore(cache, keys.getPublic());
        Path fresh = Files.createDirectory(root.resolve("fresh"));
        ResourceStore empty = new ResourceStore(fresh, keys.getPublic());
        CatalogSync initial = new CatalogSync(fresh, empty, () -> 1L);
        ResourceStore.Plan offer = initial.foreground(true, old, () -> next, a -> {
            throw new AssertionError("downloaded without opt-in");
        }, job);
        check(offer.needsSetup() && empty.current() == null && empty.offered(old).identity.equals(next.identity),
                "first setup bypassed");
        store.apply(store.plan(old, job), a -> Files.newInputStream(
                root.resolve("content/illustration-assets").resolve(a.path)), job);

        Path saved = root.resolve("saved"), drafts = root.resolve("drafts");
        List<String> order = List.of(paired, press), aside = List.of(press, paired);
        WorkoutStore workouts = new WorkoutStore(saved);
        workouts.write(List.of(new Workout("Saved", order)));
        Coach coach = new Coach(old.entries.keySet(), key -> old.entries.get(key).group, workouts);
        coach.restoreDraft("back", order, "Current", true);
        coach.restoreAside(aside, "Aside");
        new DraftStore(drafts).save(coach, coach.name);
        byte[] before = Files.readAllBytes(saved), pending = Files.readAllBytes(drafts);

        ResourceStore.Plan delta = store.plan(next, job);
        check(!delta.needsSetup() && delta.missing.size() == 1 && delta.missing.get(0).id.equals(id)
                && delta.reused() == 98, "wrong delta");
        CatalogSync sync = new CatalogSync(cache, store, () -> 1L);
        rejects(() -> sync.refresh(true, old, () -> next, a -> new ByteArrayInputStream(new byte[a.size]), job));
        ResourceStore retry = new ResourceStore(cache, keys.getPublic());
        check(retry.current().identity.equals(old.identity) && retry.plan(old, job).unchanged(), "lost old cache");
        check(Arrays.equals(before, Files.readAllBytes(saved)) && Arrays.equals(pending, Files.readAllBytes(drafts)),
                "failed update changed workouts");
        int[] reads = {0};
        new CatalogSync(cache, retry, () -> 2L).refresh(true, old, () -> next, a -> {
            reads[0]++;
            return Files.newInputStream(root.resolve("new.png"));
        }, job);

        ResourceStore cold = new ResourceStore(cache, keys.getPublic());
        ResourceManifest active = cold.current();
        check(reads[0] == 1 && active.identity.equals(next.identity) && cold.plan(active, job).unchanged(),
                "offline cache incomplete");
        check(Files.mismatch(cold.blob(active.entries.get(id)), root.resolve("new.png")) == -1, "wrong PNG");
        check(active.entries.get(press).name.equals("45-degree leg press"), "lost leg press correction");
        List<String> ids = active.exercises.stream().map(a -> a.id).toList();
        Coach reopened = new Coach(ids, key -> active.entries.get(key).group, new WorkoutStore(saved));
        new DraftStore(drafts).restore(reopened);
        check(reopened.preview && reopened.rows().equals(order) && reopened.back(), "lost preview");
        check(reopened.rows().containsAll(List.of(id, paired)) && reopened.region == Coach.Region.BACK
                && reopened.rows().size() == 98 && reopened.count(Coach.Region.ALL) == 99, "wrong library");
        check(reopened.selected.equals(order) && reopened.aside().ids.equals(aside)
                && reopened.workouts.get(0).ids.equals(order) && Arrays.equals(before, Files.readAllBytes(saved))
                && Arrays.equals(pending, Files.readAllBytes(drafts)), "saved data changed");
    }
}
