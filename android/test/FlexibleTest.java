package io.github.linhui0813byte.gymcoach;

import java.security.*;
import java.util.Base64;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class FlexibleTest {
    public static void main(String[] args) throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair keys = generator.generateKeyPair();
        for (String label : new String[]{"  两次 💪 / ' \" \\ #?  ", "0.0.1", "0.0.1", "@null", "--help"}) {
            String payload = "gym-coach-update-v2\n" + Update.APP + "\n10\n4\n"
                    + String.format("%064x", 1) + "\n"
                    + Base64.getEncoder().encodeToString(label.getBytes(UTF_8)) + "\nChanges";
            Signature signer = Signature.getInstance("SHA256withRSA");
            signer.initSign(keys.getPrivate());
            signer.update(payload.getBytes(UTF_8));
            byte[] bytes = (Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload).getBytes(UTF_8);
            Update update;
            try {
                update = Update.parse(bytes, keys.getPublic());
            } catch (Exception failure) {
                throw new AssertionError("Valid signed flexible release rejected", failure);
            }
            if (!label.equals(update.name) || !update.notes.equals("Changes"))
                throw new AssertionError("Name or notes changed");
            if (!update.url().endsWith("/android-v0.0.10/Gym-Coach-10.apk"))
                throw new AssertionError("Name escaped into URL");
            for (int installed = 1; installed <= 20; installed++) {
                if (update.newerThan(installed) != (installed < 10)) throw new AssertionError("Code ordering");
            }
            if (!update.filename().equals("Gym-Coach-10.apk")) throw new AssertionError("Unsafe path");
        }
        System.out.println("Flexible metadata and code ordering passed");
    }
}
