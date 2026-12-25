package io.github.linhui0813byte.gymcoach;

import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.view.DragEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.ListView;
import android.widget.PopupMenu;

import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;
import java.util.function.IntUnaryOperator;

/** List owns the drop target and scroll loop, since the source grip may be recycled. */
final class ListDrag implements View.OnDragListener {
    private final ListView list;
    private final ColorDrawable marker = new ColorDrawable(Views.BLUE);
    private final GradientDrawable headerTarget = new GradientDrawable();
    private final int slop, edge, step, thickness;
    private float downY;
    private int x, y;
    private RowDrag pending, session;

    ListDrag(ListView list, Views ui) {
        this.list = list;
        slop = ViewConfiguration.get(list.getContext()).getScaledTouchSlop();
        edge = ui.dp(56);
        step = ui.dp(12);
        thickness = ui.dp(4);
        headerTarget.setColor(0x00000000);
        headerTarget.setStroke(ui.dp(3), Views.BLUE);
        headerTarget.setCornerRadius(ui.dp(8));
        list.setOnDragListener(this);
    }

    boolean active() { return session != null; }

    void bind(View grip, String label, int index, int total, int position, BooleanSupplier current,
              IntUnaryOperator destination, IntConsumer move) {
        grip.setEnabled(total > 1);
        grip.setAlpha(total > 1 ? 1f : .4f);
        grip.setContentDescription("Reorder " + label + ", position " + (index + 1) + " of " + total);
        grip.setOnClickListener(v -> {
            if (!current.getAsBoolean() || total < 2) return;
            PopupMenu menu = new PopupMenu(v.getContext(), v);
            menu.getMenu().add("Move up").setEnabled(index > 0).setOnMenuItemClickListener(item -> {
                if (current.getAsBoolean()) move.accept(index - 1);
                return true;
            });
            menu.getMenu().add("Move down").setEnabled(index + 1 < total).setOnMenuItemClickListener(item -> {
                if (current.getAsBoolean()) move.accept(index + 1);
                return true;
            });
            menu.show();
        });
        grip.setOnTouchListener((v, event) -> {
            if (!v.isEnabled() || active()) return false;
            switch (event.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (!current.getAsBoolean() || list.getPositionForView(v) != position) return false;
                    pending = new RowDrag(position, destination, to -> {
                        if (current.getAsBoolean()) move.accept(to);
                    });
                    downY = event.getRawY();
                    list.requestDisallowInterceptTouchEvent(true);
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (pending == null || Math.abs(event.getRawY() - downY) <= slop) break;
                    if (pending.from != position || list.getPositionForView(v) != position || !current.getAsBoolean()) {
                        finish();
                        break;
                    }
                    session = pending;
                    pending = null;
                    // Local only. Never put exercise or workout data on the clipboard.
                    if (!v.startDragAndDrop(null, new View.DragShadowBuilder(v), session, 0)) finish();
                    break;
                case MotionEvent.ACTION_UP:
                    boolean tap = pending != null && pending.from == position && current.getAsBoolean()
                            && list.getPositionForView(v) == position && Math.abs(event.getRawY() - downY) <= slop
                            && event.getX() >= 0 && event.getX() < v.getWidth();
                    finish();
                    if (tap) v.performClick();
                    break;
                case MotionEvent.ACTION_POINTER_DOWN:
                case MotionEvent.ACTION_CANCEL:
                    finish();
                    break;
            }
            return true;
        });
    }

    @Override public boolean onDrag(View view, DragEvent event) {
        if (!active() || event.getLocalState() != session) return false;
        switch (event.getAction()) {
            case DragEvent.ACTION_DRAG_LOCATION:
                x = (int) event.getX();
                y = (int) event.getY();
                updateTarget();
                break;
            case DragEvent.ACTION_DRAG_EXITED:
                clearTarget();
                break;
            case DragEvent.ACTION_DROP:
                int to = target((int) event.getX(), (int) event.getY());
                RowDrag source = session;
                session = null;
                finish();
                source.drop(to);
                return to >= 0;
            case DragEvent.ACTION_DRAG_ENDED:
                finish();
                break;
        }
        return true;
    }

    private int target(int x, int y) {
        if (x < list.getPaddingLeft() || x >= list.getWidth() - list.getPaddingRight()
                || y < 0 || y >= list.getHeight()) return -1;
        int first = list.getFirstVisiblePosition(), count = list.getChildCount();
        if (count == 0) return -1;
        // Keep Preview's edge and half-divider targets. Saved rows require a hit on a peer.
        int gap = list.getItemAtPosition(first) instanceof String ? list.getDividerHeight() / 2 : 0;
        return session.hit(first, count, y,
                i -> gap > 0 && i == 0 ? 0 : list.getChildAt(i).getTop() - gap,
                i -> gap > 0 && i == count - 1 ? list.getHeight() : list.getChildAt(i).getBottom() + gap);
    }

    private final Runnable scroll = new Runnable() {
        @Override public void run() {
            int zone = Math.min(edge, list.getHeight() / 3);
            int direction = y < zone ? -1 : y > list.getHeight() - zone ? 1 : 0;
            if (active() && direction != 0 && list.canScrollList(direction)) {
                list.scrollListBy(direction * step);
                updateTarget();
            }
        }
    };

    private void updateTarget() {
        clearTarget();
        int to = target(x, y);
        if (to >= 0) {
            View row = list.getChildAt(to - list.getFirstVisiblePosition());
            Object item = list.getItemAtPosition(to);
            // A line below a header could imply insertion between it and its movements.
            if (item instanceof SavedRows.Row && ((SavedRows.Row) item).isHeader()) {
                headerTarget.setBounds(row.getLeft(), row.getTop(), row.getRight(), row.getBottom());
                list.getOverlay().add(headerTarget);
            } else {
                int line = to < session.from ? row.getTop() : row.getBottom();
                line = Math.max(0, Math.min(line, list.getHeight() - thickness));
                marker.setBounds(row.getLeft(), line, row.getRight(), line + thickness);
                list.getOverlay().add(marker);
            }
        }
        list.postOnAnimation(scroll);
    }

    private void clearTarget() {
        list.removeCallbacks(scroll);
        list.getOverlay().remove(marker);
        list.getOverlay().remove(headerTarget);
    }

    Runnable afterDrag;

    private void finish() {
        if (session != null) session.cancel();
        session = pending = null;
        if (afterDrag != null) {
            list.post(afterDrag);
            afterDrag = null;
        }
        list.requestDisallowInterceptTouchEvent(false);
        clearTarget();
    }

    void cancel() {
        boolean dragging = active();
        finish();
        if (dragging) list.cancelDragAndDrop();
    }
}
