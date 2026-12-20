package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.CertificateFactory;
import java.util.*;
import java.util.zip.*;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

public final class MigrationTest {
    static ResourceManifest read(ZipFile z, PublicKey key) throws Exception {
        try (InputStream in=z.getInputStream(z.getEntry("assets/resources.txt"))) {
            return ResourceManifest.verify(ResourceManifest.read(in),key);
        }
    }
    public static void main(String[] args) throws Exception {
        Path base = Path.of(args[0]);
        PublicKey key;
        try (var in = Files.newInputStream(Path.of(args[3]))) {
            key = CertificateFactory.getInstance("X.509").generateCertificate(in).getPublicKey();
        }
        ResourceStore.Job job = new ResourceStore.Job();
        ResourceStore.Source offline = a -> {throw new AssertionError("unexpected download");};
        ResourceStore store = new ResourceStore(base.resolve("bridge"),key);
        ResourceManifest target;
        try (ZipFile bridge = new ZipFile(args[1]); ZipFile light = new ZipFile(args[2])) {
            ResourceManifest from = read(bridge,key);
            target = read(light,key);
            from.checkVersion(target);
            ResourceStore.Plan empty = store.plan(from,job);
            System.out.println("Clean install: " + empty.missing.size() + " files / " + empty.bytes + " bytes");
            store.apply(empty,a -> bridge.getInputStream(bridge.getEntry("assets/media/illustrations/"+a.path)),job);
        }
        store = new ResourceStore(base.resolve("bridge"),key);
        store.apply(store.plan(target,job),offline,job);
        System.out.println("Bridge -> lightweight: " + target.byHash.size() + " reused offline, 0 bytes");
        Path direct = base.resolve("direct");
        ResourceStore skipped = new ResourceStore(direct,key);
        ResourceStore.Plan first = skipped.plan(target,job);
        check(first.missing.size()==target.byHash.size(),"skipped bridge must work without previous assets");
        Path old = Path.of(args[4].isEmpty() ? args[1] : args[4]);
        try (var in = Files.newInputStream(old)) { skipped.importApk(first, in, job); }
        check(skipped.current()==null, "partial migration published before activation");
        ResourceStore.Plan reused = skipped.plan(target,job);
        System.out.println("Archive " + old.getFileName() + ": " + reused.reused() + " reused / " + reused.bytes + " bytes remaining");
        if (old.toString().equals(args[1])) check(reused.bytes==0,"bridge import");
        if (reused.bytes==0) skipped.apply(reused,offline,job);
        check(!Files.exists(direct.resolve("partial")), "left migration scratch");
    }
}
