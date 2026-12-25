package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;

final class Views {
    static final int INK = 0xff152335, MUTED = 0xff58687d, BLUE = 0xff124fbd, RED = 0xffb4232d;
    static final int PAPER = 0xffffffff, LIGHT = 0xffeaf2ff, LINE = 0xffe4e9ef;
    final boolean narrow, compact, shortScreen, landscape;
    final int edge;
    private final Context context;

    Views(Context context) {
        this.context = context;
        android.content.res.Configuration config = context.getResources().getConfiguration();
        narrow = config.screenWidthDp < 356;
        compact = config.screenWidthDp < 396;
        shortScreen = config.screenHeightDp < 500 || (config.screenHeightDp < 640 && config.fontScale >= 1.5f);
        landscape = shortScreen && config.screenWidthDp >= 500;
        edge = narrow ? 15 : compact ? 17 : 20;
    }

    int dp(int value) {
        return Math.round(value * context.getResources().getDisplayMetrics().density);
    }

    LinearLayout box(int orientation, int horizontal, int vertical) {
        LinearLayout layout = new LinearLayout(context);
        layout.setOrientation(orientation);
        layout.setGravity(Gravity.CENTER_VERTICAL);
        layout.setPadding(dp(horizontal), dp(vertical), dp(horizontal), dp(vertical));
        return layout;
    }

    LinearLayout actionGroup(int horizontal, int vertical) {
        LinearLayout group = new LinearLayout(context) {
            @Override public CharSequence getAccessibilityClassName() { return Button.class.getName(); }
        };
        group.setGravity(Gravity.CENTER_VERTICAL);
        group.setPadding(dp(horizontal), dp(vertical), dp(horizontal), dp(vertical));
        group.setFocusable(true);
        return group;
    }

    LinearLayout.LayoutParams fill() {
        return new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT);
    }

    LinearLayout.LayoutParams share() {
        return new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1);
    }

    TextView text(String label, int size, int color, boolean bold) {
        TextView view = new TextView(context);
        style(view, label, size, color, bold);
        return view;
    }

    private void style(TextView view, String label, int size, int color, boolean bold) {
        view.setText(label);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", Typeface.NORMAL));
        view.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        view.setIncludeFontPadding(false);
    }

    Button button(String label, View.OnClickListener action) {
        Button button = new Button(context);
        button.setAllCaps(false);
        button.setStateListAnimator(null);
        button.setSingleLine(false);
        button.setEllipsize(null);
        button.setLetterSpacing(0);
        style(button, label, 15, BLUE, true);
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(48));
        button.setMinWidth(dp(48));
        button.setPadding(dp(10), dp(7), dp(10), dp(7));
        button.setOnClickListener(action);
        surface(button, LIGHT, 12);
        return button;
    }

    ClassicIcon icon(ClassicIcon.Mark mark, int color, int size) {
        return new ClassicIcon(mark, color, dp(size));
    }

    ImageButton iconButton(ClassicIcon.Mark mark, int color, int size, String description) {
        ImageButton button = new ImageButton(context);
        button.setImageDrawable(icon(mark, color, size));
        button.setPadding(0, 0, 0, 0);
        button.setScaleType(ImageView.ScaleType.CENTER);
        button.setContentDescription(description);
        button.setMinimumWidth(dp(48));
        button.setMinimumHeight(dp(48));
        surface(button, PAPER, 24);
        return button;
    }

    void rule(LinearLayout parent) {
        View rule = new View(context);
        rule.setBackgroundColor(LINE);
        parent.addView(rule, MATCH_PARENT, dp(1));
    }

    void surface(View view, int color, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        view.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22124fbd), shape, null));
    }
}
