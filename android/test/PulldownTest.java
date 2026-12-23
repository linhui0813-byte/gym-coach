package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

final class PulldownTest {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]), cache = Files.createDirectory(root.resolve("cache"));
        String added = args[1];
        ResourceManifest old = verify(sign(Files.readString(root.resolve("previous"))));
        ResourceManifest next = verify(sign(Files.readString(root.resolve("next"))));
        ResourceStore store = new ResourceStore(cache, keys.getPublic());
        ResourceStore.Job job = new ResourceStore.Job();
        CatalogSync sync = new CatalogSync(cache, store, () -> 1000000000L);
        ResourceStore.Plan offer = sync.refresh(true, old, () -> old, asset -> {
            throw new AssertionError("setup downloaded before opt-in");
        }, job);
        check(offer.needsSetup() && store.current() == null, "setup activated early");
        store.apply(offer, asset -> Files.newInputStream(asset.group.equals("legs") ? root.resolve("corrected")
                : root.resolve("content/illustration-assets").resolve(asset.path)), job);

        Path saved = root.resolve("saved"), drafts = root.resolve("drafts");
        String unilateral = old.exercises.get(1).id, cable = old.exercises.get(2).id;
        List<String> order = List.of(cable, unilateral);
        WorkoutStore workouts = new WorkoutStore(saved);
        workouts.write(List.of(new Workout("Saved", order)));
        Coach coach = new Coach(old.entries.keySet(), key -> old.entries.get(key).group, workouts);
        coach.restoreDraft("back", order, "Current", true);
        coach.restoreAside(List.of(unilateral), "Aside");
        new DraftStore(drafts).save(coach, coach.name);
        byte[] before = Files.readAllBytes(saved), pending = Files.readAllBytes(drafts);

        rejects(() -> sync.refresh(true, old, () -> next, asset -> InputStream.nullInputStream(), job));
        ResourceStore cold = new ResourceStore(cache, keys.getPublic());
        check(cold.current().identity.equals(old.identity) && cold.plan(old, job).unchanged(), "lost offline library");
        ResourceStore.Plan result = sync.refresh(true, old, () -> next, asset -> {
            check(asset.id.equals(added), "fetched an existing image");
            return Files.newInputStream(root.resolve("added"));
        }, job);
        check(result.missing.size() == 1 && result.reused() == 3, "wrong delta");
        ResourceManifest active = new ResourceStore(cache, keys.getPublic()).current();
        check(active.identity.equals(next.identity) && cold.plan(active, job).unchanged(), "incomplete offline cache");
        Coach reopened = new Coach(active.exercises.stream().map(asset -> asset.id).toList(),
                key -> active.entries.get(key).group, new WorkoutStore(saved));
        check(reopened.rows().equals(List.of(old.exercises.get(0).id, unilateral, added, cable)), "All order");
        reopened.filter(Coach.Region.BACK);
        check(reopened.rows().equals(List.of(unilateral, added, cable)), "Back order");
        new DraftStore(drafts).restore(reopened);
        check(reopened.selected.equals(order) && reopened.aside().ids.equals(List.of(unilateral))
                && Arrays.equals(before, Files.readAllBytes(saved)) && Arrays.equals(pending, Files.readAllBytes(drafts)),
                "saved data changed");
    }
}
