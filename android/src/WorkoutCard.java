package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import static io.github.linhui0813byte.gymcoach.Views.*;

/** ListView keeps separate recycling pools for workout headers and movements. */
abstract class WorkoutCard extends LinearLayout {
    final TextView grip;
    final Button up, down;

    private WorkoutCard(Context context, Views ui) {
        super(context);
        setOrientation(VERTICAL);
        setPadding(ui.dp(10), ui.dp(10), ui.dp(10), ui.dp(10));
        ui.surface(this, PAPER, 18, 0);
        grip = ui.grip();
        up = action(ui, "Move up");
        down = action(ui, "Move down");
    }

    static Button action(Views ui, String label) {
        Button button = ui.button(label, null);
        button.setSingleLine(false);
        button.setEllipsize(null);
        button.setTextSize(14);
        return button;
    }

    void addMoves(Views ui, boolean includeGrip) {
        LinearLayout actions = ui.box(HORIZONTAL, 0, 0);
        if (includeGrip) {
            actions.addView(grip, ui.dp(48), ui.dp(52));
            actions.addView(new View(getContext()), ui.dp(6), 1);
        }
        actions.addView(up, ui.share());
        actions.addView(new View(getContext()), ui.dp(6), 1);
        actions.addView(down, ui.share());
        addView(actions, ui.fill());
    }

    static final class Header extends WorkoutCard {
        static final int RED = 0xffb42318;
        final Button preview, delete;
        final LinearLayout summary;
        private final TextView title, count, arrow;

        Header(Context context, Views ui) {
            super(context, ui);
            LinearLayout info = ui.box(HORIZONTAL, 0, 0);
            info.addView(grip, ui.dp(48), ui.dp(64));
            summary = ui.box(HORIZONTAL, 8, 0);
            summary.setFocusable(true);
            summary.setMinimumHeight(ui.dp(64));
            ui.surface(summary, PAPER, 12, 0);
            LinearLayout labels = ui.box(VERTICAL, 0, 0);
            title = ui.text("", 19, INK, true);
            count = ui.text("", 14, MUTED, false);
            labels.addView(title, ui.fill());
            labels.addView(count, ui.fill());
            summary.addView(labels, ui.share());
            arrow = ui.text("", 23, GREEN, true);
            summary.addView(arrow);
            info.addView(summary, ui.share());
            addView(info, ui.fill());
            addView(new View(context), 1, ui.dp(8));
            addMoves(ui, false);
            addView(new View(context), 1, ui.dp(6));
            LinearLayout actions = ui.box(HORIZONTAL, 0, 0);
            preview = action(ui, "Back to preview");
            ui.paint(preview, true);
            LayoutParams wide = ui.share();
            wide.weight = 1.7f;
            actions.addView(preview, wide);
            actions.addView(new View(context), ui.dp(6), 1);
            delete = action(ui, "Delete");
            delete.setTextColor(RED);
            ui.surface(delete, 0xffffece9, 14, 0);
            actions.addView(delete, ui.share());
            addView(actions, ui.fill());
        }

        void bind(String name, String size, boolean expanded, String label) {
            title.setText(name);
            count.setText(size);
            arrow.setText(expanded ? "▴" : "▾");
            summary.setContentDescription((expanded ? "Collapse " : "Expand ") + label + ", " + size);
            preview.setContentDescription("Back to preview for " + label);
            delete.setContentDescription("Delete " + label);
        }
    }

    static final class Movement extends WorkoutCard {
        final ExerciseCard detail;

        Movement(Context context, Views ui, Illustrations illustrations) {
            super(context, ui);
            detail = new ExerciseCard(context, ui, illustrations);
            addView(detail, ui.fill());
            addMoves(ui, true);
        }
    }
}
