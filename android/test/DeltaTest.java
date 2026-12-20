package io.github.linhui0813byte.gymcoach;

import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

/** Seven unchanged production PNG byte streams as the incoming fixture, not seven new approvals. */
final class DeltaTest {
    public static void main(String[] args) throws Exception {
        Map<String,byte[]> original = new TreeMap<>(), next = new TreeMap<>();
        List<byte[]> png = new ArrayList<>();
        try (ZipFile archive = new ZipFile(args[1])) {
            List<String> rows = new BufferedReader(new InputStreamReader(
                    archive.getInputStream(archive.getEntry("assets/resources.txt")), "UTF-8")).lines().skip(6).toList();
            if (rows.size()!=98 || rows.stream().anyMatch(line -> line.contains("\t-\t-\t0\t-\t"))) {
                System.out.println("Use the 98-entry bridge fixture for the measured delta; generated delta runs separately.");
                return;
            }
            for (String row : rows) {
                String[] fields = row.split("\t");
                try (var in=archive.getInputStream(archive.getEntry("assets/media/illustrations/"+fields[1]))) {
                    byte[] b=in.readAllBytes(); check(hash(b).equals(fields[2]),"fixture hash"); png.add(b);
                }
            }
        }
        // Use the last 91 images plus two unique test-only stand-ins in both sets.
        for (int n=1;n<=98;n++) original.put(id(n),n<=91 ? png.get(n+6) : image(n));
        next.putAll(original);
        for (int i=96;i<=98;i++) next.remove(id(i));
        next.put(id(94),png.get(0)); next.put(id(95),png.get(1));
        for (int i=99;i<=103;i++) next.put(id(i),png.get(i-97));
        ResourceStore store = new ResourceStore(Path.of(args[0],"delta"),keys.getPublic());
        ResourceStore.Job job = new ResourceStore.Job();
        store.apply(store.plan(make(1,original),job),a -> new ByteArrayInputStream(data.get(a.hash)),job);
        ResourceManifest v2=make(2,next);
        ResourceStore.Plan plan=store.plan(v2,job);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",e -> {
            byte[] b=data.get(e.getRequestURI().getPath().substring(1));
            e.sendResponseHeaders(200,b.length);
            try (OutputStream out=e.getResponseBody()) {
                out.write(b); requests.incrementAndGet(); bytes.addAndGet(b.length);
            }
        });
        reset(); server.start();
        try {
            int removed=store.apply(plan,serve(server),job);
            store.apply(store.plan(v2,job),serve(server),job);
            check(removed==5 && store.current().byHash.size()==100 && requests.get()==7
                    && plan.reused()==93 && plan.bytes==bytes.get(), "real PNG delta");
            System.out.println("Real PNGs: 93 reused, 7 HTTP responses, "+bytes+" payload bytes, 5 removed, 100 available; replay 0 bytes");
        } finally {server.stop(0);}
    }
}
