package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.CheckBox;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

final class ExerciseCard extends LinearLayout {
    private final Views ui;
    private final Illustrations illustrations;
    private final ImageView picture;
    private final ImageButton expand;
    private final TextView status, title, equipment, number;
    private final FrameLayout visual;
    private boolean selectable, checked;

    ExerciseCard(Context context, Views ui, Illustrations illustrations) {
        super(context);
        this.ui = ui;
        this.illustrations = illustrations;
        setOrientation(VERTICAL);
        setPadding(ui.dp(4), ui.dp(4), ui.dp(4), ui.dp(4));
        visual = new FrameLayout(context);
        picture = new ImageView(context);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        picture.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        visual.addView(picture, MATCH_PARENT, MATCH_PARENT);
        status = ui.text("", 15, MUTED, false);
        status.setGravity(Gravity.CENTER);
        visual.addView(status, MATCH_PARENT, MATCH_PARENT);
        expand = new ImageButton(context);
        expand.setImageResource(R.drawable.expand);
        ui.surface(expand, 0xedf2f5f4, 24, 0);
        visual.addView(expand, new FrameLayout.LayoutParams(ui.dp(48), ui.dp(48), Gravity.END | Gravity.TOP));
        addView(visual, MATCH_PARENT, ui.dp(200));

        LinearLayout info = ui.box(HORIZONTAL, 12, 12);
        info.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        LinearLayout labels = ui.box(VERTICAL, 0, 0);
        title = ui.text("", 19, INK, true);
        equipment = ui.text("", 14, MUTED, false);
        equipment.setPadding(0, ui.dp(4), ui.dp(10), 0);
        labels.addView(title, ui.fill());
        labels.addView(equipment, ui.fill());
        info.addView(labels, ui.share());
        number = ui.text("", 17, GREEN, true);
        number.setGravity(Gravity.CENTER);
        number.setMinWidth(ui.dp(44));
        number.setMinHeight(ui.dp(44));
        info.addView(number, WRAP_CONTENT, WRAP_CONTENT);
        addView(info, ui.fill());
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
    }

    void bind(Exercise entry, int position, boolean library, OnClickListener toggle, OnClickListener zoom) {
        selectable = library && entry != null;
        setOnClickListener(selectable ? toggle : null);
        setClickable(selectable);
        setFocusable(selectable);
        checked = selectable && position > 0;
        ui.surface(this, PAPER, 20, checked ? GREEN : 0);
        number.setText(position > 0 ? String.valueOf(position) : "+");
        ui.surface(number, checked ? GREEN : MINT, 22, 0);
        number.setTextColor(checked ? PAPER : GREEN);
        visual.setVisibility(entry == null ? GONE : VISIBLE);
        if (entry == null) {
            illustrations.clear(picture);
            title.setText("Exercise unavailable");
            equipment.setText("No longer in this library");
            setContentDescription("Exercise " + position + " unavailable");
            return;
        }
        title.setText(entry.name);
        equipment.setText(entry.equipment);
        String order = position > 0 ? "Exercise " + position + ". " : "";
        setContentDescription(order + entry.name + ". " + entry.equipment + ". Highlights: " + entry.muscles);
        expand.setContentDescription("Enlarge " + entry.name + " illustration");
        expand.setOnClickListener(zoom);
        int width = Math.min(getResources().getDisplayMetrics().widthPixels, 1100);
        illustrations.load(picture, status, entry.image, width, ui.dp(200));
    }

    @Override public void onInitializeAccessibilityNodeInfo(AccessibilityNodeInfo info) {
        super.onInitializeAccessibilityNodeInfo(info);
        if (selectable) {
            info.setClassName(CheckBox.class.getName());
            info.setCheckable(true);
            info.setChecked(checked);
        }
    }
}
