package io.github.linhui0813byte.gymcoach;

import com.android.apksig.ApkVerifier;
import com.android.apksig.internal.apk.AndroidBinXmlParser;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.file.*;
import java.security.*;
import java.util.zip.ZipFile;

/** Host only. Inspect typed binary attributes, never parse arbitrary labels from a text dump. */
public final class ApkTool {
    // Framework resource IDs from android.R.attr, independent of the manifest namespace prefix.
    private static final int VERSION_CODE = 0x0101021b, VERSION_NAME = 0x0101021c;

    public static void main(String[] args) throws Exception {
        int code = Update.positive(System.getenv("GC_VERSION_CODE"));
        if (code <= 5) throw new IllegalArgumentException("Build must follow 0.0.5");
        String name = Update.label(Files.readAllBytes(Path.of(args[1])));
        String manifest = switch (args[2]) {
            case "normal" -> name;
            case "legacy" -> "0.0." + code;
            default -> throw new IllegalArgumentException("Unknown APK variant");
        };
        if (args[0].equals("link")) {
            // AAPT interprets resource references and backslash escapes even in --version-name.
            String literal = manifest.replace("\\", "\\\\").replace("@", "\\@").replace("?", "\\?");
            var command = new ProcessBuilder(java.util.Arrays.copyOfRange(args, 3, args.length));
            command.command().add("--version-name");
            command.command().add(literal);
            if (command.inheritIO().start().waitFor() != 0) throw new IOException("Link failed");
        } else if (args[0].equals("verify")) {
            verify(Path.of(args[3]), code, manifest, name, System.getenv("GC_SIGNER_SHA256"));
        } else throw new IllegalArgumentException("Unknown operation");
    }

    static void verify(Path apk, int code, String manifest, String label, String fingerprint) throws Exception {
        var result = new ApkVerifier.Builder(apk.toFile()).build().verify();
        var certs = result.getSignerCertificates();
        if (!result.isVerified() || certs.size() != 1 || !Update.hex(MessageDigest.getInstance("SHA-256")
                .digest(certs.getFirst().getEncoded())).equals(fingerprint))
            throw new GeneralSecurityException("APK signer mismatch");
        try (var zip = new ZipFile(apk.toFile())) {
            if (!label.equals(Update.label(zip.getInputStream(zip.getEntry("assets/version.txt")).readAllBytes())))
                throw new GeneralSecurityException("Installed label mismatch");
            var xml = new AndroidBinXmlParser(ByteBuffer.wrap(
                    zip.getInputStream(zip.getEntry("AndroidManifest.xml")).readAllBytes()));
            String app = null, version = null;
            int build = 0;
            while (xml.next() != AndroidBinXmlParser.EVENT_END_DOCUMENT) {
                if (xml.getEventType() != AndroidBinXmlParser.EVENT_START_ELEMENT) continue;
                for (int i = 0; i < xml.getAttributeCount(); i++) {
                    String key = xml.getAttributeName(i);
                    if (key.equals("versionCodeMajor") || key.equals("debuggable") || key.equals("testOnly"))
                        throw new GeneralSecurityException("Unsafe APK flags");
                    if (xml.getDepth() != 1 || !xml.getName().equals("manifest")) continue;
                    if (key.equals("package") && xml.getAttributeNamespace(i).isEmpty())
                        app = xml.getAttributeStringValue(i);
                    if (xml.getAttributeNameResourceId(i) == VERSION_CODE) build = xml.getAttributeIntValue(i);
                    if (xml.getAttributeNameResourceId(i) == VERSION_NAME
                            && xml.getAttributeValueType(i) == AndroidBinXmlParser.VALUE_TYPE_STRING)
                        version = xml.getAttributeStringValue(i);
                }
            }
            if (!Update.APP.equals(app) || build != code || !manifest.equals(version))
                throw new GeneralSecurityException("APK identity mismatch");
        }
    }
}
