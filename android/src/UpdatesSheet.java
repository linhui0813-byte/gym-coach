package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;
import static android.widget.LinearLayout.*;
import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

/** Opening this sheet only displays local information. Checks remain explicit. */
final class UpdatesSheet {
    private final Views ui;
    private final UpdateInfo info;
    private final Dialog sheet;
    private final TextView library;

    UpdatesSheet(Activity host, Views ui, Updater updater, Artwork artwork) {
        this.ui = ui;
        info = new UpdateInfo(updater.installedBuild());
        sheet = new Dialog(host);
        sheet.requestWindowFeature(Window.FEATURE_NO_TITLE);
        sheet.setCanceledOnTouchOutside(true);
        Window window = sheet.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(0));
        window.setGravity(Gravity.BOTTOM);
        ScrollView scroll = new ScrollView(host);
        GradientDrawable surface = new GradientDrawable();
        surface.setColor(PAPER);
        float r = ui.dp(23);
        surface.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        scroll.setBackground(surface);
        LinearLayout content = ui.box(VERTICAL, ui.edge, 14);
        LinearLayout header = ui.box(HORIZONTAL, 0, 0);
        header.addView(ui.text("Updates", 21, INK, true), ui.share());
        ImageButton close = ui.iconButton(CLOSE, MUTED, 22, "Close updates");
        close.setOnClickListener(v -> sheet.dismiss());
        header.addView(close, ui.dp(48), ui.dp(48));
        content.addView(header, ui.fill());
        option(content, DOWNLOAD, "Check for Updates", info.build, updater::check);
        library = option(content, BOOK, "Refresh Exercise Library", info.library(), artwork::refresh);
        library.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        option(content, IMAGE, "Offline illustrations", null, artwork::check);
        option(content, DOWNLOAD, "Import illustrations from APK", null, artwork::pick);
        scroll.addView(content, MATCH_PARENT, WRAP_CONTENT);
        sheet.setContentView(scroll);
    }

    void display(ResourceManifest local) {
        info.display(local);
        library.setText(info.library());
    }

    void show() {
        sheet.show();
        sheet.getWindow().setLayout(MATCH_PARENT, WRAP_CONTENT);
    }

    void close() { sheet.dismiss(); }

    private TextView option(LinearLayout content, ClassicIcon.Mark mark, String label, String detail, Runnable run) {
        ui.rule(content);
        LinearLayout row = ui.actionGroup(0, 12);
        row.setMinimumHeight(ui.dp(detail == null ? 56 : 77));
        ui.surface(row, PAPER, 0);
        row.setOnClickListener(v -> {
            if (!sheet.isShowing()) return;
            sheet.dismiss();
            run.run();
        });
        ImageView icon = new ImageView(content.getContext());
        icon.setImageDrawable(ui.icon(mark, BLUE, 23));
        row.addView(icon);
        LinearLayout text = ui.box(VERTICAL, 12, 0);
        text.addView(ui.text(label, ui.narrow ? 15 : 16, INK, true), ui.fill());
        TextView subtitle = ui.text(detail, 14, MUTED, false);
        if (detail != null) {
            subtitle.setPadding(0, ui.dp(4), 0, 0);
            text.addView(subtitle, ui.fill());
        }
        row.addView(text, ui.share());
        ImageView next = new ImageView(content.getContext());
        next.setImageDrawable(ui.icon(RIGHT, MUTED, 16));
        row.addView(next);
        content.addView(row, ui.fill());
        return subtitle;
    }
}
