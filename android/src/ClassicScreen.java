package io.github.linhui0813byte.gymcoach;

import android.app.Activity;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.InsetDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.function.Consumer;

import static android.view.ViewGroup.LayoutParams.*;
import static io.github.linhui0813byte.gymcoach.ClassicIcon.Mark.*;
import static io.github.linhui0813byte.gymcoach.Coach.Tab.*;
import static io.github.linhui0813byte.gymcoach.Views.*;

/** Measured controls surround one weighted list. Nothing floats over the last row. */
final class ClassicScreen extends LinearLayout {
    final ListView list;
    final TextView empty;
    final LinearLayout feedback;
    final MuscleFilters filters;
    final Button artStatus, edit, library, workouts, previewSwap, swap, save;
    final ImageButton back, more;
    final LinearLayout preview;
    private final LinearLayout header, selection, dock, tabs, pinSlot;
    private final TextView title, count, badge;
    private final Views ui;

    ClassicScreen(Activity host, Views ui, Consumer<Coach.Region> select) {
        super(host);
        this.ui = ui;
        setOrientation(VERTICAL);
        setBackgroundColor(PAPER);
        if (Build.VERSION.SDK_INT >= 30) {
            host.getWindow().setDecorFitsSystemWindows(false);
            setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        header = ui.box(HORIZONTAL, 0, ui.shortScreen ? 0 : 4);
        header.setMinimumHeight(ui.dp(ui.shortScreen ? 48 : ui.compact ? 56 : 62));
        back = ui.iconButton(BACK, BLUE, 24, "Back to Library");
        header.addView(back, ui.dp(48), ui.dp(48));
        title = ui.text("", 28, INK, true);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        header.addView(title, ui.share());
        more = ui.iconButton(MORE, INK, 26, "More options");
        header.addView(more, ui.dp(48), ui.dp(48));
        edit = ui.button("Edit", null);
        ui.surface(edit, PAPER, 8);
        header.addView(edit);
        filters = new MuscleFilters(host, ui, select);
        if (ui.landscape) {
            // Share a line in shallow windows so setup and feedback still leave room to scroll.
            LinearLayout top = ui.box(HORIZONTAL, 0, 0);
            top.addView(header, ui.share());
            top.addView(filters, ui.share());
            addView(top, ui.fill());
        } else {
            addView(header, ui.fill());
            addView(filters, ui.fill());
        }
        selection = ui.box(HORIZONTAL, 0, 0);
        selection.setPaddingRelative(ui.dp(ui.narrow ? ui.edge : 48), 0, ui.dp(ui.edge - 10), 0);
        count = ui.text("", 14, MUTED, false);
        selection.addView(count, ui.share());
        count.setPadding(0, 0, ui.dp(6), ui.dp(8));
        previewSwap = ui.button("Return to draft", null);
        ui.surface(previewSwap, PAPER, 8);
        selection.addView(previewSwap, ui.share());
        addView(selection, ui.fill());
        ui.rule(this);

        artStatus = ui.button("", null);
        artStatus.setVisibility(GONE);
        addView(artStatus, ui.fill());
        FrameLayout body = new FrameLayout(host);
        list = new ListView(host);
        list.setItemsCanFocus(true);
        list.setSelector(new ColorDrawable(0));
        list.setPadding(0, 0, 0, ui.dp(12));
        body.addView(list, MATCH_PARENT, MATCH_PARENT);
        empty = ui.text("", 17, MUTED, false);
        empty.setPadding(ui.dp(24), ui.dp(16), ui.dp(24), ui.dp(16));
        empty.setGravity(Gravity.CENTER);
        empty.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        ScrollView emptyScroll = new ScrollView(host);
        emptyScroll.setFillViewport(true);
        emptyScroll.addView(empty, MATCH_PARENT, WRAP_CONTENT);
        body.addView(emptyScroll, MATCH_PARENT, MATCH_PARENT);
        list.setEmptyView(emptyScroll);
        addView(body, new LayoutParams(MATCH_PARENT, 0, 1));

        feedback = ui.box(HORIZONTAL, 12, 2);
        feedback.setBackgroundColor(INK);
        feedback.setVisibility(GONE);
        addView(feedback, ui.fill());

        dock = ui.box(VERTICAL, 0, 0);
        ui.rule(dock);
        LinearLayout actions = ui.box(ui.landscape ? HORIZONTAL : VERTICAL, ui.edge, ui.shortScreen ? 2 : 10);
        badge = ui.text("", 13, PAPER, true);
        badge.setGravity(Gravity.CENTER);
        badge.setMinWidth(ui.dp(24));
        badge.setMinHeight(ui.dp(24));
        badge.setPadding(ui.dp(5), 0, ui.dp(5), 0);
        ui.surface(badge, 0x33ffffff, 8);
        preview = action("Preview workout", badge);
        preview.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        actions.addView(preview, ui.landscape ? ui.share() : ui.fill());
        pinSlot = ui.box(VERTICAL, 0, 0);
        actions.addView(pinSlot, ui.landscape ? ui.share() : ui.fill());
        save = ui.button("Save workout", null);
        save.setTextColor(PAPER);
        save.setMinHeight(ui.dp(50));
        ui.surface(save, BLUE, 12);
        actions.addView(save, ui.landscape ? ui.share() : ui.fill());
        swap = ui.button("Return to draft", null);
        actions.addView(swap, ui.landscape ? ui.share() : ui.fill());
        dock.addView(actions, ui.fill());
        addView(dock, ui.fill());

        tabs = ui.box(VERTICAL, 0, 0);
        ui.rule(tabs);
        LinearLayout nav = ui.box(HORIZONTAL, 6, ui.shortScreen ? 0 : 3);
        library = tab("Library");
        workouts = tab("My Workouts");
        nav.addView(library, ui.share());
        nav.addView(workouts, ui.share());
        tabs.addView(nav, ui.fill());
        addView(tabs, ui.fill());
    }

    private Button tab(String label) {
        Button button = ui.button(label, null);
        button.setTextSize(13);
        button.setCompoundDrawablePadding(ui.dp(4));
        button.setMinHeight(ui.dp(ui.shortScreen ? 48 : ui.compact ? 56 : 61));
        button.setPadding(ui.dp(4), ui.dp(3), ui.dp(4), ui.dp(3));
        ui.surface(button, PAPER, 0);
        return button;
    }

    private void tabState(Button tab, ClassicIcon.Mark mark, boolean active) {
        int color = active ? BLUE : MUTED;
        tab.setSelected(active);
        tab.setTextColor(color);
        ClassicIcon icon = ui.icon(mark, color, 24);
        tab.setCompoundDrawablesRelativeWithIntrinsicBounds(ui.shortScreen ? icon : null,
                ui.shortScreen ? null : icon, null, null);
    }

    private LinearLayout action(String label, TextView number) {
        boolean primary = number != null;
        int color = primary ? PAPER : BLUE;
        LinearLayout button = ui.actionGroup(12, 9);
        button.setMinimumHeight(ui.dp(50));
        button.setGravity(Gravity.CENTER);
        button.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        ui.surface(button, primary ? BLUE : LIGHT, 12);
        LinearLayout content = ui.box(HORIZONTAL, 0, 0);
        content.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        TextView text = ui.text(label, 15, color, true);
        text.setGravity(Gravity.CENTER);
        content.addView(text, new LayoutParams(WRAP_CONTENT, WRAP_CONTENT, 1));
        if (primary) {
            LayoutParams slot = new LayoutParams(WRAP_CONTENT, WRAP_CONTENT);
            slot.setMarginStart(ui.dp(8));
            content.addView(number, slot);
        }
        android.widget.ImageView arrow = new android.widget.ImageView(getContext());
        arrow.setImageDrawable(ui.icon(FORWARD, color, 18));
        arrow.setPaddingRelative(ui.dp(8), 0, 0, 0);
        content.addView(arrow);
        button.addView(content, WRAP_CONTENT, WRAP_CONTENT);
        return button;
    }

    void bind(Coach coach) {
        boolean browsing = coach.browsing(), saved = coach.tab == WORKOUTS;
        tabs.setVisibility(coach.preview ? GONE : VISIBLE);
        tabState(library, BOOK, !saved);
        tabState(workouts, DUMBBELL, saved);
        back.setVisibility(coach.preview ? VISIBLE : GONE);
        more.setVisibility(browsing ? VISIBLE : GONE);
        edit.setVisibility(saved && !coach.unreadable && !coach.workouts.isEmpty() ? VISIBLE : GONE);
        edit.setText(coach.editing() ? "Done" : "Edit");
        header.setPaddingRelative(ui.dp(coach.preview ? 3 : ui.edge), header.getPaddingTop(),
                ui.dp(coach.preview ? ui.edge : 6), header.getPaddingBottom());
        title.setText(coach.preview ? "Preview workout" : saved ? "My Workouts" : "Exercises");
        int titleSize = coach.preview ? (ui.narrow ? 21 : 25) : (ui.compact ? 27 : 30);
        title.setTextSize(ui.shortScreen ? 20 : titleSize);
        selection.setVisibility(coach.preview ? VISIBLE : GONE);
        filters.bind(coach);
        int left = browsing ? ui.edge - 4 + (ui.narrow ? 56 : ui.compact ? 65 : 77)
                : coach.preview ? 52 + (ui.narrow ? 46 : ui.compact ? 53 : 64) : ui.edge;
        list.setDivider(new InsetDrawable(new ColorDrawable(LINE), ui.dp(left), 0, ui.dp(ui.edge), 0));
        list.setDividerHeight(ui.dp(1));
        pinSlot.removeAllViews();
        pinSlot.setVisibility(GONE);
        bindDraft(coach);
    }

    void bindDraft(Coach coach) {
        int n = coach.selected.size();
        String total = exerciseCount(n);
        count.setText(total);
        badge.setText(String.valueOf(n));
        preview.setContentDescription("Preview workout, " + total);
        preview.setVisibility(coach.browsing() && n > 0 ? VISIBLE : GONE);
        save.setVisibility(coach.preview ? VISIBLE : GONE);
        Workout aside = coach.aside();
        swap.setVisibility(aside != null && !coach.preview ? VISIBLE : GONE);
        previewSwap.setVisibility(aside != null && coach.preview ? VISIBLE : GONE);
        if (aside != null) {
            Button restore = coach.preview ? previewSwap : swap;
            restore.setContentDescription("Return to draft, " + exerciseCount(aside.ids.size())
                    + (n == 0 ? "" : ". Switch drafts and keep your edits."));
        }
        boolean hasAction = coach.canUseSelection() || pinSlot.getChildCount() > 0;
        LayoutParams slot = (LayoutParams) swap.getLayoutParams();
        if (ui.landscape) slot.setMarginStart(hasAction ? ui.dp(8) : 0);
        else slot.topMargin = hasAction ? ui.dp(8) : 0;
        dock.setVisibility(hasAction || aside != null ? VISIBLE : GONE);
    }

    void pin(Coach coach, SavedRows.Row target, OnClickListener open) {
        pinSlot.removeAllViews();
        pinSlot.setVisibility(target != null ? VISIBLE : GONE);
        if (target != null) {
            LinearLayout button = action("Open in preview", null);
            button.setContentDescription("Open in preview, " + target.workout.name
                    + ", workout " + (target.workoutIndex + 1));
            button.setOnClickListener(open);
            pinSlot.addView(button, ui.fill());
        }
        bindDraft(coach);
    }

    static String exerciseCount(int n) { return n + (n == 1 ? " exercise" : " exercises"); }
}
