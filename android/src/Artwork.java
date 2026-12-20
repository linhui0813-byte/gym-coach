package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import java.util.function.Consumer;
import android.widget.Button;
import android.widget.Toast;
import java.io.*;
import java.nio.file.Path;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;

/** One worker per activity; the durable gate serializes eligible catalog requests across activities. */
final class Artwork {
    private static final int PICK = 73;
    private final Activity host;
    private final Button banner;
    private final Illustrations pictures;
    private final Consumer<ResourceManifest> redraw;
    private final Set<String> ids;
    private final Path directory;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private ResourceStore.Job active;
    private AlertDialog dialog;
    private boolean stopped, closed;
    private boolean retryCheck;
    private String visible;
    private volatile boolean healthy;
    private enum Mode { FOREGROUND, LOCAL, IMPORT, DOWNLOAD }

    Artwork(Activity host, Button banner, Illustrations pictures, Set<String> ids, Path directory, Consumer<ResourceManifest> redraw) {
        this.host=host; this.banner=banner; this.pictures=pictures; this.ids=ids;
        this.directory=directory; this.redraw=redraw;
        banner.setOnClickListener(v -> {
            if (active!=null) cancel();
            else start(retryCheck ? Mode.FOREGROUND : Mode.LOCAL,null,true);
        });
    }
    void resume() {
        if (closed || active!=null) return;
        stopped=false;
        start(Mode.FOREGROUND,null,false);
    }
    void check() { if (active==null) start(Mode.LOCAL,null,true); }
    void pick() {
        cancel();
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        try { host.startActivityForResult(intent,PICK); }
        catch (RuntimeException error) { notice("Couldn’t open the file picker."); }
    }
    boolean result(int request, int result, Intent data) {
        if (request!=PICK) return false;
        stopped=false;
        if (result==Activity.RESULT_OK && data!=null && data.getData()!=null
                && "content".equals(data.getData().getScheme())) start(Mode.IMPORT,data.getData(),true);
        else resume();
        return true;
    }
    private void notice(String text) { Toast.makeText(host,text,Toast.LENGTH_LONG).show(); }
    private void label(String text) {
        banner.setVisibility(text==null ? Button.GONE : Button.VISIBLE);
        banner.setText(text);
    }
    private void cancel() {
        if (active!=null) {
            active.cancel(); active=null;
            label("Illustrations • Retry");
        }
        if (dialog!=null) { dialog.dismiss(); dialog=null; }
    }
    void stop() { stopped=true; cancel(); }
    void close() { closed=true; stop(); worker.shutdownNow(); }
    private void post(ResourceStore.Job job, Runnable action) {
        host.runOnUiThread(() -> { if (!closed && !stopped && active==job) action.run(); });
    }
    private static String size(long n) {
        if (n<1000000) return String.format(Locale.getDefault(),"%,d bytes", n);
        return String.format(Locale.getDefault(),"%.2f MB",n/1000000.0);
    }
    private void start(Mode mode, Uri uri, boolean interactive) {
        if (closed || stopped) return;
        cancel();
        ResourceStore.Job job = new ResourceStore.Job();
        active=job;
        retryCheck=false;
        if (interactive) label("Checking illustrations… • Cancel");
        final int[] last={-1};
        job.progress=(done,total) -> {
            int percent=(int)(done*100/total);
            if (percent==last[0]) return;
            last[0]=percent;
            post(job, () -> label((mode==Mode.DOWNLOAD || mode==Mode.FOREGROUND ? "Updating " : "Saving ")
                    + percent + "% of " + size(total) + " • Cancel"));
        };
        worker.execute(() -> {
            try { run(job,mode,uri,interactive); }
            catch (Exception error) {
                post(job, () -> {
                    active=null;
                    label("Illustrations • Retry");
                    if (error instanceof ResourceStore.SpaceException) notice("Not enough storage. Free space and retry.");
                    else if (error instanceof GeneralSecurityException) notice("Illustration verification failed. Nothing was activated.");
                    else if (mode==Mode.IMPORT) notice("Couldn’t import that APK. Choose a local Gym Coach APK or retry setup.");
                    else notice("Couldn’t finish. Check your connection and storage. Existing illustrations remain available.");
                });
            }
        });
    }
    private boolean online() {
        ConnectivityManager cm = host.getSystemService(ConnectivityManager.class);
        NetworkCapabilities network = cm.getNetworkCapabilities(cm.getActiveNetwork());
        return network != null && network.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && network.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }
    private void display(ResourceManifest m) {
        if (m==null || m.identity.equals(visible)) return;
        visible=m.identity;
        pictures.activate(m);
        redraw.accept(m);
    }
    private void run(ResourceStore.Job job, Mode mode, Uri uri, boolean interactive) throws Exception {
        PublicKey key=Updater.installedKey(host);
        ResourceStore store=new ResourceStore(directory,key);
        ResourceManifest current=store.current();
        if (current!=null) post(job, () -> display(current));
        ResourceManifest seed;
        try (InputStream in=host.getAssets().open("resources.txt")) {
            seed=ResourceManifest.verify(ResourceManifest.read(in),key);
        }
        if (!seed.catalog.equals(ResourceManifest.catalogId(ids))) throw new GeneralSecurityException();
        ResourceManifest local=current==null ? store.offered(seed) : current;
        if (local.version<seed.version) local=seed;
        seed.checkVersion(local);
        ResourceHttp http=new ResourceHttp(job);
        ResourceStore.Source embedded=a -> host.getAssets().open("media/illustrations/"+a.path);
        // On a warm return, do not hash 150 MB just to discover the deadline is still in the future.
        if (mode==Mode.FOREGROUND && !interactive && healthy && current!=null
                && local.identity.equals(current.identity)) {
            try {
                CatalogSync sync=new CatalogSync(directory,store,System::currentTimeMillis);
                ResourceStore.Plan result=sync.foreground(online(),local,() -> http.latest(key),http,job);
                post(job, () -> {
                    active=null;
                    if (result!=null) { visible=null; display(result.target); }
                    label(null);
                });
            } catch (Exception error) {
                job.check();
                post(job, () -> paused(false));
            }
            return;
        }
        ResourceStore.Plan plan=store.plan(local,job);
        boolean bridge=plan.bytes>0 && local.identity.equals(seed.identity)
                && host.getAssets().list("media/illustrations").length>0;
        if (bridge || (plan.bytes==0 && (current==null || !current.identity.equals(local.identity)))) {
            store.apply(plan,embedded,job);
            ResourceManifest migrated=local;
            post(job, () -> { display(migrated); label(null); });
            plan=store.plan(local,job);
        }
        if (mode==Mode.IMPORT && plan.bytes>0) {
            try (InputStream in=host.getContentResolver().openInputStream(uri)) {
                if (in==null) throw new IOException();
                job.interruptWith(() -> { try { in.close(); } catch (IOException ignored) {} });
                try { store.importApk(plan,in,job); } finally { job.clearInterrupt(); }
            }
            plan=store.plan(local,job);
        }
        healthy=plan.bytes==0;
        if (mode==Mode.FOREGROUND) {
            CatalogSync sync=new CatalogSync(directory,store,System::currentTimeMillis);
            ResourceStore.Plan checked;
            try { checked=sync.foreground(online(),local,() -> http.latest(key),http,job); }
            catch (Exception failed) {
                job.check();
                // A missing feed must never block setup from the APK or disable existing resources.
                if (plan.bytes==0) {
                    post(job, () -> paused(interactive));
                    return;
                }
                checked=null;
            }
            if (checked!=null) {
                if (store.current()!=null) {
                    ResourceManifest next=checked.target;
                    post(job, () -> { active=null; healthy=true; visible=null; display(next); label(null); });
                    return;
                }
                plan=checked;
            } else if (interactive && plan.bytes==0) {
                post(job, () -> notice("The catalog will check again on an eligible online opening."));
            }
        }
        if (plan.bytes>0 && mode!=Mode.DOWNLOAD) {
            ResourceStore.Plan offer=plan;
            post(job, () -> { if (current==null) redraw.accept(offer.target); offer(offer,interactive); });
            return;
        }
        if (mode!=Mode.FOREGROUND) store.apply(plan,http,job);
        ResourceManifest ready=plan.target;
        post(job, () -> {
            active=null;
            if (mode!=Mode.FOREGROUND) visible=null;
            healthy=true;
            display(ready); label(null);
            if ((interactive && mode!=Mode.FOREGROUND) || bridge) notice("Illustrations ready offline.");
        });
    }
    private void paused(boolean interactive) {
        active=null; retryCheck=true;
        if (banner.getVisibility()==Button.VISIBLE) label("Catalog update paused • Retry");
        if (interactive) notice("Couldn’t update the catalog. Your offline library is available.");
    }
    private void offer(ResourceStore.Plan plan, boolean interactive) {
        active=null;
        String estimate=size(plan.bytes);
        label("Set up illustrations • " + estimate);
        if (!interactive) return;
        dialog=new AlertDialog.Builder(host).setTitle("Offline illustrations")
                .setMessage(plan.missing.size()+" files • "+estimate+"\n\nOnly missing or changed images will download."
                        + " If you saved an older Gym Coach APK, import its images instead. The APK won’t be installed.")
                .setPositiveButton("Download",(d,w) -> start(Mode.DOWNLOAD,null,true))
                .setNeutralButton("Import APK",(d,w) -> pick())
                .setNegativeButton("Later",null).show();
    }
}
