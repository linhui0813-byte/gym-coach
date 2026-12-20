package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.net.*;
import java.security.cert.Certificate;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import static io.github.linhui0813byte.gymcoach.ResourceTest.*;

final class ResourceHttpTest {
    private static final class Response extends HttpsURLConnection {
        final int status;
        final String redirect;
        final byte[] body;
        boolean closed;
        Response(int status,String location,byte[] data) throws IOException {
            super(URI.create(ResourceManifest.LATEST).toURL());
            this.status=status; redirect=location; body=data;
        }
        public void disconnect() { closed=true; }
        public void connect() {}
        public boolean usingProxy() { return false; }
        public String getCipherSuite() { return null; }
        public Certificate[] getLocalCertificates() { return null; }
        public Certificate[] getServerCertificates() { return null; }
        public int getResponseCode() { return status; }
        public String getHeaderField(String name) { return "Location".equals(name) ? redirect : null; }
        public long getContentLengthLong() { return body.length; }
        public InputStream getInputStream() { return new ByteArrayInputStream(body); }
    }
    public static void main(String[] args) throws Exception {
        String versioned=ResourceManifest.LATEST.replace("latest/download/","download/android-v0.0.99/");
        String cdn="https://release-assets.githubusercontent.com/github-production-release-asset/1/01234567-89ab-cdef-0123-456789abcdef?sig=test";
        byte[] b=sign(payload(1,Map.of(id(1),image(1))));
        Map<String,Response> route=new HashMap<>();
        route.put(ResourceManifest.LATEST,new Response(200,null,b));
        ResourceStore.Job job=new ResourceStore.Job();
        ResourceHttp client=new ResourceHttp(job,route::remove);
        ResourceManifest m=client.latest(keys.getPublic());
        check(route.isEmpty() && m.version==1,"signed static feed");
        ResourceManifest.Asset a=m.entries.get(id(1));
        for (String bad : List.of(versioned.replace("https:","http:"),cdn.replace(".com/",".com.evil/"),
                versioned.replace("resources.txt","update.txt"),versioned+"?q=x",versioned.replace("99","099"))) {
            route.put(ResourceManifest.LATEST,new Response(302,bad,b));
            rejects(() -> client.latest(keys.getPublic()));
        }
        for (int status : new int[]{206,302,404,503}) {
            route.put(a.url,new Response(status,cdn,image(1)));
            rejects(() -> client.open(a));
        }
        route.put(a.url,new Response(200,null,image(2)));
        rejects(() -> client.open(a));
        Response ok=new Response(200,null,image(1)); route.put(a.url,ok);
        try (InputStream in=client.open(a)) { check(hash(in.readAllBytes()).equals(a.hash),"HTTPS body"); }
        check(ok.closed && !ok.getInstanceFollowRedirects() && ok.getReadTimeout()>0,"connection policy");
        job.cancel(); rejects(() -> client.open(a));
        System.out.println("Simulated HTTPS: verified static feed, no redirects, raw image, origin, size, status, cancellation");
    }
}
