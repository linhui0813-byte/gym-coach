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
    private static final int MIN_SEED_CODE = 7;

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
                Signature signer = Signature.getInstance("SHA256withRSA");
                signer.initSign(key);
                signer.update(body);
                byte[] signed = (Base64.getEncoder().encodeToString(signer.sign()) + "\n"
                        + new String(body, UTF_8)).getBytes(UTF_8);
                ResourceManifest result = ResourceManifest.verify(signed, cert.getPublicKey());
                if (args.length == 5 && !args[4].equals("--first")) {
                    try (var in = Files.newInputStream(Path.of(args[4]))) {
                        ResourceManifest.verify(ResourceManifest.read(in), cert.getPublicKey()).checkVersion(result);
                    }
                }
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
            seed = bounded(Path.of(args[5]));
            seedCode(seed, pub);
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
            for (boolean legacy : new boolean[]{false, true}) {
                Path apk = release.resolve(Update.filename(code, legacy));
                var build = new ProcessBuilder("sh", repo.resolve("android/build.sh").toString(),
                        "--release", apk.toString(), name.toString(), legacy ? "legacy" : "normal");
                build.environment().put("GC_VERSION_CODE", Integer.toString(code));
                if (build.inheritIO().start().waitFor() != 0) throw new IOException("APK build failed");
                String payload = (legacy ? Update.LEGACY : Update.HEADER) + code + "\n" + Files.size(apk)
                        + "\n" + hash(apk) + "\n" + (legacy ? legacyNotes(code, label, notes)
                        : Base64.getEncoder().encodeToString(label.getBytes(UTF_8)) + "\n" + notes);
                Signature signer = Signature.getInstance("SHA256withRSA");
                signer.initSign(key);
                signer.update(payload.getBytes(UTF_8));
                Files.writeString(release.resolve(legacy ? "update.txt" : "update-v2.txt"),
                        Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload);
            }
            // Keep the signed catalog seed beside the two release pairs under the same lock.
            Files.write(release.resolve("resources.txt"), resources(release.resolve(Update.filename(code, false))),
                    StandardOpenOption.CREATE_NEW);
            verifyRelease(release, code, pub, previous.catalog());
            Path pending = Files.copy(release.resolve("update.txt"), lock.resolve("head.txt"));
            Path dest = history.resolve(Integer.toString(code));
            if (Files.exists(dest, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Build exists");
            Files.move(release, dest, ATOMIC_MOVE);
            Files.move(pending, head, ATOMIC_MOVE, REPLACE_EXISTING);
            System.out.println("Staged build " + code + " for android-v0.0." + code);
        } finally {
            try (var paths = Files.walk(lock)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.delete(path);
            }
        }
    }

    private record Head(int code, ResourceManifest catalog) {}

    private static int seedCode(byte[] seed, PublicKey pub) throws Exception {
        int code = Update.parseLegacy(seed, pub).code;
        if (code < MIN_SEED_CODE) throw new IOException("Expected a signed seed from build " + MIN_SEED_CODE + " or later");
        return code;
    }

    // A signed high-water mark also detects removal of the last complete directory.
    private static Head previous(Path history, PublicKey pub) throws Exception {
        Path seed = history.resolve("seed.txt");
        Path head = history.resolve("head.txt");
        if (!Files.isRegularFile(seed, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing seed");
        if (!Files.isRegularFile(head, LinkOption.NOFOLLOW_LINKS)) throw new IOException("Missing head");
        int first = seedCode(bounded(seed), pub);
        int last = Update.parseLegacy(bounded(head), pub).code;
        try (var entries = Files.list(history)) {
            // Only seed.txt, head.txt, the lock and one directory per subsequent build.
            if (last < first || entries.count() != 3L + last - first) throw new IOException("Inconsistent history");
        }
        ResourceManifest catalog = null; // A v1 update feed carries no catalog revision.
        Path expectedHead = seed;
        for (long n = first + 1L; n <= last; n++) {
            Path dir = history.resolve(Long.toString(n));
            catalog = verifyRelease(dir, (int) n, pub, catalog);
            expectedHead = dir.resolve("update.txt");
        }
        if (Files.mismatch(head, expectedHead) != -1) throw new IOException("History head mismatch");
        return new Head(last, catalog);
    }

    private static String legacyNotes(int code, String label, String notes) {
        return Update.display(label, code) + "\n\n" + notes;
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
            if (files.size() != 5 || files.stream().anyMatch(p -> !Files.isRegularFile(p, LinkOption.NOFOLLOW_LINKS)))
                throw new IOException("Invalid release files");
        }
        Update normal = Update.parse(bounded(dir.resolve("update-v2.txt")), pub);
        Update legacy = Update.parseLegacy(bounded(dir.resolve("update.txt")), pub);
        if (normal.code != code || legacy.code != code
                || !legacy.notes.equals(legacyNotes(code, normal.name, normal.notes)))
            throw new IOException("Release metadata mismatch");
        byte[] seed;
        try (var in = Files.newInputStream(dir.resolve("resources.txt"))) {
            seed = ResourceManifest.read(in);
        }
        ResourceManifest catalog = ResourceManifest.verify(seed, pub);
        if (previous != null) previous.checkVersion(catalog);
        // Resolve the SDK-dependent verifier only for APK staging, never for catalog-only signing.
        var verifyApk = Class.forName(FeedTool.class.getPackageName() + ".ApkTool").getDeclaredMethod(
                "verify", Path.class, int.class, String.class, String.class, String.class);
        for (Update feed : List.of(normal, legacy)) {
            Path apk = dir.resolve(feed.filename());
            if (Files.size(apk) != feed.size || !hash(apk).equals(feed.hash))
                throw new IOException("APK integrity failure");
            verifyApk.invoke(null, apk, code, feed.name, normal.name, env("GC_SIGNER_SHA256"));
            if (!Arrays.equals(seed, resources(apk))) throw new IOException("APK catalog mismatch");
        }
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
