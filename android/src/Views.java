package io.github.linhui0813byte.gymcoach;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import static android.view.ViewGroup.LayoutParams.*;

final class Views {
    static final int INK = 0xff102d2b, MUTED = 0xff506664, GREEN = 0xff006352;
    static final int PAPER = 0xffffffff, MINT = 0xffe1f4ed, LINE = 0xffd8e4e0;
    private final Context context;

    Views(Context context) { this.context = context; }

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

    TextView grip() {
        TextView grip = text("≡", 32, GREEN, true);
        grip.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 32);
        grip.setGravity(Gravity.CENTER);
        grip.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        surface(grip, MINT, 12, 0);
        return grip;
    }

    static void bindMoves(TextView grip, Button up, Button down, String label, int index, int total) {
        grip.setEnabled(total > 1);
        grip.setAlpha(total > 1 ? 1f : 0.4f);
        grip.setTooltipText("Drag to reorder " + label);
        up.setContentDescription("Move " + label + " up");
        down.setContentDescription("Move " + label + " down");
        up.setEnabled(index > 0);
        down.setEnabled(index < total - 1);
        up.setAlpha(up.isEnabled() ? 1f : 0.45f);
        down.setAlpha(down.isEnabled() ? 1f : 0.45f);
    }

    private void style(TextView view, String label, int size, int color, boolean bold) {
        view.setText(label);
        view.setTextSize(size);
        view.setTextColor(color);
        view.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", Typeface.NORMAL));
        view.setGravity(Gravity.CENTER_VERTICAL);
    }

    Button button(String label, View.OnClickListener action) {
        Button button = new Button(context);
        button.setAllCaps(false);
        button.setStateListAnimator(null);
        style(button, label, 15, GREEN, true);
        button.setGravity(Gravity.CENTER);
        button.setMinHeight(dp(48));
        button.setMinWidth(0);
        button.setPadding(dp(8), dp(9), dp(8), dp(9));
        button.setOnClickListener(action);
        paint(button, false);
        return button;
    }

    void paint(Button button, boolean active) {
        button.setTextColor(active ? PAPER : INK);
        surface(button, active ? GREEN : LINE, 14, 0);
    }

    void surface(View view, int color, int radius, int stroke) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        if (stroke != 0) shape.setStroke(dp(2), stroke);
        view.setBackground(new RippleDrawable(ColorStateList.valueOf(0x24008170), shape, null));
    }
}
