package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;
import static io.github.linhui0813byte.gymcoach.Views.*;
import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;

/** One focusable detail target. Selection, removal and ordering are always siblings. */
final class ExerciseCard extends LinearLayout {
    enum Mode { LIBRARY, PREVIEW, SAVED }

    private final Illustrations illustrations;
    private final ImageView picture, fallback, arrow;
    private final TextView title, equipment;
    private final int size;
    private final Mode mode;

    ExerciseCard(Context context, Views ui, Illustrations illustrations, Mode mode) {
        super(context);
        this.illustrations = illustrations;
        this.mode = mode;
        boolean mini = mode == Mode.SAVED;
        boolean library = mode == Mode.LIBRARY;
        int thumb = library ? (ui.narrow ? 47 : ui.compact ? 55 : 64)
                : mini ? (ui.compact ? 43 : 49) : (ui.narrow ? 37 : ui.compact ? 43 : 51);
        int gap = ui.compact ? (ui.narrow ? 9 : 10) : 13;
        size = ui.dp(thumb);
        setOrientation(HORIZONTAL);
        setGravity(Gravity.CENTER_VERTICAL);
        setMinimumHeight(ui.dp(mini ? (ui.compact ? 55 : 60) : library ? (ui.narrow ? 73 : ui.compact ? 77 : 83) : 80));
        int vertical = ui.dp(mini ? 5 : 9);
        setPaddingRelative(0, vertical, ui.dp(4), vertical);
        ui.surface(this, PAPER, 10);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);

        FrameLayout visual = new FrameLayout(context);
        visual.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        picture = new ImageView(context);
        picture.setScaleType(ImageView.ScaleType.FIT_CENTER);
        visual.addView(picture, MATCH_PARENT, MATCH_PARENT);
        fallback = new ImageView(context);
        fallback.setImageDrawable(ui.icon(IMAGE, MUTED, 22));
        fallback.setScaleType(ImageView.ScaleType.CENTER);
        visual.addView(fallback, MATCH_PARENT, MATCH_PARENT);
        addView(visual, size, size);

        LinearLayout labels = ui.box(VERTICAL, 0, 0);
        labels.setPaddingRelative(ui.dp(gap), 0, 0, 0);
        labels.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        title = ui.text("", (library ? 16 : 15) - (ui.narrow ? 1 : 0), INK, true);
        equipment = ui.text("", 13, MUTED, false);
        equipment.setPadding(0, ui.dp(4), 0, 0);
        labels.addView(title, ui.fill());
        labels.addView(equipment, ui.fill());
        addView(labels, ui.share());
        if (mini) {
            arrow = new ImageView(context);
            arrow.setImageDrawable(ui.icon(RIGHT, MUTED, 16));
            arrow.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            addView(arrow);
        } else arrow = null;
    }

    @Override public CharSequence getAccessibilityClassName() {
        return isClickable() ? android.widget.Button.class.getName() : super.getAccessibilityClassName();
    }

    void bind(Exercise entry, int position, OnClickListener zoom) {
        String order = position > 0 ? "Exercise " + position + ". " : "";
        if (arrow != null) arrow.setVisibility(entry == null ? GONE : VISIBLE);
        setOnClickListener(entry == null ? null : zoom);
        setClickable(entry != null);
        setFocusable(entry != null);
        String name = entry == null ? "Exercise unavailable" : entry.name;
        title.setText(position > 0 ? position + ". " + name : name);
        equipment.setVisibility(entry != null && mode == Mode.SAVED ? GONE : VISIBLE);
        equipment.setText(entry == null ? "No longer in this library" : entry.shortEquipment);
        if (entry == null) {
            illustrations.clear(picture);
            fallback.setVisibility(VISIBLE);
            setContentDescription(order + "Unavailable. No longer in this library.");
            return;
        }
        setContentDescription(order + "View details for " + entry.name + ". " + entry.equipment);
        illustrations.load(picture, fallback, entry.image, size, size);
    }
}
