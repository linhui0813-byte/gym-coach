package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.zip.*;
import static java.nio.file.StandardCopyOption.*;

/** Only active is a publication point. Hash files not referenced there are invisible staging. */
final class ResourceStore {
    interface Source { InputStream open(ResourceManifest.Asset asset) throws IOException; }
    interface Progress { void show(long done, long total); }
    static final class Job {
        private volatile boolean cancelled;
        private volatile Runnable interrupt;
        Progress progress = (n,total) -> {};
        void cancel() {
            cancelled = true;
            Runnable stop = interrupt;
            if (stop != null) new Thread(stop, "CancelIllustrations").start();
        }
        void check() throws InterruptedIOException {
            if (cancelled || Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
        }
        void interruptWith(Runnable action) throws InterruptedIOException { interrupt = action; check(); }
        void clearInterrupt() { interrupt = null; }
    }
    static final class Plan {
        final ResourceManifest target;
        final List<ResourceManifest.Asset> missing;
        final long bytes;
        private final String previous;
        private Plan(ResourceManifest m, ResourceManifest old, List<ResourceManifest.Asset> absent) {
            target = m; previous = old == null ? null : old.identity;
            missing = Collections.unmodifiableList(absent);
            long n = 0;
            for (ResourceManifest.Asset a : absent) n += a.size;
            bytes = n;
        }
        int reused() { return target.byHash.size() - missing.size(); }
        boolean needsSetup() { return previous==null && bytes>0; }
        boolean unchanged() { return missing.isEmpty() && target.identity.equals(previous); }
        void requireSpace(long available) throws IOException {
            if (available < bytes + 2L * ResourceManifest.LIMIT + missing.size() * 4096L)
                throw new SpaceException();
        }
    }
    static final class SpaceException extends IOException {}
    private final Path dir, active, partial, pending;
    private final PublicKey key;
    // Activities can overlap during recreation; this app has a single process.
    private static final Object WRITER = new Object();
    ResourceStore(Path dir, PublicKey key) {
        this.dir = dir; this.key = key;
        active = dir.resolve("active"); partial = dir.resolve("partial"); pending = dir.resolve("pending");
    }
    Path blob(ResourceManifest.Asset a) { return dir.resolve(a.hash + ".png"); }
    ResourceManifest current() throws IOException, GeneralSecurityException {
        try (InputStream in = Files.newInputStream(active)) {
            return ResourceManifest.verify(ResourceManifest.read(in), key);
        } catch (NoSuchFileException absent) { return null; }
    }
    // Remember the verified first-setup offer across offline launches and cooldowns.
    void remember(ResourceManifest manifest) throws IOException {
        synchronized (WRITER) {
            Path part=dir.resolve("offer.new");
            try (FileOutputStream out=new FileOutputStream(part.toFile())) {
                manifest.write(out); out.getFD().sync();
            }
            Files.move(part,dir.resolve("offer"),ATOMIC_MOVE,REPLACE_EXISTING);
        }
    }
    ResourceManifest offered(ResourceManifest seed) throws IOException, GeneralSecurityException {
        try (InputStream in=Files.newInputStream(dir.resolve("offer"))) {
            ResourceManifest offer=ResourceManifest.verify(ResourceManifest.read(in),key);
            if (offer.version<seed.version) return seed;
            seed.checkVersion(offer);
            return offer;
        } catch (NoSuchFileException none) {return seed;}
    }
    private boolean valid(ResourceManifest.Asset a, Job job) throws IOException, GeneralSecurityException {
        Path path = blob(a);
        if (!Files.isRegularFile(path,LinkOption.NOFOLLOW_LINKS) || Files.size(path) != a.size) return false;
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = Files.newInputStream(path)) {
            byte[] buffer = new byte[65536];
            for (int n; (n=in.read(buffer))!=-1;) { job.check(); digest.update(buffer,0,n); }
        }
        return a.hash.equals(Update.hex(digest.digest()));
    }
    Plan plan(ResourceManifest target, Job job) throws IOException, GeneralSecurityException {
        synchronized (WRITER) {
            job.check();
            Files.createDirectories(dir);
            ResourceManifest previous = current();
            if (previous != null) previous.checkVersion(target);
            Files.deleteIfExists(partial); Files.deleteIfExists(pending);
            List<ResourceManifest.Asset> missing = new ArrayList<>();
            for (ResourceManifest.Asset a : target.byHash.values()) if (!valid(a,job)) missing.add(a);
            return new Plan(target,previous,missing);
        }
    }
    void checkSpace(Plan p) throws IOException { p.requireSpace(dir.toFile().getUsableSpace()); }
    private void checkPlan(Plan p) throws IOException, GeneralSecurityException {
        ResourceManifest old = current();
        if (!Objects.equals(p.previous, old == null ? null : old.identity)) throw new IOException("Plan changed");
    }
    // The same bounded, synced write serves network transfers, bridge assets and imported APK entries.
    private void stage(ResourceManifest.Asset a, InputStream in, Job job, long done, long total)
            throws IOException, GeneralSecurityException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[65536];
        try {
            try (FileOutputStream out = new FileOutputStream(partial.toFile())) {
                int count = 0;
                for (int n; (n=in.read(buf))!=-1;) {
                    job.check();
                    if (n > a.size-count) throw new IOException("Image too large");
                    digest.update(buf,0,n); out.write(buf,0,n); count += n;
                    job.progress.show(done+count,total);
                }
                if (count!=a.size || !a.hash.equals(Update.hex(digest.digest()))) throw new IOException("Damaged illustration");
                out.getFD().sync();
            }
            job.check();
            Files.move(partial,blob(a),ATOMIC_MOVE,REPLACE_EXISTING);
        } finally { Files.deleteIfExists(partial); }
    }
    // An APK is only an untrusted byte source. Never extract a path, trust its catalog,
    // invoke the installer or continue decompressing an unbounded unrelated member.
    void importApk(Plan p, InputStream input, Job job) throws IOException, GeneralSecurityException {
        synchronized (WRITER) {
            job.check(); checkPlan(p); checkSpace(p);
            Map<String,ResourceManifest.Asset> wanted = new HashMap<>();
            for (ResourceManifest.Asset a : p.missing) wanted.put("assets/media/illustrations/" + a.path,a);
            byte[] skip = new byte[65536];
            long done = 0, expanded = 0;
            try (ZipInputStream zip = new ZipInputStream(new BufferedInputStream(input))) {
                for (int i=0; !wanted.isEmpty(); i++) {
                    job.check();
                    if (i >= 4096) throw new IOException("Too many members");
                    ZipEntry member = zip.getNextEntry();
                    if (member == null) break;
                    ResourceManifest.Asset a = wanted.remove(member.getName());
                    if (a == null) {
                        for (int n; (n=zip.read(skip))!=-1;) {
                            job.check(); expanded += n;
                            if (expanded > Update.MAX_APK) throw new IOException("Archive too large");
                        }
                    } else {
                        stage(a,zip,job,done,p.bytes);
                        done += a.size;
                    }
                }
            }
            if (done == 0 && !p.missing.isEmpty()) throw new IOException("No matching artwork");
        }
    }

    int apply(Plan p, Source source, Job job) throws IOException, GeneralSecurityException {
        synchronized (WRITER) {
            job.check(); checkPlan(p);
            if (!p.unchanged()) checkSpace(p);
            long done = 0;
            for (ResourceManifest.Asset a : p.missing) {
                job.check();
                if (!valid(a,job)) try (InputStream in = source.open(a)) {
                    stage(a,in,job,done,p.bytes);
                }
                done += a.size;
            }
            if (!p.unchanged()) for (ResourceManifest.Asset a : p.target.byHash.values()) {
                if (!valid(a,job)) throw new IOException("Illustration vanished");
            }
            job.check();
            if (!p.target.identity.equals(p.previous)) {
                try (FileOutputStream out = new FileOutputStream(pending.toFile())) {
                    p.target.write(out); out.getFD().sync();
                }
                job.check();
                Files.move(pending,active,ATOMIC_MOVE,REPLACE_EXISTING);
            }
            dir.resolve("offer").toFile().delete();
            // No rollback or reported transfer failure after commit. Cleanup is retryable.
            int removed = 0;
            File[] files = dir.toFile().listFiles();
            if (files != null) for (File f : files) {
                String name = f.getName();
                if (name.matches("[a-f0-9]{64}\\.png") && !p.target.byHash.containsKey(name.substring(0,64))
                        && f.isFile() && f.delete()) removed++;
            }
            return removed;
        }
    }
}
