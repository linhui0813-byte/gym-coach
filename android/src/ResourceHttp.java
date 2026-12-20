package io.github.linhui0813byte.gymcoach;

import java.io.*;
import java.net.*;
import java.security.*;
import javax.net.ssl.HttpsURLConnection;

/** The static catalog and pinned files use the same raw origin. No redirects. */
final class ResourceHttp implements ResourceStore.Source {
    private final ResourceStore.Job job;
    private final Update.Transfer.Open client;
    ResourceHttp(ResourceStore.Job job) {
        this(job, url -> (HttpsURLConnection) URI.create(url).toURL().openConnection());
    }
    ResourceHttp(ResourceStore.Job job, Update.Transfer.Open client) { this.job=job; this.client=client; }

    ResourceManifest latest(PublicKey key) throws IOException, GeneralSecurityException {
        try (InputStream in=request(ResourceManifest.LATEST,-1)) {
            return ResourceManifest.verify(ResourceManifest.read(in), key);
        }
    }
    public InputStream open(ResourceManifest.Asset a) throws IOException { return request(a.url,a.size); }
    private InputStream request(String url, int size) throws IOException {
        if (CookieHandler.getDefault()!=null) throw new IOException("Cookies enabled");
        long start=System.nanoTime();
        job.check();
        HttpsURLConnection connection=client.connect(url);
        boolean handedOff=false;
        try {
            job.interruptWith(connection::disconnect);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Accept-Encoding","identity");
            int status=connection.getResponseCode();
            long length=connection.getContentLengthLong();
            if (status!=200 || (size<0 ? length>ResourceManifest.LIMIT : length>=0 && length!=size))
                throw new IOException("Resource unavailable");
            InputStream stream=new FilterInputStream(connection.getInputStream()) {
                @Override public int read(byte[] b,int offset,int count) throws IOException {
                    job.check();
                    if (System.nanoTime()-start>120_000_000_000L) throw new SocketTimeoutException();
                    return super.read(b,offset,count);
                }
                @Override public void close() throws IOException {
                    try { super.close(); } finally { job.clearInterrupt(); connection.disconnect(); }
                }
            };
            handedOff=true;
            return stream;
        } finally {
            if (!handedOff) { job.clearInterrupt(); connection.disconnect(); }
        }
    }
}
