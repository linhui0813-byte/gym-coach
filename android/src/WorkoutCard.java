package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

/** Separate recycling pools for workout headers and their expanded movements. */
abstract class WorkoutCard extends LinearLayout {
    final ImageButton grip;
    final Views ui;

    private WorkoutCard(Context context, Views ui) {
        super(context);
        this.ui = ui;
        setGravity(Gravity.CENTER_VERTICAL);
        grip = ui.iconButton(GRIP, MUTED, 22, "");
        addView(grip, ui.dp(48), ui.dp(54));
    }

    void editing(boolean edit) {
        grip.setVisibility(edit ? VISIBLE : GONE);
        setPaddingRelative(ui.dp(edit ? 4 : ui.edge), 0, ui.dp(edit ? 6 : ui.edge + 4), 0);
    }

    static final class Header extends WorkoutCard {
        final ImageButton rename, delete;
        final LinearLayout summary;
        private final TextView title, count;
        private final ImageView arrow;

        Header(Context context, Views ui) {
            super(context, ui);
            summary = ui.actionGroup(0, 10);
            summary.setMinimumHeight(ui.dp(ui.compact ? 68 : 74));
            ui.surface(summary, PAPER, 8);
            LinearLayout labels = ui.box(VERTICAL, 0, 0);
            labels.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            title = ui.text("", ui.narrow ? 17 : 18, INK, true);
            count = ui.text("", 13, MUTED, false);
            count.setPadding(0, ui.dp(4), 0, 0);
            labels.addView(title, ui.fill());
            labels.addView(count, ui.fill());
            summary.addView(labels, ui.share());
            arrow = new ImageView(context);
            arrow.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            summary.addView(arrow, ui.dp(24), ui.dp(20));
            addView(summary, ui.share());
            rename = ui.iconButton(EDIT, BLUE, 20, "");
            delete = ui.iconButton(TRASH, RED, 20, "");
            addView(rename, ui.dp(48), ui.dp(54));
            addView(delete, ui.dp(48), ui.dp(54));
        }

        void bind(String name, String size, boolean expanded, String label, boolean edit) {
            editing(edit);
            title.setText(name);
            count.setText(size);
            arrow.setImageDrawable(ui.icon(expanded ? UP : DOWN, expanded ? BLUE : MUTED, 19));
            summary.setContentDescription((expanded ? "Collapse " : "Expand ") + label + ", " + size);
            rename.setVisibility(edit ? VISIBLE : GONE);
            delete.setVisibility(edit ? VISIBLE : GONE);
            rename.setContentDescription("Rename " + label);
            delete.setContentDescription("Delete " + label);
        }
    }

    static final class Movement extends WorkoutCard {
        final ExerciseCard detail;

        Movement(Context context, Views ui, Illustrations illustrations) {
            super(context, ui);
            detail = new ExerciseCard(context, ui, illustrations, ExerciseCard.Mode.SAVED);
            addView(detail, ui.share());
        }
    }
}
