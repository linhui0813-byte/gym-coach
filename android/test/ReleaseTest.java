package io.github.linhui0813byte.gymcoach;

import java.nio.file.*;
import java.security.*;
import java.util.Base64;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Offline fixtures with only the pair test's disposable identity. */
public final class ReleaseTest {
    public static void main(String[] args) throws Exception {
        Path root = Path.of(args[0]);
        char[] password = Files.readString(root.resolve("password")).trim().toCharArray();
        KeyStore store = KeyStore.getInstance(root.resolve("test.p12").toFile(), password);
        if (args.length == 1) {
            for (int n : new int[]{4, 5, 6, 7, 10}) {
                String payload = "gym-coach-update-v1\nio.github.linhui0813byte.gymcoach\n" + n + "\n4\n"
                        + "0".repeat(64) + "\nHistorical release";
                Signature signer = Signature.getInstance("SHA256withRSA");
                signer.initSign((PrivateKey) store.getKey("gymcoach", password));
                signer.update(payload.getBytes(UTF_8));
                Files.writeString(root.resolve("seed" + n),
                        Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload);
            }
            return;
        }
        int n = Integer.parseInt(args[1]);
        Path dir = root.resolve("history").resolve(args[1]);
        var cert = store.getCertificate("gymcoach");
        Update next = Update.parse(Files.readAllBytes(dir.resolve("update-v2.txt")), cert.getPublicKey());
        String label = Files.readString(root.resolve("name"));
        if (!next.name.equals(label) || !next.notes.equals(Files.readString(root.resolve("notes")))
                || next.code != n || !next.newerThan(5) || !next.newerThan(n - 1)
                || next.newerThan(n) || next.newerThan(n + 1)
                || !Update.display(next.name, n).equals("Build " + n + " • " + label))
            throw new AssertionError("Wrong update offer");
        next.checkArchive(n - 1, Update.APP, n, label, false, cert.getEncoded(), new byte[][]{cert.getEncoded()});
    }
}
