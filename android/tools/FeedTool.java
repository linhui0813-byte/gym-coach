package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.Certificate;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import static java.nio.file.StandardCopyOption.*;

/** JDK 21 only. Never packaged in the app. */
public final class FeedTool {
    static final int FIRST_V2 = 8;
    private static final String FEED = "update-v2.txt";

    private static String env(String name) {
        String value = System.getenv(name);
        if (value == null || value.isEmpty()) throw new IllegalArgumentException("Missing " + name);
        return value;
    }

    private static Path external(String name, Path repo) throws IOException {
        Path file = Path.of(env(name));
        if (!file.isAbsolute() || file.toRealPath().startsWith(repo) || !Files.isRegularFile(file))
            throw new IOException("Expected an absolute external file for " + name);
        return file;
    }

    private static byte[] bounded(Path file) throws IOException {
        try (var input = Files.newInputStream(file)) {
            byte[] bytes = input.readNBytes(Update.MAX_MANIFEST + 1);
            if (bytes.length > Update.MAX_MANIFEST) throw new IOException("File too large");
            return bytes;
        }
    }

    private static ResourceManifest previousCatalog(String[] args, PublicKey key) throws Exception {
        if (args.length == 4 || (args.length == 5 && args[4].equals("--first"))) return null;
        if (args.length != 5 && args.length != 6) throw new IOException("Invalid catalog arguments");
        try (var in = Files.newInputStream(Path.of(args[4]))) {
            byte[] envelope = ResourceManifest.read(in);
            ResourceManifest previous = ResourceManifest.verify(envelope, key);
            if (args.length == 6) {
                // A one-card correction must start from the exact verified seed payload.
                String signed = new String(envelope, UTF_8);
                String body = signed.substring(signed.indexOf('\n') + 1);
                if (!body.equals(Files.readString(Path.of(args[5]), UTF_8)))
                    throw new IOException("Previous signed catalog differs from the expected baseline");
            }
            return previous;
        }
    }

    public static void main(String[] args) throws Exception {
        Path repo = Path.of(args[0]).toRealPath();
        KeyStore store = KeyStore.getInstance("PKCS12");
        try (var reader = Files.newBufferedReader(external("GC_STORE_PASS_FILE", repo));
             var input = Files.newInputStream(external("GC_KEYSTORE", repo))) {
            String line = reader.readLine();
            if (line == null || line.isEmpty() || reader.readLine() != null)
                throw new IOException("Expected a single password line");
            char[] password = line.toCharArray();
            store.load(input, password);
            Certificate cert = store.getCertificate("gymcoach");
            if (!store.isKeyEntry("gymcoach") || cert == null || !"RSA".equals(cert.getPublicKey().getAlgorithm())
                    || !Update.hex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()))
                        .equals(env("GC_SIGNER_SHA256"))) throw new GeneralSecurityException("Wrong signer");
            PrivateKey key = (PrivateKey) store.getKey("gymcoach", password);
            if (args.length == 1) return; // build preflight
            if (args[1].equals("--resources")) {
                byte[] body = Files.readAllBytes(Path.of(args[2]));
                ResourceManifest previous = previousCatalog(args, cert.getPublicKey());
                Signature signer = Signature.getInstance("SHA256withRSA");
                signer.initSign(key);
                signer.update(body);
                byte[] signed = (Base64.getEncoder().encodeToString(signer.sign()) + "\n"
                        + new String(body, UTF_8)).getBytes(UTF_8);
                ResourceManifest result = ResourceManifest.verify(signed, cert.getPublicKey());
                if (previous != null) previous.checkVersion(result);
                Files.write(Path.of(args[3]), signed, StandardOpenOption.CREATE_NEW);
                return;
            }
            stage(repo, args, key, cert.getPublicKey());
        }
    }

    private static void stage(Path repo, String[] args, PrivateKey key, PublicKey pub) throws Exception {
        String label = Update.label(bounded(Path.of(args[1])));
        String notes = UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bounded(Path.of(args[2])))).toString();
        if (notes.isBlank() || notes.indexOf('\0') >= 0) throw new IOException("Invalid notes");
        Path history = Path.of(args[3]).toAbsolutePath();
        Path head = history.resolve("head.txt");
        byte[] seed = null;
        if (args.length == 6) {
            Path input = Path.of(args[5]);
            if (!Files.isRegularFile(input, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing signed feed");
            seed = bounded(input);
            v2Code(seed, pub);
            Files.createDirectory(history);
        }
        if (!Files.isDirectory(history, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing history");
        Path lock = Files.createDirectory(history.resolve(".staging"));
        try {
            if (seed != null) {
                Files.write(history.resolve("seed.txt"), seed, StandardOpenOption.CREATE_NEW);
                Files.write(head, seed, StandardOpenOption.CREATE_NEW);
            }
            Head previous = previous(history, pub);
            int code = Math.incrementExact(previous.code());
            Path release = Files.createDirectory(lock.resolve("release"));
            Path name = Files.writeString(lock.resolve("name"), label);
            Path apk = release.resolve(Update.filename(code));
            var build = new ProcessBuilder("sh", repo.resolve("android/build.sh").toString(),
                    "--release", apk.toString(), name.toString());
            build.environment().put("GC_VERSION_CODE", Integer.toString(code));
            if (build.inheritIO().start().waitFor() != 0) throw new IOException("APK build failed");
            String payload = Update.HEADER + code + "\n" + Files.size(apk) + "\n" + hash(apk)
                    + "\n" + Base64.getEncoder().encodeToString(label.getBytes(UTF_8)) + "\n" + notes;
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(key);
            signer.update(payload.getBytes(UTF_8));
            Files.writeString(release.resolve(FEED),
                    Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload, StandardOpenOption.CREATE_NEW);
            Files.write(release.resolve("resources.txt"), resources(apk), StandardOpenOption.CREATE_NEW);
            verifyRelease(release, code, pub, previous.catalog());
            Path pending = Files.copy(release.resolve(FEED), lock.resolve("head.txt"));
            advance(release, history.resolve(Integer.toString(code)), pending, head);
            System.out.println("Staged build " + code + " for android-v0.0." + code);
        } finally {
            try (var paths = Files.walk(lock)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.delete(path);
            }
        }
    }

    static void advance(Path release, Path dest, Path pending, Path head) throws IOException {
        if (Files.exists(dest, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Build exists");
        Files.move(release, dest, ATOMIC_MOVE);
        try {
            Files.move(pending, head, ATOMIC_MOVE, REPLACE_EXISTING);
        } catch (IOException failure) {
            // An ordinary rename failure must leave the code available for retry.
            // If rollback also fails the extra directory blocks all further stages.
            try { Files.move(dest, release, ATOMIC_MOVE); }
            catch (IOException rollback) { failure.addSuppressed(rollback); }
            throw failure;
        }
    }

    private record Head(int code, ResourceManifest catalog) {}

    private static int v2Code(byte[] bytes, PublicKey pub) throws Exception {
        int code = Update.parse(bytes, pub).code;
        if (code < FIRST_V2) throw new IOException("Expected a signed v2 release from build 8 or later");
        return code;
    }

    // Only an existing history can have this predecessor. Its first verified directory must be 8.
    private static int seedCode(byte[] bytes, PublicKey pub) throws Exception {
        String payload = Update.verify(bytes, pub);
        String predecessor = "gym-coach-update-v1\n" + Update.APP + "\n7\n";
        if (!payload.startsWith(predecessor)) return v2Code(bytes, pub);
        String[] fields = payload.substring(predecessor.length()).split("\n", 3);
        if (fields.length != 3 || Update.positive(fields[0]) > Update.MAX_APK
                || !fields[1].matches("[0-9a-f]{64}") || fields[2].isBlank() || fields[2].indexOf('\0') >= 0)
            throw new IOException("Invalid historical seed");
        return 7;
    }

    // A signed high-water mark also detects removal of the last complete directory.
    private static Head previous(Path history, PublicKey pub) throws Exception {
        Path seed = history.resolve("seed.txt");
        Path head = history.resolve("head.txt");
        if (!Files.isRegularFile(seed, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing seed");
        if (!Files.isRegularFile(head, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing head");
        int last = v2Code(bounded(head), pub);
        int first = seedCode(bounded(seed), pub);
        try (var entries = Files.list(history)) {
            var names = entries.map(p -> p.getFileName().toString()).toList();
            if (last < first || names.size() != 3L + last - first
                    || !names.containsAll(List.of("seed.txt", "head.txt", ".staging")))
                throw new IOException("Inconsistent history");
        }
        ResourceManifest catalog = null; // The signed feed alone carries no catalog revision.
        Path expectedHead = seed;
        for (long n = first + 1L; n <= last; n++) {
            Path dir = history.resolve(Long.toString(n));
            catalog = verifyRelease(dir, (int) n, pub, catalog);
            expectedHead = dir.resolve(FEED);
        }
        if (Files.mismatch(head, expectedHead) != -1) throw new IOException("History head mismatch");
        return new Head(last, catalog);
    }

    private static byte[] resources(Path apk) throws IOException {
        try (var zip = new java.util.zip.ZipFile(apk.toFile())) {
            var entry = zip.getEntry("assets/resources.txt");
            if (entry == null) throw new IOException("Missing APK resources");
            try (var in = zip.getInputStream(entry)) {
                return ResourceManifest.read(in);
            }
        }
    }

    private static ResourceManifest verifyRelease(Path dir, int code, PublicKey pub,
                                                  ResourceManifest previous) throws Exception {
        if (!Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing build");
        try (var entries = Files.list(dir)) {
            var files = entries.toList();
            var names = files.stream().map(p -> p.getFileName().toString()).toList();
            if (files.size() != 3 || !names.containsAll(List.of(Update.filename(code), FEED, "resources.txt"))
                    || files.stream().anyMatch(p -> !Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)))
                throw new IOException("Invalid release files");
        }
        Update feed = Update.parse(bounded(dir.resolve(FEED)), pub);
        if (feed.code != code) throw new IOException("Release metadata mismatch");
        byte[] seed;
        try (var in = Files.newInputStream(dir.resolve("resources.txt"))) {
            seed = ResourceManifest.read(in);
        }
        ResourceManifest catalog = ResourceManifest.verify(seed, pub);
        if (previous != null) previous.checkVersion(catalog);
        // Resolve the SDK-dependent verifier only for APK staging, never for catalog-only signing.
        var verifyApk = Class.forName(FeedTool.class.getPackageName() + ".ApkTool").getDeclaredMethod(
                "verify", Path.class, int.class, String.class, String.class);
        Path apk = dir.resolve(feed.filename());
        if (Files.size(apk) != feed.size || !hash(apk).equals(feed.hash))
            throw new IOException("APK integrity failure");
        verifyApk.invoke(null, apk, code, feed.name, env("GC_SIGNER_SHA256"));
        if (!Arrays.equals(seed, resources(apk))) throw new IOException("APK catalog mismatch");
        return catalog;
    }

    private static String hash(Path apk) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (var in = new DigestInputStream(Files.newInputStream(apk), sha)) {
            if (in.transferTo(OutputStream.nullOutputStream()) > Update.MAX_APK) throw new IOException("APK too large");
        }
        return Update.hex(sha.digest());
    }
}
