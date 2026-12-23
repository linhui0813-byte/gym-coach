package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import static java.nio.file.StandardCopyOption.*;

/** Single flight for foreground and explicit requests. UTC epoch milliseconds survive restarts and reboots. */
final class CatalogPolicy {
    private static final long RETRY = 30L * 60 * 1000, SUCCESS = 24L * 60 * 60 * 1000;
    private static CatalogPolicy owner; // Single Android process, including overlapping activities.
    private final Path file;
    CatalogPolicy(Path file) { this.file=file; }

    boolean begin(long now, boolean online) throws IOException {
        return begin(now,online,false);
    }
    boolean begin(long now, boolean online, boolean manual) throws IOException {
        synchronized (CatalogPolicy.class) {
            if (!online || owner != null) return false;
            if (!manual && Files.exists(file)) {
                try (DataInputStream in=new DataInputStream(Files.newInputStream(file))) {
                    if (now < in.readLong()) return false;
                } catch (EOFException truncated) { /* Recover a torn deadline, not catalog data. */ }
            }
            // Reserve the retry interval before I/O, including if killed mid-request.
            persist(now+RETRY);
            owner=this;
            return true;
        }
    }
    void finish(long completed, boolean success) throws IOException {
        synchronized (CatalogPolicy.class) {
            if (owner!=this) throw new IllegalStateException("No catalog request");
            try { persist(completed+(success ? SUCCESS : RETRY)); }
            finally { owner=null; }
        }
    }
    private void persist(long deadline) throws IOException {
        Path staging=file.resolveSibling(file.getFileName()+".new");
        try (FileOutputStream stream=new FileOutputStream(staging.toFile())) {
            new DataOutputStream(stream).writeLong(deadline);
            stream.getFD().sync();
        }
        Files.move(staging,file,ATOMIC_MOVE,REPLACE_EXISTING);
    }
}
