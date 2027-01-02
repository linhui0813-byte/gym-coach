package io.github.linhui0813byte.gymcoach;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.util.SparseArray;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.animation.DecelerateInterpolator;
import android.widget.BaseAdapter;
import android.widget.ImageView;
import android.widget.ListAdapter;
import android.widget.ListView;
import android.widget.PopupMenu;

import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;
import java.util.function.IntUnaryOperator;

/** The list owns the touch stream. Only the initial tap depends on the grip remaining attached. */
final class ListDrag extends ListView {
    private final int slop, edge, step, elevation, radius;
    private final Rect gripBounds = new Rect();
    private final SparseArray<Float> shifts = new SparseArray<>();
    private final ValueAnimator slide = ValueAnimator.ofFloat(1, 0);
    private float downX, downY, fingerY, grabY;
    private View grip;
    private ImageView card;
    private Bitmap image;
    private int imageGap;
    private int dropFirst = -1, dropOffset;
    private RowDrag session;
    private BooleanSupplier current;
    private boolean ownsTouch, scrollPosted;
    private int settlingTo = -1;
    Runnable afterDrag;

    ListDrag(Context context, Views ui) {
        super(context);
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
        edge = ui.dp(56);
        step = ui.dp(12);
        elevation = ui.dp(6);
        radius = ui.dp(10);
        // No per-view animators to follow a recycled row off screen.
        slide.setDuration(135);
        slide.setInterpolator(new DecelerateInterpolator());
        slide.addUpdateListener(animation -> {
            float remaining = (float) animation.getAnimatedValue();
            for (int i = 0; i < getChildCount(); i++) {
                Float offset = shifts.get(originalAt(getFirstVisiblePosition() + i));
                if (offset != null) getChildAt(i).setTranslationY(offset * remaining);
            }
        });
        setRecyclerListener(row -> { if (active()) resetRow(row); });
    }

    boolean active() { return session != null; }

    int originalAt(int displayed) { return active() ? session.originalAt(displayed) : displayed; }

    int displayedAt(int original) { return active() ? session.displayedAt(original) : original; }

    // Only a drag has a proposed layout. Menu moves still reveal their destination.
    boolean restoreDropPosition() {
        if (dropFirst < 0) return false;
        setSelectionFromTop(dropFirst, dropOffset);
        return true;
    }

    private void resetRow(View row) {
        row.setTranslationY(0);
        row.setAlpha(1);
    }

    View bindRow(View row, int displayed) {
        resetRow(row);
        if (card != null && displayed == session.gap()) row.setAlpha(0);
        return row;
    }

    void bindGrip(View handle, String label, int index, int slot, int total, IntUnaryOperator position,
                  BooleanSupplier valid, IntUnaryOperator destination, IntConsumer move) {
        handle.setEnabled(total > 1);
        handle.setAlpha(total > 1 ? 1f : .4f);
        handle.setContentDescription("Reorder " + label + ", position " + (slot + 1) + " of " + total);
        handle.setOnClickListener(v -> {
            if (active() || !valid.getAsBoolean() || total < 2) return;
            PopupMenu menu = new PopupMenu(v.getContext(), v);
            menu.getMenu().add("Move up").setEnabled(index > 0).setOnMenuItemClickListener(item -> {
                if (!active() && valid.getAsBoolean()) move.accept(index - 1);
                return true;
            });
            menu.getMenu().add("Move down").setEnabled(index + 1 < total).setOnMenuItemClickListener(item -> {
                if (!active() && valid.getAsBoolean()) move.accept(index + 1);
                return true;
            });
            menu.show();
        });
        handle.setOnTouchListener((v, event) -> {
            if (!ownsTouch || event.getActionMasked() != MotionEvent.ACTION_DOWN || active() || !v.isEnabled()
                    || !valid.getAsBoolean() || getPositionForView(v) != position.applyAsInt(index)) return false;
            grip = v;
            current = valid;
            session = new RowDrag(position.applyAsInt(index), destination, move);
            session.lift(index, position);
            return true;
        });
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        float x = event.getX(), y = event.getY();
        if (action == MotionEvent.ACTION_DOWN) {
            if (settlingTo >= 0) finish(settlingTo);
            else cancel();
            // Only the initial down can arm a grip, never a second pointer during a swipe.
            ownsTouch = true;
            boolean handled = super.dispatchTouchEvent(event);
            ownsTouch = active();
            if (!ownsTouch) return handled;
            // The grip armed a reorder. Close its child stream before ListView can recycle it.
            MotionEvent cancel = MotionEvent.obtain(event);
            cancel.setAction(MotionEvent.ACTION_CANCEL);
            super.dispatchTouchEvent(cancel);
            cancel.recycle();
            downX = x;
            downY = y;
            grip.getDrawingRect(gripBounds);
            offsetDescendantRectToMyCoords(grip, gripBounds);
            requestDisallowInterceptTouchEvent(true);
            return true;
        }
        if (!ownsTouch) return super.dispatchTouchEvent(event);
        if (action == MotionEvent.ACTION_CANCEL) cancel();
        if (!active() || settlingTo >= 0) return true;
        if ((action != MotionEvent.ACTION_MOVE && action != MotionEvent.ACTION_UP)
                || event.getPointerCount() != 1 || !current.getAsBoolean()
                || x < getPaddingLeft() || x >= getWidth() - getPaddingRight() || y < 0 || y >= getHeight()) {
            cancel();
            return true;
        }
        if (card == null) {
            if (getPositionForView(grip) != session.from) {
                cancel();
                return true;
            }
            if (action == MotionEvent.ACTION_UP) {
                View tapped = grip;
                cancel();
                if (Math.abs(y - downY) <= slop && gripBounds.contains((int) x, (int) y)) tapped.performClick();
                return true;
            }
            if (Math.abs(y - downY) <= slop) return true;
            lift();
        }
        fingerY = y;
        card.setTranslationX(x - downX);
        card.setY(y - grabY);
        int target = updateGap();
        if (action == MotionEvent.ACTION_UP) settle(target);
        else scheduleScroll();
        return true;
    }

    private void lift() {
        View row = getChildAt(session.from - getFirstVisiblePosition());
        grip = null;
        grabY = downY - row.getTop();
        // Snapshot only the grabbed card. An expanded workout's children stay in the list.
        imageGap = session.from;
        image = Bitmap.createBitmap(row.getWidth(), row.getHeight(), Bitmap.Config.ARGB_8888);
        row.draw(new Canvas(image));
        card = new ImageView(getContext());
        card.setImageBitmap(image);
        GradientDrawable paper = new GradientDrawable();
        paper.setColor(Views.PAPER);
        paper.setCornerRadius(radius);
        card.setBackground(paper);
        card.setClipToOutline(true);
        card.measure(MeasureSpec.makeMeasureSpec(row.getWidth(), MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(row.getHeight(), MeasureSpec.EXACTLY));
        card.layout(row.getLeft(), row.getTop(), row.getRight(), row.getBottom());
        card.setPivotX(downX - row.getLeft());
        card.setPivotY(grabY);
        getOverlay().add(card);
        row.setAlpha(0);
        if (ValueAnimator.areAnimatorsEnabled()) {
            card.animate().scaleX(1.012f).scaleY(1.012f).translationZ(elevation).setDuration(100).start();
        } else card.setTranslationZ(elevation);
    }

    private int updateGap() {
        int first = getFirstVisiblePosition(), old = session.gap();
        int target = session.hover(first, getChildCount(), (int) fingerY, Math.round(fingerY - grabY), card.getHeight(),
                i -> getChildAt(i).getTop(), i -> getChildAt(i).getBottom());
        int gap = session.gap();
        if (old == gap) {
            if (imageGap != gap) redrawCard(gap);
            return target;
        }

        // Retarget a reversal from the current visual position, never from an animation's end.
        slide.cancel();
        shifts.clear();
        SparseArray<Float> previous = new SparseArray<>(getChildCount());
        for (int i = 0; i < getChildCount(); i++) {
            View child = getChildAt(i);
            previous.put(session.originalAt(first + i, old), child.getY());
            resetRow(child);
        }
        // Keep the new gap at the crossed edge, even when a header spans many screens.
        View crossed = getChildAt(session.crossed() - first);
        int top = gap < old ? crossed.getTop() : crossed.getBottom() - card.getHeight();
        ((BaseAdapter) getAdapter()).notifyDataSetChanged();
        setSelectionFromTop(gap, top - getPaddingTop());
        layoutChildren();
        redrawCard(gap);
        if (ValueAnimator.areAnimatorsEnabled()) {
            for (int i = 0; i < getChildCount(); i++) {
                View row = getChildAt(i);
                int original = originalAt(getFirstVisiblePosition() + i);
                Float before = previous.get(original);
                if (before == null || row.getAlpha() == 0 || before == row.getTop()) continue;
                row.setTranslationY(before - row.getTop());
                shifts.put(original, row.getTranslationY());
            }
            if (shifts.size() > 0) slide.start();
        }
        return target;
    }

    // Reuse the lift bitmap. If scrolling recycled the gap, retry when it comes into view.
    private void redrawCard(int gap) {
        View row = getChildAt(gap - getFirstVisiblePosition());
        if (row == null) return;
        image.eraseColor(0);
        row.setAlpha(1);
        row.draw(new Canvas(image));
        row.setAlpha(0);
        imageGap = gap;
        card.invalidate();
    }

    private int direction() {
        int zone = Math.min(edge, getHeight() / 3);
        return fingerY < zone ? -1 : fingerY > getHeight() - zone ? 1 : 0;
    }

    private void scheduleScroll() {
        if (scrollPosted || direction() == 0 || !canScrollList(direction())) return;
        scrollPosted = true;
        postOnAnimation(scroll);
    }

    private void stopEdgeScroll() {
        scrollPosted = false;
        removeCallbacks(scroll);
    }

    private final Runnable scroll = new Runnable() {
        @Override public void run() {
            scrollPosted = false;
            if (card == null || settlingTo >= 0 || direction() == 0 || !canScrollList(direction())) return;
            if (!current.getAsBoolean()) {
                cancel();
                return;
            }
            session.scrolled();
            scrollListBy(direction() * step);
            updateGap();
            scheduleScroll();
        }
    };

    private void settle(int target) {
        stopEdgeScroll();
        View gap = getChildAt(session.gap() - getFirstVisiblePosition());
        if (target < 0 || gap == null) {
            cancel();
            return;
        }
        settlingTo = target;
        RowDrag source = session;
        card.animate().cancel();
        if (!ValueAnimator.areAnimatorsEnabled()) {
            finish(target);
            return;
        }
        card.animate().translationX(0).y(gap.getTop()).translationZ(0).scaleX(1).scaleY(1)
                .setDuration(145).withEndAction(() -> {
                    if (session == source) finish(target);
                }).start();
    }

    void cancel() { if (active()) finish(-1); }

    private void finish(int target) {
        RowDrag source = session;
        boolean commit = target >= 0 && target != source.from && current.getAsBoolean();
        if (commit && getChildCount() > 0) {
            dropFirst = getFirstVisiblePosition();
            dropOffset = getChildAt(0).getTop() - getPaddingTop();
        }
        session = null;
        current = null;
        grip = null;
        settlingTo = -1;
        stopEdgeScroll();
        requestDisallowInterceptTouchEvent(false);
        if (card != null) {
            card.animate().cancel();
            getOverlay().remove(card);
            card = null;
            image = null;
            slide.cancel();
            shifts.clear();
            for (int i = 0; i < getChildCount(); i++) resetRow(getChildAt(i));
            if (source.gap() != source.from) {
                // Also restore the real bindings if autosave fails or the drop is cancelled.
                ((BaseAdapter) getAdapter()).notifyDataSetChanged();
            }
        }
        if (commit) {
            try { source.drop(target); }
            finally { dropFirst = -1; }
        } else source.cancel();
        if (afterDrag != null) {
            post(afterDrag);
            afterDrag = null;
        }
    }

    @Override public void setAdapter(ListAdapter adapter) {
        cancel();
        super.setAdapter(adapter);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        if (!focused) cancel();
        super.onWindowFocusChanged(focused);
    }

    @Override protected void onDetachedFromWindow() {
        cancel();
        super.onDetachedFromWindow();
    }
}
