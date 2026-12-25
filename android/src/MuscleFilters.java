package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.drawable.GradientDrawable;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;

import java.util.EnumMap;
import java.util.function.Consumer;

import static io.github.linhui0813byte.gymcoach.Views.*;

final class MuscleFilters extends HorizontalScrollView {
    private final EnumMap<Coach.Region, Button> buttons = new EnumMap<>(Coach.Region.class);
    private final GradientDrawable start = fade(GradientDrawable.Orientation.LEFT_RIGHT);
    private final GradientDrawable end = fade(GradientDrawable.Orientation.RIGHT_LEFT);
    private final Views ui;
    private Button active;
    private final Paint line = new Paint();

    MuscleFilters(Context context, Views ui, Consumer<Coach.Region> select) {
        super(context);
        this.ui = ui;
        line.setColor(BLUE);
        setHorizontalScrollBarEnabled(false);
        LinearLayout strip = ui.box(LinearLayout.HORIZONTAL, ui.edge - 10, 0);
        for (Coach.Region region : Coach.Region.values()) {
            String name = Character.toUpperCase(region.key.charAt(0)) + region.key.substring(1);
            Button button = ui.button(name, v -> select.accept(region));
            ui.surface(button, PAPER, 0);
            button.setTextSize(15);
            button.setSingleLine(true);
            buttons.put(region, button);
            strip.addView(button);
        }
        addView(strip);
    }

    void bind(Coach coach) {
        boolean visible = coach.browsing() && coach.available();
        setVisibility(visible ? VISIBLE : GONE);
        if (!visible) return;
        buttons.forEach((region, button) -> {
            boolean selected = coach.region == region;
            button.setSelected(selected);
            button.setTextColor(selected ? BLUE : MUTED);
            button.setContentDescription(coach.chip(region));
        });
        active = buttons.get(coach.region);
        reveal();
        invalidate();
    }

    void reveal() {
        if (active == null || getWidth() == 0) return;
        int left = active.getLeft() - ui.dp(20);
        int right = active.getRight() + ui.dp(32) - getWidth();
        scrollTo(Math.max(right, Math.min(left, getScrollX())), 0);
    }

    @Override protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        super.onSizeChanged(w, h, oldW, oldH);
        post(this::reveal);
    }

    private static GradientDrawable fade(GradientDrawable.Orientation direction) {
        return new GradientDrawable(direction, new int[]{PAPER, 0x00ffffff});
    }

    @Override protected void dispatchDraw(Canvas canvas) {
        super.dispatchDraw(canvas);
        if (active == null) return;
        int x = getScrollX(), right = x + getWidth(), h = getHeight();
        canvas.drawRect(active.getLeft() + ui.dp(9), h - ui.dp(3), active.getRight() - ui.dp(9), h, line);
        if (canScrollHorizontally(-1)) {
            start.setBounds(x, 0, x + ui.dp(26), h);
            start.draw(canvas);
        }
        if (canScrollHorizontally(1)) {
            end.setBounds(right - ui.dp(44), 0, right, h);
            end.draw(canvas);
        }
    }
}
