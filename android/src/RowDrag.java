package io.github.linhui0813byte.gymcoach;

import java.util.function.IntConsumer;
import java.util.function.IntUnaryOperator;

/** Captured at grip-down. Scrolling can recycle the source before the single allowed drop. */
final class RowDrag {
    final int from;
    private final IntUnaryOperator destination;
    private IntConsumer move;
    private IntUnaryOperator position;
    private int span, gap, target, crossed;
    private int landingTop, landingBottom;

    RowDrag(int from, IntUnaryOperator destination, IntConsumer move) {
        this.from = gap = target = from;
        this.destination = destination;
        this.move = move;
    }

    void lift(int index, IntUnaryOperator position) {
        this.position = position;
        span = position.applyAsInt(index + 1) - from;
    }

    int gap() { return gap; }
    int crossed() { return crossed; }
    void scrolled() { landingTop = landingBottom = 0; }

    // Project one contiguous block into its gap. All other rows retain their relative order.
    int originalAt(int displayed) { return originalAt(displayed, gap); }

    int originalAt(int displayed, int gap) { return project(displayed, from, gap); }

    // The inverse move locates the expanded header even when a peer passes its children.
    int displayedAt(int original) { return project(original, gap, from); }

    private int project(int displayed, int from, int gap) {
        if (gap == from) return displayed;
        if (displayed >= gap && displayed < gap + span) return from + displayed - gap;
        if (displayed >= from && displayed < gap) return displayed + span;
        if (displayed >= gap + span && displayed < from + span) return displayed - span;
        return displayed;
    }

    // A hit must be on a peer or the gap itself. Children and the Preview footer are distinct.
    int hit(int first, int count, int y, IntUnaryOperator top, IntUnaryOperator bottom) {
        if (move == null) return -1;
        for (int i = 0; i < count; i++) {
            if (y < top.applyAsInt(i)) break;
            if (y < bottom.applyAsInt(i)) {
                int original = originalAt(first + i);
                return original == from || destination.applyAsInt(original) >= 0 ? original : -1;
            }
        }
        return -1;
    }

    // Compare the card's leading edges to unanimated layout bounds. After a swap the
    // neighbor has moved one card height, so reversing crosses the same midpoint.
    int hover(int first, int count, int y, int cardTop, int height,
              IntUnaryOperator top, IntUnaryOperator bottom) {
        // Swapping unequal groups can put a child under a stationary finger. Retain
        // the crossed header's bounds only until the pointer leaves or the list scrolls.
        if (y < landingTop || y >= landingBottom) scrolled();
        if (hit(first, count, y, top, bottom) < 0) return landingTop < landingBottom ? target : -1;
        int next = target;
        for (int i = 0; i < count; i++) {
            int displayed = first + i;
            int original = originalAt(displayed);
            if (original == from) continue;
            int index = destination.applyAsInt(original);
            if (index < 0) continue;
            int middle = (top.applyAsInt(i) + bottom.applyAsInt(i)) / 2;
            if (displayed < gap && cardTop < middle) {
                next = position.applyAsInt(original > from ? index - 1 : index);
                crossed = displayed;
                break;
            }
            if (displayed > gap && cardTop + height > middle) {
                next = position.applyAsInt(original < from ? index + 1 : index);
                crossed = displayed;
            }
        }
        if (next != target) {
            int peer = originalAt(crossed);
            int peerSpan = position.applyAsInt(destination.applyAsInt(peer) + 1) - peer;
            if (span != peerSpan) {
                landingTop = top.applyAsInt(crossed - first);
                landingBottom = bottom.applyAsInt(crossed - first);
            } else scrolled();
        }
        target = next;
        // A downward move inserts after the entire destination workout.
        gap = next <= from ? next : position.applyAsInt(destination.applyAsInt(next) + 1) - span;
        return target;
    }

    void cancel() {
        scrolled();
        gap = target = from;
        move = null;
    }

    void drop(int position) {
        IntConsumer action = move;
        cancel();
        if (action == null || position < 0 || position == from) return;
        int to = destination.applyAsInt(position);
        if (to >= 0) action.accept(to);
    }
}
