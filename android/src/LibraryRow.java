package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.widget.CheckBox;
import android.widget.LinearLayout;

import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

final class LibraryRow extends LinearLayout {
    private final Views ui;
    private final ExerciseCard details;
    private final CheckBox toggle;

    LibraryRow(Context context, Views ui, Illustrations illustrations) {
        super(context);
        this.ui = ui;
        setOrientation(HORIZONTAL);
        setGravity(Gravity.CENTER_VERTICAL);
        setPaddingRelative(ui.dp(ui.edge - 4), 0, ui.dp(12), 0);
        details = new ExerciseCard(context, ui, illustrations, ExerciseCard.Mode.LIBRARY);
        addView(details, ui.share());

        toggle = new CheckBox(context);
        toggle.setButtonDrawable(null);
        toggle.setPadding(0, 0, 0, 0);
        toggle.setForegroundGravity(Gravity.CENTER);
        ui.surface(toggle, PAPER, 24);
        addView(toggle, ui.dp(48), ui.dp(48));
    }

    void bind(Exercise entry, boolean checked, OnClickListener open, OnClickListener change) {
        details.bind(entry, 0, open);
        toggle.setOnClickListener(change);
        toggle.setChecked(checked);
        toggle.setForeground(ui.icon(checked ? CHECK : PLUS, checked ? PAPER : BLUE, 31));
        toggle.setContentDescription((checked ? "Remove " : "Add ") + entry.name
                + (checked ? " from workout" : " to workout"));
    }
}
