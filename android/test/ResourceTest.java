package io.github.linhui0813byte.gymcoach;

import com.sun.net.httpserver.HttpServer;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** No network beyond loopback. Real signed envelopes and real filesystem commits. */
public final class ResourceTest {
    static final KeyPair keys = keys();
    static final AtomicLong bytes = new AtomicLong(), requests = new AtomicLong();
    static final Map<String,byte[]> data = new HashMap<>();
    static final String root = "https://raw.githubusercontent.com/linhui0813-byte/gym-coach/" + "a".repeat(40)
            + "/content/illustration-assets/";
    static KeyPair keys() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA"); g.initialize(2048);
            return g.generateKeyPair();
        } catch (Exception e) { throw new AssertionError(e); }
    }
    static void check(boolean b, String message) { if (!b) throw new AssertionError(message); }
    interface Action { void run() throws Exception; }
    static void rejects(Action action) throws Exception {
        try { action.run(); }
        catch (IOException | GeneralSecurityException | IllegalArgumentException expected) { return; }
        throw new AssertionError("accepted invalid state");
    }
    static String hash(byte[] b) throws Exception { return Update.hex(MessageDigest.getInstance("SHA-256").digest(b)); }
    static byte[] sign(String body) throws Exception {
        Signature s = Signature.getInstance("SHA256withRSA"); s.initSign(keys.getPrivate()); s.update(body.getBytes(UTF_8));
        return (Base64.getEncoder().encodeToString(s.sign()) + "\n" + body).getBytes(UTF_8);
    }
    static ResourceManifest verify(byte[] b) throws Exception { return ResourceManifest.verify(b, keys.getPublic()); }
    static String payload(int version, Map<String,byte[]> images) throws Exception {
        StringBuilder rows = new StringBuilder(), catalog = new StringBuilder();
        int order = 0;
        for (String id : new TreeSet<>(images.keySet())) {
            byte[] b = images.get(id);
            String h = hash(b), asset = id.replace(':','_') + "/v1-" + h.substring(0,12) + ".png";
            data.put(h,b);
            rows.append(id + "\t" + asset + "\t" + h + "\t" + b.length + "\t" + root + asset
                    + "\t" + (++order) + "\tback\t" + Base64.getEncoder().encodeToString(id.getBytes(UTF_8))
                    + "\tQmVuY2g=\tTGF0cw==\n");
            catalog.append(id + "\n");
        }
        return "gym-coach-illustrations-v1\n" + Update.APP + "\n" + version + "\n" + hash(catalog.toString().getBytes(UTF_8))
                + "\n" + images.size() + "\n" + rows;
    }
    static String id(int n) { return "example:1:" + n; }
    static byte[] image(int i) {
        byte[] b = new byte[1024 + i]; new Random(i).nextBytes(b); return b;
    }
    static ResourceManifest make(int version, Map<String,byte[]> images) throws Exception {
        return verify(sign(payload(version,images)));
    }
    static void trust(Map<String,byte[]> images) throws Exception {
        String p = payload(1,images);
        byte[] signed = sign(p);
        check(Arrays.equals(signed,sign(p)), "not deterministic");
        rejects(() -> ResourceManifest.verify(signed, keys().getPublic()));
        for (String bad : List.of(p.replace(Update.APP,"other"),p.replace("https:","http:"),
                p.replace(root,root + "../"),p.replace("githubusercontent.com", "githubusercontent.com.evil"),
                p.replace("\n98\n","\n97\n"),p.strip(),p.replaceFirst("\t[0-9]+\t","\t0\t"),
                p.replace(id(2)+"\t",id(1)+"\t"),p.replace("\n1\n","\n01\n"),p.replace("\nv1", "\nv2")+"extra\n")) {
            rejects(() -> verify(sign(bad)));
        }
        for (int n=0;n<signed.length;n+=337) {
            byte[] bad = signed.clone(); bad[n] ^= 1; rejects(() -> verify(bad));
        }
        rejects(() -> verify(new byte[ResourceManifest.LIMIT+1]));
    }
    static ResourceStore.Source serve(HttpServer server) {
        return a -> new URL("http://127.0.0.1:" + server.getAddress().getPort() + "/" + a.hash).openStream();
    }
    static void reset() { requests.set(0); bytes.set(0); }
    static void run(Path base, ResourceStore.Source source, Map<String,byte[]> initial) throws Exception {
        Path privateDir = base.resolve("private"); Files.createDirectories(privateDir);
        Path saved = privateDir.resolve("workouts.bin");
        WorkoutStore workouts = new WorkoutStore(saved);
        List<Workout> original = List.of(new Workout("My plan",List.of(id(97), id(1), id(12))));
        workouts.write(original); byte[] before = Files.readAllBytes(saved);
        ResourceStore store = new ResourceStore(privateDir.resolve("art"), keys.getPublic());
        ResourceManifest first = make(1,initial);
        ResourceStore.Job job = new ResourceStore.Job();
        ResourceStore.Plan setup = store.plan(first, job);
        check(setup.missing.size()==98, "fresh install");
        store.apply(setup,source,job);
        check(requests.get()==98, "setup count");
        Map<String,byte[]> next = new HashMap<>(initial);
        for (int n=96;n<=98;n++) next.remove(id(n));
        next.put(id(1),image(151)); next.put(id(2),image(152));
        for (int n=99;n<=103;n++) next.put(id(n),image(n));
        ResourceManifest second = make(2,next);
        first.checkVersion(second); // Self-contained catalog, no APK required.
        check(second.exercises.size()==100 && second.entries.containsKey(id(103)),"missing new exercise");
        ResourceStore.Plan delta = store.plan(second,job);
        check(delta.missing.size()==7 && delta.reused()==93, "incorrect delta");
        rejects(() -> delta.requireSpace(delta.bytes-1));
        reset();
        int removed = store.apply(delta,source,job);
        check(requests.get()==7 && bytes.get()==delta.bytes && removed==5, "delta or cleanup");
        check(store.current().byHash.size()==100, "wrong active length");
        for (ResourceManifest.Asset a : second.byHash.values()) check(hash(Files.readAllBytes(store.blob(a))).equals(a.hash), "offline read");
        System.out.println("98 -> 100: reused 93; HTTP responses " + requests + "; payload bytes " + bytes + "; removed " + removed);
        reset();
        for (ResourceManifest m : List.of(second,make(2,next),make(3,next))) {
            store.apply(store.plan(m,job),source,job);
        }
        check(bytes.get()==0 && requests.get()==0, "code-only update downloaded bytes");
        rejects(() -> store.plan(first,job));
        rejects(() -> store.plan(make(3,initial),job));
        rejects(() -> store.apply(delta,source,job));
        ResourceManifest third = store.current();
        Iterator<ResourceManifest.Asset> it = third.byHash.values().iterator();
        ResourceManifest.Asset lost=it.next(), bad=it.next();
        Files.delete(store.blob(lost)); Files.write(store.blob(bad),new byte[bad.size]);
        store.apply(store.plan(third,job),source,job);
        check(requests.get()==2 && bytes.get()==lost.size+bad.size, "repair scope");
        Map<String,byte[]> modified = new HashMap<>(next);
        modified.put(id(3), image(200)); modified.put(id(4), image(201)); modified.put(id(5), image(201));
        ResourceManifest fourth = make(4,modified);
        check(store.plan(fourth,job).missing.size()==2,"shared asset");
        for (ResourceStore.Source fail : List.<ResourceStore.Source>of(a -> { throw new SocketTimeoutException(); },
                a -> new ByteArrayInputStream(new byte[a.size]), a -> new ByteArrayInputStream(new byte[a.size-1]),
                a -> new ByteArrayInputStream(new byte[a.size+1]))) {
            rejects(() -> store.apply(store.plan(fourth,job),fail,job));
            check(store.current().version==3,"failure activated");
        }
        ResourceStore.Job cancel = new ResourceStore.Job();
        rejects(() -> store.apply(store.plan(fourth,cancel),a -> {cancel.cancel(); return source.open(a);},cancel));
        int[] calls={0};
        rejects(() -> store.apply(store.plan(fourth,job),a -> {
            if (++calls[0]==2) throw new IOException("lost network"); return source.open(a);
        },job));
        ResourceStore restart = new ResourceStore(privateDir.resolve("art"),keys.getPublic());
        check(restart.current().version==3 && restart.plan(fourth,job).missing.size()==1,"restart did not reuse verified staging");
        for (ResourceManifest.Asset a : third.byHash.values()) check(Files.exists(store.blob(a)), "old asset removed early");
        Files.write(privateDir.resolve("art/partial"),image(0));
        restart.apply(restart.plan(fourth,job),source,job);
        check(restart.current().version==4 && restart.plan(fourth,job).bytes==0, "retry");
        check(!Files.exists(privateDir.resolve("art/partial")),"abandoned part");
        for (int i=5;i<12;i++) {
            modified.put(id(3),image(200+i));
            ResourceManifest m = make(i,modified);
            restart.apply(restart.plan(m,job),source,job);
            try (var files=Files.list(privateDir.resolve("art"))) {
                check(files.filter(p -> p.toString().endsWith(".png")).count()==m.byHash.size(), "garbage accumulated");
            }
        }
        // One alias disappears; the other must keep its bytes. A signed empty mapping is explicit.
        modified.remove(id(4));
        ResourceManifest oneAlias = make(12,modified);
        check(restart.apply(restart.plan(oneAlias,job),source,job)==0,"removed a shared blob");
        ResourceManifest none=verify(sign("gym-coach-illustrations-v1\n" + Update.APP + "\n13\n" + ResourceManifest.catalogId(List.of()) + "\n0\n"));
        oneAlias.checkVersion(none);
        check(restart.apply(restart.plan(none,job),source,job)==oneAlias.byHash.size(),"explicit removal");
        check(restart.current().entries.isEmpty(),"removed art must not resolve");
        check(WorkoutStore.sameContents(workouts.read(), original)
                && Arrays.equals(before, Files.readAllBytes(saved)), "workout changed");
        System.out.println("Trust, zero-byte replay, corruption, missing, failure, cancellation, retry, deduplication, GC and workouts passed");
    }
    public static void main(String[] args) throws Exception {
        Map<String,byte[]> entries = new HashMap<>();
        for (int n=1;n<=98;n++) entries.put(id(n),image(n));
        trust(entries);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", exchange -> {
            byte[] b = data.get(exchange.getRequestURI().getPath().substring(1));
            exchange.sendResponseHeaders(200,b.length);
            try(OutputStream out=exchange.getResponseBody()){ out.write(b); bytes.addAndGet(b.length); requests.incrementAndGet(); }
        });
        server.start();
        try { run(Path.of(args[0]),serve(server),entries); } finally {server.stop(0);}
    }
}
