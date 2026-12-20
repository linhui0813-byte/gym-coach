package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.ByteBuffer;
import java.security.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Exact signed wire format shared with the offline release tooling. */
final class ResourceManifest {
    static final int LIMIT = 1024 * 1024;
    static final String RAW = "https://raw.githubusercontent.com/linhui0813-byte/gym-coach/";
    static final String LATEST = RAW + "android-catalog/resources.txt";
    final int version;
    final String catalog, identity;
    final Map<String, Asset> entries, byHash;
    final List<Asset> exercises;
    private final byte[] envelope;

    static final class Asset {
        final String id, path, hash, url;
        final int size, order;
        final String group, name, equipment, muscles;
        private static String text(String value, int max) throws IOException {
            require(value.length() <= 4 * max);
            byte[] raw = Base64.getDecoder().decode(value);
            require(Base64.getEncoder().encodeToString(raw).equals(value));
            String decoded = UTF_8.newDecoder().decode(ByteBuffer.wrap(raw)).toString();
            require(!decoded.trim().isEmpty() && decoded.length() <= max && decoded.indexOf(0)<0);
            return decoded;
        }
        Asset(String row) throws IOException {
            String[] fields = row.split("\t", -1);
            require(fields.length >= 10 && fields.length <= 21);
            order = Update.positive(fields[5]);
            group = fields[6];
            require(group.matches("back|chest|shoulders|arms|legs|core|glutes"));
            name = text(fields[7],160);
            equipment = text(fields[8],100);
            List<String> labels = new ArrayList<>();
            for (int i=9; i<fields.length; i++) labels.add(text(fields[i],80));
            muscles = String.join(", ",labels);
            id = fields[0]; path = fields[1]; hash = fields[2]; url = fields[4];
            require(id.length() <= 200 && id.matches("[a-z0-9-]+:[1-9][0-9]*:[1-9][0-9]*|spike-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}"));
            if (path.equals("-")) {
                require(hash.equals("-") && fields[3].equals("0") && url.equals("-"));
                size = 0;
                return;
            }
            size = Update.positive(fields[3]);
            require(size <= 16 * 1024 * 1024 && hash.matches("[a-f0-9]{64}"));
            require(path.equals(id.replace(':', '_') + "/v1-" + hash.substring(0,12) + ".png"));
            require(url.startsWith(RAW) && url.length() >= RAW.length() + 40);
            String commit = url.substring(RAW.length(), RAW.length() + 40);
            require(commit.matches("[a-f0-9]{40}") && url.equals(RAW + commit + "/content/illustration-assets/" + path));
        }
    }

    static byte[] read(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        for (int n; (n = input.read(buf)) != -1;) {
            require(bytes.size() + n <= LIMIT);
            bytes.write(buf, 0, n);
        }
        return bytes.toByteArray();
    }

    static ResourceManifest verify(byte[] bytes, PublicKey key) throws IOException, GeneralSecurityException {
        require(bytes.length <= LIMIT);
        byte[] snapshot = bytes.clone();
        int i = 0;
        while (i < snapshot.length && snapshot[i] != '\n') i++;
        require(i > 0 && i <= 2048 && i < snapshot.length - 1);
        String line = new String(snapshot, 0, i, UTF_8);
        byte[] signature = Base64.getDecoder().decode(line);
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update(snapshot, i + 1, snapshot.length - i - 1);
        if (!Base64.getEncoder().encodeToString(signature).equals(line) || !verifier.verify(signature))
            throw new SignatureException("Invalid illustration signature");
        return new ResourceManifest(snapshot, i + 1);
    }

    static String catalogId(Collection<String> ids) throws GeneralSecurityException {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (String id : new TreeSet<>(ids)) digest.update((id + "\n").getBytes(UTF_8));
        return Update.hex(digest.digest());
    }

    private ResourceManifest(byte[] signed, int start) throws IOException, GeneralSecurityException {
        envelope = signed;
        identity = Update.hex(MessageDigest.getInstance("SHA-256").digest(signed));
        String body = UTF_8.newDecoder().decode(ByteBuffer.wrap(signed, start, signed.length-start)).toString();
        String[] rows = body.split("\n", 1007);
        require(rows.length >= 6 && rows[0].equals("gym-coach-illustrations-v1") && rows[1].equals(Update.APP));
        version = Update.positive(rows[2]); catalog = rows[3];
        require(catalog.matches("[0-9a-f]{64}") && rows[rows.length-1].isEmpty());
        int count = rows[4].equals("0") ? 0 : Update.positive(rows[4]);
        require(count <= 1000 && count == rows.length - 6);
        Map<String, Asset> ids = new LinkedHashMap<>(), unique = new LinkedHashMap<>();
        Asset[] ordered = new Asset[count];
        String last = "";
        for (int i = 0; i < count; i++) {
            Asset a = new Asset(rows[i+5]);
            require(a.id.compareTo(last) > 0);
            ids.put(last = a.id, a);
            require(a.order <= count && ordered[a.order-1] == null);
            ordered[a.order-1] = a;
            if (a.size == 0) continue;
            Asset other = unique.put(a.hash, a);
            require(other == null || other.size == a.size);
        }
        require(catalogId(ids.keySet()).equals(catalog));
        exercises = Collections.unmodifiableList(Arrays.asList(ordered));
        ids.values().removeIf(a -> a.size == 0);
        entries = Collections.unmodifiableMap(ids);
        byHash = Collections.unmodifiableMap(unique);
    }

    void write(OutputStream out) throws IOException { out.write(envelope); }
    void checkVersion(ResourceManifest next) throws IOException {
        require(next.version > version || identity.equals(next.identity));
    }
    private static void require(boolean ok) throws IOException {
        if (!ok) throw new IOException("Invalid or incompatible illustration manifest");
    }
}
