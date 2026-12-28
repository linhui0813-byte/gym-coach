package io.github.linhui0813byte.gymcoach;

import java.nio.file.*;
import java.security.*;
import java.security.cert.CertificateFactory;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import static java.nio.file.StandardOpenOption.CREATE_NEW;

/** Installed offline with the reviewed FeedTool and ApkTool. No child processes. */
public final class Delivery {
    private static void check(boolean ok) throws GeneralSecurityException {
        if (!ok) throw new GeneralSecurityException("Delivery identity or history mismatch");
    }
    public static void main(String[] args) throws Exception {
        String op = args[0];
        Path history = Path.of(args[1]);
        int code = Update.positive(args[2]);
        String label = "0.0." + code;
        String notes = "Gym Coach Android update: " + args[3] + " at " + args[4];
        var factory = CertificateFactory.getInstance("X.509");
        var cert = factory.generateCertificate(new java.io.ByteArrayInputStream(Files.readAllBytes(Path.of(args[5]))));
        var digest = MessageDigest.getInstance("SHA-256");
        String fingerprint = System.getenv("GC_SIGNER_SHA256");
        check(Update.hex(digest.digest(cert.getEncoded())).equals(fingerprint));
        var pub = cert.getPublicKey();
        var head = FeedTool.previous(history, pub); // also verifies all intervening signed pairs
        var lock = history.resolve(".staging");
        Path target = history.resolve(Integer.toString(code));
        if (op.equals("check")) {
            check(head.code() == code - 1 && !Files.exists(target, LinkOption.NOFOLLOW_LINKS));
            return;
        }
        if (op.equals("advance")) {
            check(head.code() == code - 1);
            var dir = lock.resolve("release");
            var apk = dir.resolve(Update.filename(code));
            ApkTool.verify(apk, code, label, fingerprint);
            byte[] bytes = Files.readAllBytes(apk);
            String payload = Update.HEADER + code + "\n" + bytes.length + "\n" + Update.hex(digest.digest(bytes))
                    + "\n" + Base64.getEncoder().encodeToString(label.getBytes(UTF_8)) + "\n" + notes;
            char[] pass = Files.readAllLines(Path.of(System.getenv("GC_STORE_PASS_FILE"))).getFirst().toCharArray();
            KeyStore store = KeyStore.getInstance(Path.of(System.getenv("GC_KEYSTORE")).toFile(), pass);
            check(cert.equals(store.getCertificate("gymcoach")));
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign((PrivateKey) store.getKey("gymcoach", pass));
            Arrays.fill(pass, '\0');
            signer.update(payload.getBytes(UTF_8));
            Path feed = Files.writeString(dir.resolve("update-v2.txt"),
                Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload, CREATE_NEW);
            FeedTool.verifyRelease(dir, code, pub, head.catalog());
            FeedTool.advance(dir, target, Files.copy(feed, lock.resolve("head.txt")), history.resolve("head.txt"));
        } else check(op.equals("verify") && head.code() == code);
        var current = Update.parse(Files.readAllBytes(history.resolve("head.txt")), pub);
        check(current.name.equals(label) && current.notes.equals(notes) && current.code == code);
    }
}
