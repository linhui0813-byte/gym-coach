package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

final class PreviewRow extends LinearLayout {
    final ImageButton picture;
    final TextView grip;
    final Button up, down, remove;
    private final TextView title, status;
    private final Illustrations illustrations;
    private final int size;

    PreviewRow(Context context, Views ui, Illustrations illustrations) {
        super(context);
        this.illustrations = illustrations;
        setOrientation(VERTICAL);
        setPadding(ui.dp(8), ui.dp(8), ui.dp(8), ui.dp(8));
        ui.surface(this, PAPER, 18, 0);

        LinearLayout info = ui.box(HORIZONTAL, 0, 0);
        grip = ui.text("≡", 32, GREEN, true);
        grip.setGravity(Gravity.CENTER);
        grip.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.surface(grip, MINT, 12, 0);
        info.addView(grip, ui.dp(48), ui.dp(64));
        title = ui.text("", 17, INK, true);
        title.setPadding(ui.dp(8), 0, ui.dp(6), 0);
        info.addView(title, ui.share());

        FrameLayout visual = new FrameLayout(context);
        size = ui.dp(84);
        picture = new ImageButton(context);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        picture.setPadding(0, 0, 0, 0);
        ui.surface(picture, PAPER, 12, 0);
        visual.addView(picture, MATCH_PARENT, MATCH_PARENT);
        status = ui.text("", 12, MUTED, false);
        status.setGravity(Gravity.CENTER);
        visual.addView(status, MATCH_PARENT, MATCH_PARENT);
        ImageView expand = new ImageView(context);
        expand.setImageResource(R.drawable.expand);
        expand.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        ui.surface(expand, 0xedf2f5f4, 12, 0);
        visual.addView(expand, new FrameLayout.LayoutParams(ui.dp(24), ui.dp(24), Gravity.END | Gravity.TOP));
        info.addView(visual, size, size);
        addView(info, ui.fill());
        addView(new View(context), 1, ui.dp(8));

        LinearLayout actions = ui.box(HORIZONTAL, 0, 0);
        up = ui.button("Move up", null);
        down = ui.button("Move down", null);
        remove = ui.button("Deselect", null);
        for (Button button : new Button[]{up, down, remove}) {
            button.setTextSize(14);
            button.setPadding(ui.dp(4), ui.dp(6), ui.dp(4), ui.dp(6));
            if (button != up) actions.addView(new View(context), ui.dp(4), 1);
            actions.addView(button, ui.share());
        }
        ui.surface(remove, MINT, 14, 0);
        addView(actions, ui.fill());
    }

    void bind(Exercise entry, int index, int total) {
        title.setText((index + 1) + ". " + entry.name);
        picture.setContentDescription("Enlarge " + entry.name + " illustration");
        illustrations.load(picture, status, entry.image, size, size);
        grip.setEnabled(total > 1);
        grip.setAlpha(total > 1 ? 1f : 0.4f);
        grip.setTooltipText("Drag to reorder " + entry.name);
        up.setContentDescription("Move " + entry.name + " up");
        down.setContentDescription("Move " + entry.name + " down");
        remove.setContentDescription("Deselect " + entry.name);
        up.setEnabled(index > 0);
        down.setEnabled(index < total - 1);
        up.setAlpha(up.isEnabled() ? 1f : 0.45f);
        down.setAlpha(down.isEnabled() ? 1f : 0.45f);
    }
}
