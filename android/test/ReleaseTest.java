package io.github.linhui0813byte.gymcoach;

import java.nio.file.*;
import java.security.*;
import java.util.Base64;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Offline fixtures with only the pair test's disposable identity. */
public final class ReleaseTest {
    private static void sign(Path file, String payload, PrivateKey key) throws Exception {
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(payload.getBytes(UTF_8));
        Files.writeString(file, Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload);
    }

    private static void checkRollback(Path root) throws Exception {
        Path work = Files.createDirectory(root.resolve("advance"));
        Path head = Files.writeString(work.resolve("head.txt"), "original");
        Path pending = work.resolve("pending");
        Path release = Files.createDirectory(work.resolve("release"));
        Path dest = work.resolve("9");
        Files.writeString(release.resolve("update-v2.txt"), "next");
        try {
            FeedTool.advance(release, dest, pending, head); // Missing pending file fails the second rename.
            throw new AssertionError("Advanced without a new head");
        } catch (NoSuchFileException expected) {
            if (Files.exists(dest) || !Files.readString(head).equals("original"))
                throw new AssertionError("Failed advance consumed a code");
        }
        Files.copy(release.resolve("update-v2.txt"), pending);
        FeedTool.advance(release, dest, pending, head);
        if (Files.exists(release) || Files.mismatch(dest.resolve("update-v2.txt"), head) != -1)
            throw new AssertionError("Retry did not advance exactly once");
    }

    private static void fixture(Path root, PrivateKey key) throws Exception {
        String app = "io.github.linhui0813byte.gymcoach\n";
        for (int n : new int[]{6, 7, 8}) {
            sign(root.resolve("seed" + n), "gym-coach-update-v1\n" + app + n + "\n4\n"
                    + "0".repeat(64) + "\nHistorical release", key);
        }
        Path dir = root.resolve("history/8");
        // A validly signed, different catalog at the same revision must still fail.
        String revision = Files.readAllLines(dir.resolve("resources.txt")).get(3);
        sign(root.resolve("other-catalog"), "gym-coach-illustrations-v1\n" + app + revision + "\n"
                + ResourceManifest.catalogId(java.util.List.of()) + "\n0\n", key);
        Path apk = dir.resolve("Gym-Coach-8.apk");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (var in = new DigestInputStream(Files.newInputStream(apk), digest)) {
            in.transferTo(java.io.OutputStream.nullOutputStream());
        }
        String v2 = "gym-coach-update-v2\n" + app;
        String fields = "\n" + Files.size(apk) + "\n" + Update.hex(digest.digest()) + "\n"
                + Base64.getEncoder().encodeToString(Files.readAllBytes(root.resolve("name"))) + "\n"
                + Files.readString(root.resolve("notes"));
        sign(dir.resolve("update-v2.txt"), v2 + 8 + fields, key);
        sign(root.resolve("early"), v2 + 7 + fields, key);
        sign(root.resolve("different"), v2 + 10 + fields, key);
    }

    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]);
        char[] password = Files.readString(root.resolve("password")).trim().toCharArray();
        KeyStore store = KeyStore.getInstance(root.resolve("test.p12").toFile(), password);
        if (args.length == 1) {
            checkRollback(root);
            fixture(root, (PrivateKey) store.getKey("gymcoach", password));
            return;
        }
        int n = Integer.parseInt(args[1]);
        Path dir = root.resolve("history").resolve(args[1]);
        var cert = store.getCertificate("gymcoach");
        Update next = Update.parse(Files.readAllBytes(dir.resolve("update-v2.txt")), cert.getPublicKey());
        String label = Files.readString(root.resolve("name"));
        if (!next.name.equals(label) || !next.notes.equals(Files.readString(root.resolve("notes")))
                || next.code != n || !next.newerThan(n - 1) || next.newerThan(n) || next.newerThan(n + 1)
                || !Update.display(next.name, n).equals("Build " + n + " • " + label))
            throw new AssertionError("Wrong update offer");
        for (int installed = 8; installed < n; installed++) {
            next.checkArchive(installed, Update.APP, n, label, false, cert.getEncoded(), new byte[][]{cert.getEncoded()});
        }
    }
}
