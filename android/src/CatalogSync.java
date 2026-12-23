package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.Path;
import java.security.*;
import java.util.function.LongSupplier;

/** A foreground event or explicit refresh, never a timer. The app's installer is not involved. */
final class CatalogSync {
    interface Feed { ResourceManifest fetch() throws IOException, GeneralSecurityException; }
    private final CatalogPolicy policy;
    private final ResourceStore store;
    private final LongSupplier clock;
    CatalogSync(Path dir, ResourceStore store, LongSupplier clock) {
        policy=new CatalogPolicy(dir.resolve("catalog-deadline"));
        this.store=store;
        this.clock=clock;
    }

    ResourceStore.Plan foreground(boolean online, ResourceManifest seed, Feed feed,
                                  ResourceStore.Source source, ResourceStore.Job job)
            throws IOException, GeneralSecurityException {
        return check(false,online,seed,feed,source,job);
    }

    ResourceStore.Plan refresh(boolean online, ResourceManifest seed, Feed feed,
                               ResourceStore.Source source, ResourceStore.Job job)
            throws IOException, GeneralSecurityException {
        return check(true,online,seed,feed,source,job);
    }

    private ResourceStore.Plan check(boolean manual, boolean online, ResourceManifest seed, Feed feed,
                                     ResourceStore.Source source, ResourceStore.Job job)
            throws IOException, GeneralSecurityException {
        job.check();
        if (!policy.begin(clock.getAsLong(),online,manual)) return null;
        boolean success=false;
        try {
            ResourceManifest next=feed.fetch();
            seed.checkVersion(next);
            job.check();
            ResourceStore.Plan plan=store.plan(next,job);
            // Initial bulk setup is opt-in. Once set up, deltas apply without a dialog.
            job.check();
            if (plan.needsSetup()) store.remember(next);
            else store.apply(plan,source,job);
            success=true;
            return plan;
        } finally {
            policy.finish(clock.getAsLong(),success);
        }
    }
}
