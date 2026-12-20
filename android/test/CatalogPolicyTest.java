package io.github.linhui0813byte.gymcoach;

import java.nio.file.*;
import java.time.*;
import java.util.concurrent.*;

final class CatalogPolicyTest {
    private static final long MON = Instant.parse("2026-12-14T08:00:00Z").toEpochMilli();
    private static final long MIN = 60000, DAY = 1440 * MIN;
    private static void check(boolean ok) { if (!ok) throw new AssertionError(); }
    private static void event(Path file, long now, boolean online, boolean shouldRun, boolean success) throws Exception {
        // A brand new instance reads the persisted file at every foreground event.
        CatalogPolicy policy = new CatalogPolicy(file);
        boolean began = policy.begin(now,online);
        check(began == shouldRun);
        if (began) {
            check(!new CatalogPolicy(file).begin(now,true));
            policy.finish(now,success);
        }
    }
    public static void main(String[] args) throws Exception {
        Path dir=Paths.get(args[0]);
        Path a=dir.resolve("success"), b=dir.resolve("retry"), c=dir.resolve("offline");
        event(a,MON,true,true,true);
        event(a,MON+600*MIN,true,false,false);
        event(a,MON+DAY-MIN,true,false,false);
        event(a,MON+DAY-1,true,false,false);
        event(a,MON+DAY,true,true,true);
        event(a,MON+2*DAY+1,true,true,true);
        event(b,MON,true,true,false);
        event(b,MON+15*MIN,true,false,false);
        event(b,MON+30*MIN-1,true,false,false);
        event(b,MON+30*MIN,true,true,true);
        event(b,MON+30*MIN+DAY-1,true,false,false);
        event(b,MON+30*MIN+DAY,true,true,false);
        for (int i=2;i<=8;i++) {
            event(b,MON+DAY+i*30*MIN-1,true,false,false);
            event(b,MON+DAY+i*30*MIN,true,true,false);
        }
        event(c,MON,false,false,false);
        check(!Files.exists(c));
        event(c,MON+5*MIN,true,true,true);
        byte[] deadline=Files.readAllBytes(c);
        event(c,MON+10*MIN,false,false,false);
        event(c,MON+5*MIN+DAY,false,false,false);
        check(java.util.Arrays.equals(deadline,Files.readAllBytes(c)));
        event(c,MON+5*MIN+DAY+1,true,true,true);
        Path race=dir.resolve("concurrent");
        ExecutorService pool=Executors.newFixedThreadPool(8);
        try {
            CatalogPolicy[] events=new CatalogPolicy[32];
            java.util.List<Future<Boolean>> results=new java.util.ArrayList<>();
            for (int i=0;i<events.length;i++) {
                CatalogPolicy p=events[i]=new CatalogPolicy(race);
                results.add(pool.submit(() -> p.begin(MON,true)));
            }
            int winners=0;
            for (Future<Boolean> f:results) if (f.get()) winners++;
            check(winners==1);
            for (int i=0;i<events.length;i++) if (results.get(i).get()) events[i].finish(MON+5000,true);
            event(race,MON+DAY+4999,true,false,false);
            event(race,MON+DAY+5000,true,true,true);
        } finally {pool.shutdownNow();}
        System.out.println("A/B/C: rolling 24h, repeated 30m, offline, +/-1ms, completion time, restart, 32 overlapping opens passed");
    }
}
