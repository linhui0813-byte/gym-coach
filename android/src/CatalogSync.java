package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.Path;
import java.security.*;
import java.util.function.LongSupplier;

/** A single foreground event, never a timer. The app's installer is not involved. */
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
        job.check();
        if (!policy.begin(clock.getAsLong(),online)) return null;
        boolean success=false;
        try {
            ResourceManifest next=feed.fetch();
            seed.checkVersion(next);
            job.check();
            ResourceStore.Plan plan=store.plan(next,job);
            // Initial bulk setup is opt-in. Once set up, deltas apply without a dialog.
            if (store.current()!=null || plan.bytes==0) store.apply(plan,source,job);
            else store.remember(next);
            success=true;
            return plan;
        } finally {
            policy.finish(clock.getAsLong(),success);
        }
    }
}
