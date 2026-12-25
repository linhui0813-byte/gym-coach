package io.github.linhui0813byte.gymcoach;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Collections;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.view.View;
import android.widget.ImageView;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Decode only visible rows, off the main thread, near their display resolution. */
final class Illustrations {
    private final Path dir;
    private Map<String,ResourceManifest.Asset> entries = Collections.emptyMap();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(
            2, 2, 0, TimeUnit.SECONDS, new LinkedBlockingQueue<>());
    private final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(
            (int) Math.min(Runtime.getRuntime().maxMemory() / 8, 24 * 1024 * 1024)) {
        @Override protected int sizeOf(String key, Bitmap image) { return image.getAllocationByteCount(); }
    };

    Illustrations(Path dir) { this.dir = dir; }

    void activate(ResourceManifest manifest) {
        entries = manifest == null ? Collections.emptyMap() : manifest.entries;
        cache.evictAll();
    }

    void clear(ImageView view) {
        if (view.getTag() instanceof Runnable) workers.remove((Runnable) view.getTag());
        view.setTag(null);
        view.setImageDrawable(null);
    }

    private static void showStatus(View indicator, String message) {
        indicator.setVisibility(View.VISIBLE);
        if (indicator instanceof TextView) ((TextView) indicator).setText(message);
    }

    void load(ImageView view, View status, String id, int width, int height) {
        clear(view);
        ResourceManifest.Asset asset = entries.get(id);
        if (asset == null) {
            showStatus(status, "No image");
            return;
        }
        String path = asset.hash + ".png";
        String key = path + "@" + width + "x" + height;
        Bitmap hit = cache.get(key);
        if (hit != null) {
            status.setVisibility(View.GONE);
            view.setImageBitmap(hit);
            return;
        }
        showStatus(status, "Loading illustration…");
        Runnable task = new Runnable() {
            @Override public void run() {
                Bitmap bitmap = decode(path, width, height);
                main.post(() -> {
                    // This ListView may have recycled the row for a different exercise.
                    if (workers.isShutdown() || view.getTag() != this || entries.get(id) != asset) return;
                    view.setTag(null);
                    if (bitmap == null) {
                        showStatus(status, "Illustration unavailable");
                    } else {
                        cache.put(key, bitmap);
                        view.setImageBitmap(bitmap);
                        status.setVisibility(View.GONE);
                    }
                });
            }
        };
        view.setTag(task);
        workers.execute(task);
    }

    private Bitmap decode(String path, int width, int height) {
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        try {
            try (InputStream in = Files.newInputStream(dir.resolve(path))) {
                BitmapFactory.decodeStream(in, null, opts);
            }
            if (opts.outWidth <= 0 || opts.outHeight <= 0) return null;
            opts.inSampleSize = 1;
            while (opts.outWidth / (2 * opts.inSampleSize) >= width ||
                    opts.outHeight / (2 * opts.inSampleSize) >= height) {
                opts.inSampleSize *= 2;
            }
            opts.inJustDecodeBounds = false;
            try (InputStream in = Files.newInputStream(dir.resolve(path))) {
                return BitmapFactory.decodeStream(in, null, opts);
            }
        } catch (IOException failed) {
            return null;
        }
    }

    void close() {
        workers.shutdownNow();
        main.removeCallbacksAndMessages(null);
        cache.evictAll();
    }
}
