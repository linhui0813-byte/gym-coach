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
        int code = Update.positive(env("GC_VERSION_CODE"));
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
            stage(Path.of(args[1]), Path.of(args[2]), Path.of(args[3]), key, cert.getPublicKey(), code);
        }
    }

    private static void stage(Path apk, Path notes, Path dir, PrivateKey key, PublicKey pub,
                              int code) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (var in = new DigestInputStream(Files.newInputStream(apk), sha)) {
            if (in.transferTo(OutputStream.nullOutputStream()) > Update.MAX_APK) throw new IOException("APK too large");
        }
        String payload = Update.HEADER + code + "\n" + Files.size(apk) + "\n" + Update.hex(sha.digest())
                + "\n" + UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bounded(notes)));
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(payload.getBytes(UTF_8));
        byte[] bytes = (Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload).getBytes(UTF_8);
        Update next = Update.parse(bytes, pub);
        Files.createDirectories(dir);
        Path lock = Files.createDirectory(dir.resolve(".staging"));
        Path current = dir.resolve("update.txt");
        Path pending = lock.resolve("update.txt");
        Path copy = lock.resolve(next.filename());
        try {
            if (Files.exists(current, LinkOption.NOFOLLOW_LINKS)) {
                Update old = Update.parse(bounded(current), pub);
                if (!next.newerThan(old.code)) throw new IOException("Build must increase");
            } else {
                try (var entries = Files.list(dir)) {
                    if (entries.anyMatch(p -> !p.equals(lock))) throw new IOException("Missing previous manifest");
                }
            }
            Files.copy(apk, copy);
            if (Files.mismatch(apk, copy) != -1) throw new IOException("Staged copy differs");
            Files.write(pending, bytes);
            Files.move(copy, dir.resolve(next.filename()), ATOMIC_MOVE);
            Files.move(pending, current, ATOMIC_MOVE, REPLACE_EXISTING);
            System.out.println("Staged build " + code + " as " + next.filename() + " and update.txt");
        } finally {
            Files.deleteIfExists(copy);
            Files.deleteIfExists(pending);
            Files.delete(lock);
        }
    }
}
