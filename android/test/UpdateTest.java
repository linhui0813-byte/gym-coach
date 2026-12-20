package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.Certificate;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

public final class UpdateTest {
    private static final byte[] APK = {0, 1, 2, 3};
    private static final String APP = "io.github.linhui0813byte.gymcoach";
    private static final String BASE = "https://github.com/linhui0813-byte/gym-coach/releases/";
    private static int passed;
    private static KeyPair keys;
    private static String digest;

    interface Case { void run() throws Exception; }

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError("check " + (passed + 1));
        passed++;
    }

    private static void rejects(Case test) throws Exception {
        try { test.run(); }
        catch (IOException | GeneralSecurityException | IllegalArgumentException expected) { passed++; return; }
        throw new AssertionError("accepted invalid input at check " + (passed + 1));
    }

    private static byte[] sign(String payload) throws Exception {
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(keys.getPrivate());
        signer.update(payload.getBytes(StandardCharsets.UTF_8));
        return (Base64.getEncoder().encodeToString(signer.sign()) + "\n" + payload).getBytes(StandardCharsets.UTF_8);
    }

    private static Update parse(byte[] bytes) throws Exception {
        return Update.parse(bytes, keys.getPublic());
    }

    private static void metadata() throws Exception {
        String payload = "gym-coach-update-v2\n" + APP + "\n2\n4\n" + digest + "\nTmV4dA==\nChanges 💪\nSecond line";
        byte[] bytes = sign(payload);
        Update update = parse(bytes);
        byte[] v1 = sign("gym-coach-update-v1\n" + APP + "\n6\n4\n" + digest + "\nBuild 6");
        rejects(() -> parse(v1));
        rejects(() -> Update.parseLegacy(bytes, keys.getPublic()));
        Update old = Update.parseLegacy(v1, keys.getPublic());
        check(old.name.equals("0.0.6") && old.url().equals(BASE + "download/android-v0.0.6/Gym-Coach-0.0.6.apk"));
        old.checkArchive(5, APP, 6, "0.0.6", false, new byte[]{1}, new byte[][]{{1}});
        rejects(() -> old.checkArchive(5, APP, 6, "Next", false, new byte[]{1}, new byte[][]{{1}}));
        check(update.code == 2 && update.size == 4 && update.notes.equals("Changes 💪\nSecond line"));
        check(update.filename().equals("Gym-Coach-2.apk"));
        for (int i = 0; i < bytes.length; i++) {
            byte[] mutation = bytes.clone();
            mutation[i] ^= 1;
            rejects(() -> parse(mutation));
        }
        rejects(() -> Update.parse(bytes, key().getPublic()));
        rejects(() -> parse(new byte[0]));
        rejects(() -> parse(new byte[16385]));
        for (String bad : new String[]{payload.replace(APP, "coach.spike.debug"), payload.replace("v2", "v1"),
                payload.replace("TmV4dA==", "IA=="), payload.replace("TmV4dA==", "AA=="),
                payload.replace("TmV4dA==", "/w=="), payload.replace("TmV4dA==", "TmV4dA"),
                payload.replace(digest, digest.toUpperCase(Locale.ROOT)), payload.replace(digest, "../other.apk"),
                payload.replace(digest, digest.substring(1)), payload.substring(0, payload.indexOf("Changes")) + "   ",
                payload.replace("\n4\n", "\n0\n"), payload.replace("\n4\n", "\n536870913\n"),
                payload.replace("\n2\n", "\n2147483648\n"), payload.replace("\n2\n", "\n01\n")}) {
            rejects(() -> parse(sign(bad)));
        }
        String versioned = BASE + "download/android-v0.0.2/update-v2.txt";
        String cdn = "https://release-assets.githubusercontent.com/github-production-release-asset/123/01234567-89ab-cdef-0123-456789abcdef?sig=example&jwt=x";
        check(Update.LATEST.equals(BASE + "latest/download/update-v2.txt"));
        check(update.url().equals(BASE + "download/android-v0.0.2/Gym-Coach-2.apk"));
        check(Update.redirect(Update.LATEST, versioned).equals(versioned));
        check(Update.redirect(versioned, cdn).equals(cdn));
        check(Update.redirect(update.url(), cdn).equals(cdn));
        Response latest = new Response(new byte[0]), asset = new Response(new byte[0]);
        latest.status = asset.status = 302;
        latest.location = versioned;
        asset.location = cdn;
        Response data = new Response(bytes);
        Map<String, Response> route = new HashMap<>();
        route.put(Update.LATEST, latest);
        route.put(versioned, asset);
        route.put(cdn, data);
        ByteArrayOutputStream downloaded = new ByteArrayOutputStream();
        new Update.Transfer().fetch(downloaded, null, n -> {}, route::remove);
        check(route.isEmpty() && latest.closed && asset.closed && data.closed);
        check(parse(downloaded.toByteArray()).hash.equals(digest));
        route.put(update.url(), asset);
        route.put(cdn, new Response(APK));
        downloaded.reset();
        List<Integer> progress = new ArrayList<>();
        new Update.Transfer().fetch(downloaded, update, progress::add, route::remove);
        check(route.isEmpty() && Arrays.equals(APK, downloaded.toByteArray()));
        check(progress.get(progress.size() - 1) == 100);
        rejects(() -> Update.redirect(cdn, cdn));
        rejects(() -> Update.redirect(update.url(), versioned));
        for (String bad : new String[]{versioned.replace("update-v2", "update"), versioned + "?x", versioned.replace("android-", ""),
                versioned.replace("gym-coach", "another"), versioned.replace("2/", "02/"),
                cdn.replace("https:", "http:"), cdn.replace(".com/", ".com:443/"),
                cdn.replace(".com/", ".com.evil/"), cdn.replace("https://", "https://user@"),
                cdn.replace("/123/", "/../"), cdn + "#x", cdn.split("[?]")[0]}) {
            rejects(() -> Update.redirect(Update.LATEST, bad));
        }
    }

    private static void identity(Update update) throws Exception {
        byte[] cert = {1}, other = {2};
        byte[][] same = {cert};
        update.checkArchive(1, APP, 2, "Next", false, cert, same);
        rejects(() -> update.checkArchive(1, APP, 2, "0.0.2", false, cert, same));
        rejects(() -> update.checkArchive(1, APP, 2, "Next", true, cert, same));
        for (int installed = 1; installed < 32; installed++) {
            check(update.newerThan(installed) == (installed < 2));
        }
        rejects(() -> update.checkArchive(2, APP, 2, "Next", false, cert, same));
        rejects(() -> update.checkArchive(3, APP, 2, "Next", false, cert, same));
        rejects(() -> update.checkArchive(1, APP, 3, "Next", false, cert, same));
        rejects(() -> update.checkArchive(1, APP, (1L << 32) + 2, "Next", false, cert, same));
        rejects(() -> update.checkArchive(1, "coach.spike.debug", 2, "Next", false, cert, same));
        rejects(() -> update.checkArchive(1, APP, 2, "Next", false, cert, new byte[][]{other}));
        rejects(() -> update.checkArchive(1, APP, 2, "Next", false, cert, new byte[][]{cert, other}));
        rejects(() -> update.checkArchive(1, APP, 2, "Next", false, cert, new byte[0][]));
    }

    private static class Response extends HttpsURLConnection {
        final InputStream body;
        int status = 200, length = -1;
        boolean closed;
        String location;
        public String getHeaderField(String name) { return "Location".equals(name) ? location : null; }
        Response(byte[] data) throws Exception { this(new ByteArrayInputStream(data)); }
        Response(InputStream in) throws Exception { super(new URL(BASE)); body = in; }
        public int getResponseCode() { return status; }
        public long getContentLengthLong() { return length; }
        public InputStream getInputStream() { return body; }
        public void disconnect() { closed = true; }
        public void connect() {}
        public boolean usingProxy() { return false; }
        public String getCipherSuite() { return null; }
        public Certificate[] getLocalCertificates() { return null; }
        public Certificate[] getServerCertificates() { return null; }
    }

    private static void streaming(Update update) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Response ok = new Response(APK);
        new Update.Transfer().read(ok, out, update);
        check(Arrays.equals(out.toByteArray(), APK) && ok.closed && !ok.getInstanceFollowRedirects());
        check(ok.getConnectTimeout() > 0 && ok.getReadTimeout() > 0);
        for (int status : new int[]{206, 301, 302, 307, 308, 403, 500}) {
            Response error = new Response(APK);
            error.status = status;
            out.reset();
            rejects(() -> new Update.Transfer().read(error, out, update));
            check(error.closed && out.size() == 0);
        }
        Response mismatch = new Response(APK);
        mismatch.length = 5;
        rejects(() -> new Update.Transfer().read(mismatch, out, update));
        for (byte[] bad : new byte[][]{{}, {0,1,2}, {0,1,2,3,4}, {0,1,2,4}}) {
            rejects(() -> new Update.Transfer().read(new Response(bad), out, update));
        }
        rejects(() -> new Update.Transfer().read(new Response(new byte[16385]), out, null));
        rejects(() -> new Update.Transfer().read(new Response(new InputStream() {
            public int read() throws IOException { throw new java.net.SocketTimeoutException(); }
        }), out, update));
        Update.Transfer task = new Update.Transfer();
        Response cancelled = new Response(new ByteArrayInputStream(APK) {
            @Override public int read(byte[] b, int off, int len) {
                task.cancel();
                return super.read(b, off, len);
            }
        });
        out.reset();
        rejects(() -> task.read(cancelled, out, update));
        check(cancelled.closed && out.size() == 0);
        rejects(() -> task.read(new Response(APK), out, update));
    }

    private static KeyPair key() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        return generator.generateKeyPair();
    }

    public static void main(String[] args) throws Exception {
        keys = key();
        digest = String.format("%064x", new java.math.BigInteger(1, MessageDigest.getInstance("SHA-256").digest(APK)));
        check(APP.equals(Update.APP));
        metadata();
        Update update = parse(sign("gym-coach-update-v2\n" + APP + "\n2\n4\n" + digest + "\nTmV4dA==\nNext"));
        identity(update);
        streaming(update);
        System.out.println(passed + " updater checks passed");
    }
}
