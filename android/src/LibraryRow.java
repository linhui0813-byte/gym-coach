package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.CheckBox;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

/** The detail target and the draft checkbox are siblings, with independent focus and touch. */
final class LibraryRow extends LinearLayout {
    private final Views ui;
    private final Illustrations illustrations;
    private final LinearLayout details;
    private final ImageView picture;
    private final TextView status, title, equipment;
    private final CheckBox toggle;
    private final int size;

    LibraryRow(Context context, Views ui, Illustrations illustrations) {
        super(context);
        this.ui = ui;
        this.illustrations = illustrations;
        setOrientation(HORIZONTAL);
        setGravity(Gravity.CENTER_VERTICAL);
        setPaddingRelative(0, 0, ui.dp(8), 0);
        ui.surface(this, PAPER, 16, 0);
        details = ui.box(HORIZONTAL, 8, 8);
        details.setFocusable(true);
        ui.surface(details, PAPER, 16, 0);
        FrameLayout visual = new FrameLayout(context);
        visual.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        picture = new ImageView(context);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        visual.addView(picture, MATCH_PARENT, MATCH_PARENT);
        status = ui.text("", 12, MUTED, false);
        status.setGravity(Gravity.CENTER);
        visual.addView(status, MATCH_PARENT, MATCH_PARENT);
        size = ui.dp(getResources().getConfiguration().screenWidthDp < 360 ? 64 : 80);
        details.addView(visual, size, size);
        LinearLayout labels = ui.box(VERTICAL, 0, 0);
        labels.setPaddingRelative(ui.dp(8), 0, 0, 0);
        labels.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        title = ui.text("", 16, INK, true);
        equipment = ui.text("", 14, MUTED, false);
        equipment.setPadding(0, ui.dp(3), 0, 0);
        labels.addView(title, ui.fill());
        labels.addView(equipment, ui.fill());
        details.addView(labels, ui.share());
        addView(details, ui.share());

        toggle = new CheckBox(context);
        toggle.setButtonDrawable(null);
        toggle.setGravity(Gravity.CENTER);
        toggle.setPadding(0, 0, 0, 0);
        toggle.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 26);
        toggle.setTextColor(GREEN);
        addView(toggle, ui.dp(48), ui.dp(48));
    }

    void bind(Exercise entry, boolean checked, OnClickListener open, OnClickListener change) {
        title.setText(entry.name);
        equipment.setText(entry.shortEquipment);
        details.setContentDescription("View details for " + entry.name + ". " + entry.equipment);
        details.setOnClickListener(open);
        illustrations.load(picture, status, entry.image, size, size);
        toggle.setOnClickListener(change);
        toggle.setChecked(checked);
        toggle.setText(checked ? "✓" : "+");
        toggle.setContentDescription((checked ? "Remove " : "Add ") + entry.name
                + (checked ? " from workout" : " to workout"));
        ui.surface(toggle, checked ? MINT : PAPER, 24, checked ? GREEN : LINE);
    }
}
