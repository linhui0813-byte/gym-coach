package io.github.linhui0813byte.gymcoach;

import android.graphics.drawable.ColorDrawable;
import android.view.DragEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.ListView;

import java.util.function.BiConsumer;

/** List owns the drop target and scroll loop, since the source grip may be recycled. */
final class PreviewDrag implements View.OnDragListener {
    private final ListView list;
    private final BiConsumer<String, Integer> move;
    private final ColorDrawable marker = new ColorDrawable(Views.GREEN);
    private final int slop, edge, step, thickness;
    private float downY;
    private int y, from;
    private String id;
    private Object session;

    PreviewDrag(ListView list, Views ui, BiConsumer<String, Integer> move) {
        this.list = list;
        this.move = move;
        slop = ViewConfiguration.get(list.getContext()).getScaledTouchSlop();
        edge = ui.dp(56);
        step = ui.dp(12);
        thickness = ui.dp(4);
        list.setOnDragListener(this);
    }

    boolean active() { return session != null; }

    boolean touch(View grip, MotionEvent event, String source) {
        if (!grip.isEnabled()) return false;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downY = event.getRawY();
                list.requestDisallowInterceptTouchEvent(true);
                break;
            case MotionEvent.ACTION_MOVE:
                if (Math.abs(event.getRawY() - downY) <= slop) break;
                from = list.getPositionForView(grip);
                if (from < 0 || !source.equals(list.getItemAtPosition(from))) break;
                id = source;
                session = new Object();
                // Local only. Never put exercise or workout data on the clipboard.
                if (!grip.startDragAndDrop(null, new View.DragShadowBuilder(grip), session, 0)) finish();
                break;
            case MotionEvent.ACTION_CANCEL:
            case MotionEvent.ACTION_UP:
                list.requestDisallowInterceptTouchEvent(false);
                break;
        }
        return true;
    }

    @Override public boolean onDrag(View view, DragEvent event) {
        if (!active() || event.getLocalState() != session) return false;
        switch (event.getAction()) {
            case DragEvent.ACTION_DRAG_LOCATION:
                y = Math.round(event.getY());
                updateTarget();
                break;
            case DragEvent.ACTION_DRAG_EXITED:
                clearTarget();
                break;
            case DragEvent.ACTION_DROP:
                int to = target(Math.round(event.getY()));
                String source = id;
                finish();
                if (to >= 0) move.accept(source, to);
                break;
            case DragEvent.ACTION_DRAG_ENDED:
                finish();
                break;
        }
        return true;
    }

    // Include padding, gaps and partially visible rows at either edge.
    private int target(int finger) {
        int n = list.getChildCount();
        if (n == 0) return -1;
        int child = 0;
        while (child + 1 < n && finger >= list.getChildAt(child).getBottom() + list.getDividerHeight() / 2) {
            child++;
        }
        return list.getFirstVisiblePosition() + child;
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
        int to = target(y);
        if (to >= 0 && to != from) {
            View row = list.getChildAt(to - list.getFirstVisiblePosition());
            int line = to < from ? row.getTop() : row.getBottom();
            line = Math.max(0, Math.min(line, list.getHeight() - thickness));
            marker.setBounds(row.getLeft(), line, row.getRight(), line + thickness);
            list.getOverlay().add(marker);
        }
        list.postOnAnimation(scroll);
    }

    private void clearTarget() {
        list.removeCallbacks(scroll);
        list.getOverlay().remove(marker);
    }

    private void finish() {
        session = null;
        id = null;
        list.requestDisallowInterceptTouchEvent(false);
        clearTarget();
    }

    void cancel() {
        if (!active()) return;
        finish();
        list.cancelDragAndDrop();
    }
}
