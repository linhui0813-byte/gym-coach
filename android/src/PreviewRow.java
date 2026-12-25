package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.view.Gravity;
import android.widget.ImageButton;
import android.widget.LinearLayout;

import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

final class PreviewRow extends LinearLayout {
    final ExerciseCard details;
    final ImageButton grip, remove;

    PreviewRow(Context context, Views ui, Illustrations illustrations) {
        super(context);
        setGravity(Gravity.CENTER_VERTICAL);
        setPaddingRelative(ui.dp(4), 0, ui.dp(10), 0);
        grip = ui.iconButton(GRIP, MUTED, 22, "");
        addView(grip, ui.dp(48), ui.dp(54));
        details = new ExerciseCard(context, ui, illustrations, ExerciseCard.Mode.PREVIEW);
        addView(details, ui.share());
        remove = ui.iconButton(MINUS, MUTED, 28, "");
        addView(remove, ui.dp(48), ui.dp(54));
    }
}
