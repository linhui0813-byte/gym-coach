package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.net.URI;
import java.security.*;
import java.nio.ByteBuffer;
import java.util.Base64;
import javax.net.ssl.HttpsURLConnection;

import static java.nio.charset.StandardCharsets.UTF_8;

/** Shared by the Android client and the offline feed tool. */
final class Update {
    static final String APP = "io.github.linhui0813byte.gymcoach";
    static final String LEGACY = "gym-coach-update-v1\n" + APP + "\n";
    static final String HEADER = "gym-coach-update-v2\n" + APP + "\n";
    static final int MAX_MANIFEST = 16384, MAX_APK = 512 * 1024 * 1024;
    final int code, size;
    final String hash, notes, name;
    private final boolean legacy;

    private static final String ROOT = "https://github.com/linhui0813-byte/gym-coach/releases/";
    static final String LATEST = ROOT + "latest/download/update-v2.txt";
    String url() { return ROOT + "download/android-v0.0." + code + "/" + filename(); }

    static String redirect(String from, String location) throws GeneralSecurityException {
        if (location == null || !from.startsWith(ROOT)) throw new GeneralSecurityException("Unexpected redirect");
        if (LATEST.equals(from) && location.startsWith(ROOT)
                && location.substring(ROOT.length()).matches("download/android-v0[.]0[.][1-9][0-9]{0,9}/update-v2[.]txt"))
            return location;
        URI uri = URI.create(location);
        if ("https".equals(uri.getScheme()) && "release-assets.githubusercontent.com".equals(uri.getRawAuthority())
                && uri.getRawFragment() == null && uri.getRawQuery() != null && !uri.getRawQuery().isEmpty()
                && uri.getRawPath().matches("/github-production-release-asset/[0-9]+/[a-fA-F0-9-]{36}"))
            return location;
        throw new GeneralSecurityException("Unexpected redirect");
    }

    static int positive(String value) {
        if (!value.matches("[1-9][0-9]{0,9}")) throw new IllegalArgumentException("Invalid number");
        return Integer.parseInt(value);
    }

    static String hex(byte[] digest) {
        String digits = "0123456789abcdef";
        StringBuilder result = new StringBuilder();
        for (byte b : digest) result.append(digits.charAt((b & 255) >>> 4)).append(digits.charAt(b & 15));
        return result.toString();
    }

    static Update parse(byte[] bytes, PublicKey key) throws IOException, GeneralSecurityException {
        return new Update(verify(bytes, key), false);
    }

    static Update parseLegacy(byte[] bytes, PublicKey key) throws IOException, GeneralSecurityException {
        return new Update(verify(bytes, key), true);
    }

    private static String verify(byte[] bytes, PublicKey key) throws IOException, GeneralSecurityException {
        if (bytes.length > MAX_MANIFEST) throw new IOException("Manifest too large");
        String[] envelope = UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString().split("\n", 2);
        if (envelope.length != 2) throw new IOException("Missing signature");
        byte[] signature = Base64.getDecoder().decode(envelope[0]);
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update(envelope[1].getBytes(UTF_8));
        if (!Base64.getEncoder().encodeToString(signature).equals(envelope[0]) || !verifier.verify(signature))
            throw new SignatureException("Invalid signature");
        return envelope[1];
    }

    static String label(byte[] bytes) throws IOException {
        String value = UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
        if (value.indexOf('\0') >= 0 || value.codePoints().allMatch(c ->
                Character.isWhitespace(c) || Character.isSpaceChar(c) || c == 0x85))
            throw new IOException("Invalid version name");
        return value;
    }

    private Update(String payload, boolean legacy) throws IOException {
        this.legacy = legacy;
        String header = legacy ? LEGACY : HEADER;
        if (!payload.startsWith(header)) throw new IOException("Wrong feed");
        int count = legacy ? 4 : 5;
        String[] fields = payload.substring(header.length()).split("\n", count);
        if (fields.length != count) throw new IOException("Missing fields");
        code = positive(fields[0]);
        size = positive(fields[1]);
        hash = fields[2];
        name = legacy ? "0.0." + code : label(Base64.getDecoder().decode(fields[3]));
        if (!legacy && !Base64.getEncoder().encodeToString(name.getBytes(UTF_8)).equals(fields[3]))
            throw new IOException("Invalid version encoding");
        notes = fields[count - 1];
        if (size > MAX_APK || !hash.matches("[0-9a-f]{64}") || notes.trim().isEmpty()
                || notes.indexOf('\0') >= 0) throw new IOException("Invalid update");
    }

    String filename() { return filename(code, legacy); }
    static String filename(int code, boolean legacy) { return "Gym-Coach-" + (legacy ? "0.0." : "") + code + ".apk"; }
    static String display(String name, long code) { return "Build " + code + " • " + name; }
    boolean newerThan(long installed) { return code > installed; }

    void checkArchive(long installed, String app, long version, String manifestName, boolean unsafe,
                      byte[] current, byte[][] signers)
            throws GeneralSecurityException {
        if (!newerThan(installed) || !APP.equals(app) || version != code || unsafe
                || !name.equals(manifestName) || signers.length != 1
                || current.length == 0 || !MessageDigest.isEqual(current, signers[0]))
            throw new GeneralSecurityException("Archive does not match");
    }

    static final class Transfer {
        interface Progress { void percent(int value); }
        interface Open { HttpsURLConnection connect(String url) throws IOException; }

        void fetch(OutputStream out, Update expected, Progress progress) throws IOException, GeneralSecurityException {
            // This standalone client never installs or uses a process-wide cookie jar.
            if (java.net.CookieHandler.getDefault() != null) throw new GeneralSecurityException("Cookies enabled");
            fetch(out, expected, progress, url -> (HttpsURLConnection) URI.create(url).toURL().openConnection());
        }

        void fetch(OutputStream out, Update expected, Progress progress, Open open)
                throws IOException, GeneralSecurityException {
            String url = expected == null ? LATEST : expected.url();
            long start = System.nanoTime();
            for (int hop = 0; hop <= 2; hop++) {
                String location = request(open.connect(url), out, expected, progress, start);
                if (location == null) return;
                url = redirect(url, location);
            }
            throw new GeneralSecurityException("Too many redirects");
        }

        private volatile boolean cancelled;
        private volatile HttpsURLConnection active;

        void cancel() {
            cancelled = true;
            HttpsURLConnection connection = active;
            if (connection != null) new Thread(connection::disconnect).start();
        }

        private void check(long start, int seconds) throws InterruptedIOException {
            if (cancelled || System.nanoTime() - start > seconds * 1_000_000_000L)
                throw new InterruptedIOException();
        }

        // A null expected update denotes the small, signed metadata request.
        void read(HttpsURLConnection http, OutputStream out, Update expected)
                throws IOException, GeneralSecurityException {
            if (request(http, out, expected, n -> {}, System.nanoTime()) != null)
                throw new IOException("Unexpected redirect");
        }

        private String request(HttpsURLConnection http, OutputStream out, Update expected, Progress progress, long start)
                throws IOException, GeneralSecurityException {
            int limit = expected == null ? MAX_MANIFEST : expected.size;
            int seconds = expected == null ? 45 : 900;
            active = http;
            try {
                check(start, seconds);
                http.setInstanceFollowRedirects(false);
                http.setUseCaches(false);
                http.setConnectTimeout(10000);
                http.setReadTimeout(20000);
                http.setRequestProperty("Accept-Encoding", "identity");
                int status = http.getResponseCode();
                if (status == 302) {
                    String location = http.getHeaderField("Location");
                    if (location == null) throw new IOException("Missing redirect");
                    return location;
                }
                if (status != 200) throw new IOException("Update unavailable");
                long length = http.getContentLengthLong();
                if (length > limit || (expected != null && length >= 0 && length != limit))
                    throw new GeneralSecurityException("Unexpected size");
                MessageDigest sha = MessageDigest.getInstance("SHA-256");
                int total = 0, last = -1;
                try (InputStream in = http.getInputStream()) {
                    byte[] buffer = new byte[65536];
                    for (int n; (n = in.read(buffer)) != -1;) {
                        check(start, seconds);
                        total += n;
                        if (total > limit) throw new GeneralSecurityException("Response too large");
                        sha.update(buffer, 0, n);
                        out.write(buffer, 0, n);
                        int percent = (int) (100L * total / limit);
                        if (expected != null && last != percent) progress.percent(last = percent);
                    }
                }
                check(start, seconds);
                if (expected != null && (total != limit || !expected.hash.equals(hex(sha.digest()))))
                    throw new GeneralSecurityException("Damaged download");
                return null;
            } finally {
                active = null;
                http.disconnect();
            }
        }
    }
}
