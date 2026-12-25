package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.*;
import java.security.GeneralSecurityException;
import java.security.cert.CertificateFactory;
import java.text.NumberFormat;

/** Activity-owned, foreground-only transfers. A dismissed request cannot launch the installer. */
final class Updater {
    private static final int PERMISSION = 41, INSTALL = 42;
    private final Activity host;
    private AlertDialog dialog;
    private Update.Transfer active;
    private Update pending;
    private Uri shared;
    private String installed = "Gym Coach";

    Updater(Activity host) { this.host = host; }

    private static int flags() {
        return Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
    }

    private static long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private static byte[] signer(PackageInfo info) throws GeneralSecurityException {
        Signature[] signatures = Build.VERSION.SDK_INT >= 28
                ? info.signingInfo.getApkContentsSigners() : info.signatures;
        if (signatures == null || signatures.length != 1) throw new GeneralSecurityException();
        return signatures[0].toByteArray();
    }

    static java.security.PublicKey installedKey(Activity context)
            throws GeneralSecurityException, PackageManager.NameNotFoundException {
        byte[] encoded = signer(context.getPackageManager().getPackageInfo(Update.APP, flags()));
        return CertificateFactory.getInstance("X.509").generateCertificate(new ByteArrayInputStream(encoded)).getPublicKey();
    }

    private AlertDialog.Builder panel(String message) {
        if (dialog != null) dialog.dismiss();
        return new AlertDialog.Builder(host).setTitle("Gym Coach").setMessage(installed + "\n\n" + message);
    }

    private void notice(String message) {
        dialog = panel(message).setPositiveButton("OK", null).show();
    }

    long installedBuild() {
        try {
            return code(host.getPackageManager().getPackageInfo(host.getPackageName(), 0));
        } catch (PackageManager.NameNotFoundException | SecurityException unavailable) {
            return 0;
        }
    }

    void check() { start(null); }

    private void start(Update expected) {
        try {
            PackageInfo current = host.getPackageManager().getPackageInfo(Update.APP, flags());
            try (InputStream in = host.getAssets().open("version.txt")) {
                ByteArrayOutputStream label = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                for (int n; (n = in.read(buffer)) != -1;) label.write(buffer, 0, n);
                installed = "Installed " + Update.display(Update.label(label.toByteArray()), code(current));
            }
            Update.Transfer task = new Update.Transfer();
            active = task;
            dialog = panel(expected == null ? "Checking for updates…" : "Downloading…")
                    .setNegativeButton("Cancel", (d, w) -> stop())
                    .setOnCancelListener(d -> stop()).show();
            dialog.setCanceledOnTouchOutside(false);
            new Thread(() -> run(task, current, expected), "GymCoachUpdate").start();
        } catch (IOException | PackageManager.NameNotFoundException | RuntimeException error) {
            stop();
            notice("Could not check the installed app.");
        }
    }

    private void run(Update.Transfer task, PackageInfo current, Update expected) {
        File file = null;
        try {
            byte[] cert = signer(current);
            if (expected == null) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                task.fetch(bytes, null, n -> {});
                Update update;
                try {
                    update = Update.parse(bytes.toByteArray(), CertificateFactory.getInstance("X.509")
                            .generateCertificate(new ByteArrayInputStream(cert)).getPublicKey());
                } catch (IOException invalid) {
                    throw new GeneralSecurityException(invalid);
                }
                finish(task, () -> offer(update, code(current)));
                return;
            }
            file = File.createTempFile("update-", ".apk", host.getCacheDir());
            try (OutputStream out = new FileOutputStream(file)) {
                task.fetch(out, expected, n -> host.runOnUiThread(() -> {
                    if (active == task) dialog.setMessage(installed + "\n\nDownloading… " + n + "%");
                }));
            }
            PackageInfo apk = host.getPackageManager().getPackageArchiveInfo(file.getPath(), flags());
            if (apk == null || apk.applicationInfo == null) throw new GeneralSecurityException();
            int unsafe = ApplicationInfo.FLAG_DEBUGGABLE | ApplicationInfo.FLAG_TEST_ONLY;
            expected.checkArchive(code(current), apk.packageName, code(apk), apk.versionName,
                    (apk.applicationInfo.flags & unsafe) != 0, cert, new byte[][]{signer(apk)});
            File verified = file;
            host.runOnUiThread(() -> {
                if (active != task) verified.delete();
                else {
                    active = null;
                    dialog.dismiss();
                    install(verified);
                }
            });
            file = null;
        } catch (IOException unavailable) {
            finish(task, () -> notice("Transfer failed. Check your connection and free space, then try again. Workouts are available offline."));
        } catch (GeneralSecurityException | RuntimeException invalid) {
            finish(task, () -> notice("Invalid update. Verification failed. Nothing was installed."));
        } finally {
            if (file != null) file.delete();
        }
    }

    private void finish(Update.Transfer task, Runnable action) {
        host.runOnUiThread(() -> {
            if (active != task) return;
            active = null;
            action.run();
        });
    }

    private void offer(Update next, long current) {
        String available = "Available " + Update.display(next.name, next.code);
        String details = available + "\n" + NumberFormat.getIntegerInstance().format(next.size)
                + " bytes\n\n" + next.notes;
        if (!next.newerThan(current)) {
            String status = next.code == current ? "You’re up to date." : "This release is older than your installed version.";
            notice(status + "\n\n" + details);
            return;
        }
        dialog = panel(details).setNegativeButton("Cancel", null)
                .setPositiveButton("Update Now", (d, w) -> authorize(next)).show();
    }

    private void authorize(Update next) {
        try {
            if (host.getPackageManager().canRequestPackageInstalls()) start(next);
            else {
                pending = next;
                host.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + Update.APP)), PERMISSION);
            }
        } catch (RuntimeException denied) {
            pending = null;
            notice("Android could not open installation settings. Check permissions and try again.");
        }
    }

    private void install(File verified) {
        try {
            shared = UpdateProvider.share(host, verified);
            Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE)
                    .setDataAndType(shared, UpdateProvider.MIME)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_RETURN_RESULT, true);
            host.startActivityForResult(intent, INSTALL);
        } catch (IOException | RuntimeException error) {
            verified.delete();
            release();
            notice("Could not open Android’s installer. Check installation permission and try again.");
        }
    }

    private void release() {
        if (shared != null) UpdateProvider.release(host, shared);
        shared = null;
    }

    void result(int request, int result) {
        if (request == PERMISSION) {
            Update next = pending;
            pending = null;
            if (next != null && host.getPackageManager().canRequestPackageInstalls()) start(next);
            else notice("Download stopped. Check for updates again when installation is allowed.");
        } else if (request == INSTALL) {
            release();
            if (result != Activity.RESULT_OK) notice("Installation cancelled or unsuccessful. You can try again.");
        }
    }

    void stop() {
        if (active != null) {
            active.cancel();
            active = null;
            dialog.dismiss();
        }
    }

    void close() {
        stop();
        if (dialog != null) dialog.dismiss();
    }
}
