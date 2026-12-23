package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

class CatalogSyncTest {
    private static void manual(Path dir) throws Exception {
        long[] now={1000000000L}; int[] checks={0};
        Path deadline=dir.resolve("catalog-deadline");
        ResourceManifest seed=make(1,Map.of(id(1),image(1),id(2),image(2)));
        ResourceManifest next=make(2,Map.of(id(1),image(3),id(2),image(2)));
        ResourceStore store=new ResourceStore(dir,keys.getPublic());
        ResourceStore.Job job=new ResourceStore.Job();
        List<String> fetched=new ArrayList<>();
        ResourceStore.Source src=a -> { fetched.add(a.id); return new ByteArrayInputStream(data.get(a.hash)); };
        CatalogSync sync=new CatalogSync(dir,store,() -> now[0]);
        CatalogSync other=new CatalogSync(dir,store,() -> now[0]);
        CatalogSync.Feed feed=() -> { checks[0]++; now[0]+=5000; return next; };
        CatalogSync.Feed unexpected=() -> { throw new AssertionError("overlapping request"); };
        ResourceStore.Plan setup=sync.foreground(true,seed,() -> seed,src,job);
        store.apply(setup,src,job); fetched.clear();
        now[0]+=60000;
        byte[] before=Files.readAllBytes(deadline);
        check(sync.foreground(true,seed,feed,src,job)==null && checks[0]==0,"ordinary open bypassed deadline");
        check(sync.refresh(false,seed,unexpected,src,job)==null && Arrays.equals(before,Files.readAllBytes(deadline)),"offline changed deadline");
        ResourceStore.Plan delta=sync.refresh(true,seed,feed,src,job);
        check(delta!=null && !delta.unchanged() && delta.target.version==2 && fetched.equals(List.of(id(1))),"tap inside 24h missed same-ID delta");
        ResourceStore cold=new ResourceStore(dir,keys.getPublic());
        check(cold.current().version==2 && Arrays.equals(image(3),Files.readAllBytes(cold.blob(cold.current().entries.get(id(1))))),"old art offline");
        for (int i=0;i<2;i++) check(sync.refresh(true,next,feed,src,job).unchanged(),"cached reply called an update");
        check(checks[0]==3 && fetched.size()==1,"skipped remote check or redownloaded unchanged art");
        now[0]+=86400000-1;
        check(other.foreground(true,next,unexpected,src,job)==null,"early after no change");
        now[0]++;
        check(other.foreground(true,next,() -> {
            check(sync.refresh(true,next,unexpected,src,job)==null,"tap interrupted automatic check");
            return next;
        },src,job).unchanged(),"not due at completion + 24h");

        ResourceManifest third=make(3,Map.of(id(1),image(4),id(2),image(2)));
        rejects(() -> sync.refresh(true,next,() -> third,a -> { now[0]+=7000; throw new IOException(); },job));
        check(store.current().version==2,"failed refresh replaced active library");
        now[0]+=1800000-1;
        check(other.foreground(true,next,unexpected,src,job)==null,"early after failure");
        now[0]++;
        rejects(() -> other.foreground(true,next,() -> { throw new IOException(); },src,job));
        check(sync.refresh(true,next,() -> {
            byte[] reserved=Files.readAllBytes(deadline);
            now[0]+=1800001; // Even an expired reservation must not admit another owner.
            check(other.foreground(true,next,unexpected,src,job)==null && other.refresh(true,next,unexpected,src,job)==null,"second owner");
            check(Arrays.equals(reserved,Files.readAllBytes(deadline)),"busy rewrote deadline");
            return third;
        },src,job).target.version==3,"tap did not bypass retry interval");

        Path fresh=Files.createDirectory(dir.resolveSibling("manual-setup"));
        ResourceStore empty=new ResourceStore(fresh,keys.getPublic());
        CatalogSync first=new CatalogSync(fresh,empty,() -> now[0]);
        fetched.clear();
        ResourceStore.Plan offer=first.refresh(true,seed,feed,src,job);
        check(offer.bytes>0 && empty.current()==null && fetched.isEmpty(),"manual refresh opted into bulk download");
        rejects(() -> first.refresh(true,offer.target,() -> seed,src,job));
        check(new ResourceStore(fresh,keys.getPublic()).offered(seed).version==2,"lost setup offer on stale response");
        System.out.println("Manual refresh: same-ID delta, offline reopen, repeat, deadlines, overlap, failure and setup passed");
    }

    public static void main(String[] args) throws Exception {
        manual(Files.createDirectory(Paths.get(args[0],"manual")));
        Path dir=Paths.get(args[0],"policy-sync"); Files.createDirectories(dir);
        long[] time={1000000000L}; int[] checks={0}, files={0};
        long day=86400000, retry=1800000;
        String keep=id(1),old=id(2),added=id(3);
        Map<String,byte[]> v1=Map.of(keep,image(1),old,image(2));
        ResourceManifest seed=make(1,v1);
        ResourceStore.Job job=new ResourceStore.Job();
        ResourceStore.Source src=a -> { files[0]++;return new ByteArrayInputStream(data.get(a.hash)); };
        ResourceStore store=new ResourceStore(dir,keys.getPublic());
        store.apply(store.plan(seed,job),src,job);
        files[0]=0;
        ResourceManifest[] server={seed};
        CatalogSync.Feed feed=() -> { checks[0]++; if (server[0]==null) throw new java.net.SocketTimeoutException(); return server[0]; };
        CatalogSync sync=new CatalogSync(dir,store,() -> time[0]);
        check(sync.foreground(false,seed,feed,src,job)==null && checks[0]==0,"offline opened network");
        check(sync.foreground(true,seed,feed,src,job).target.version==1 && files[0]==0,"no change");
        server[0]=make(2,Map.of(keep,image(1),added,image(3)));
        time[0]+=day-1;
        sync=new CatalogSync(dir,store,() -> time[0]);
        check(sync.foreground(true,seed,feed,src,job)==null && checks[0]==1,"premature check");
        time[0]++;
        ResourceStore.Plan changed=sync.foreground(true,seed,feed,src,job);
        check(changed.target.version==2 && files[0]==1 && checks[0]==2,"incremental catalog");
        ResourceManifest cold=new ResourceStore(dir,keys.getPublic()).current();
        check(cold.exercises.get(1).id.equals(added) && !cold.entries.containsKey(old),"offline restart stale");
        Coach coach=new Coach(List.of(keep,old),id->"back",new WorkoutStore(dir.resolveSibling("history")));
        coach.restoreDraft("back", List.of(old,keep),"draft",true);
        coach.restoreAside(List.of(old),"other");
        coach.replaceLibrary(cold.entries.keySet(),id -> cold.entries.get(id).group);
        check(coach.selected.equals(List.of(old,keep)) && coach.name.equals("draft") && coach.aside().ids.equals(List.of(old)),"draft changed");
        coach.back(); check(coach.rows().equals(List.of(keep,added)),"live index stale");
        time[0]+=day;
        server[0]=null;
        CatalogSync reopened=new CatalogSync(dir,store,() -> time[0]);
        rejects(()->reopened.foreground(true,seed,feed,src,job));
        check(store.current().version==2 && checks[0]==3,"network failure deleted catalog");
        String body=payload(3,Map.of(keep,image(1),added,image(3))).replace("QmVuY2g=","TWF0")
            .replace(java.util.Base64.getEncoder().encodeToString(keep.getBytes("UTF-8")),"UmVuYW1lZA==");
        server[0]=verify(sign(body));
        time[0]+=retry-1;
        check(reopened.foreground(true,seed,feed,src,job)==null,"failure cooldown");
        time[0]++;
        check(reopened.foreground(true,seed,feed,src,job).target.version==3 && files[0]==1
            && store.current().entries.get(keep).equipment.equals("Mat"),"metadata-only changed image");
        check(store.current().entries.get(keep).name.equals("Renamed"),"rename not applied");
        time[0]+=day;
        server[0]=make(4,Map.of(keep,image(4)));
        rejects(()->reopened.foreground(true,seed,feed,a -> { throw new IOException(); },job));
        check(store.current().version==3,"partially activated");
        time[0]+=retry;
        check(reopened.foreground(true,seed,feed,src,job).target.version==4 && files[0]==2,"asset retry");
        time[0]+=day;
        ResourceManifest noArt=verify(sign(payload(5,Map.of(keep,image(4))).replaceFirst("\\t[^\\t]+\\t[0-9a-f]{64}\\t[0-9]+\\thttps:[^\\t]+\\t", "\t-\t-\t0\t-\t")));
        server[0]=noArt;
        reopened.foreground(true,seed,feed,src,job);
        check(store.current().entries.isEmpty() && store.current().exercises.get(0).id.equals(keep),"illustration removal retired exercise");
        // First setup can defer heavy media while preserving the authenticated offer after restart.
        Path fresh=Files.createDirectory(dir.resolveSibling("fresh"));
        ResourceStore firstStore=new ResourceStore(fresh,keys.getPublic());
        CatalogSync firstCheck=new CatalogSync(fresh,firstStore,() -> time[0]);
        server[0]=make(6,Map.of(added,image(6)));
        ResourceStore.Plan offer=firstCheck.foreground(true,seed,feed,src,job);
        check(files[0]==2 && offer.bytes>0 && firstStore.current()==null,"unexpected bulk setup");
        check(new ResourceStore(fresh,keys.getPublic()).offered(seed).version==6,"lost first offer");
        firstStore.apply(offer,src,job);
        check(firstStore.current().version==6 && files[0]==3,"setup activation");
        System.out.println("Independent signed catalog: add/retire/edit, automatic delta, stale deadline, repair, offline reload and draft survival passed");
    }
}
