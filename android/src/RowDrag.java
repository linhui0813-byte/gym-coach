package io.github.linhui0813byte.gymcoach;

import java.util.function.IntConsumer;
import java.util.function.IntUnaryOperator;

/** Captured at grip-down. Scrolling can recycle the source before the single allowed drop. */
final class RowDrag {
    final int from;
    private final IntUnaryOperator destination;
    private IntConsumer move;

    RowDrag(int from, IntUnaryOperator destination, IntConsumer move) {
        this.from = from;
        this.destination = destination;
        this.move = move;
    }

    // Return a flat adapter position for the marker and drop, even with clipped, unequal rows.
    int hit(int first, int count, int y, IntUnaryOperator top, IntUnaryOperator bottom) {
        if (move == null) return -1;
        for (int i = 0; i < count; i++) {
            if (y < top.applyAsInt(i)) break;
            if (y < bottom.applyAsInt(i)) {
                int position = first + i;
                return position != from && destination.applyAsInt(position) >= 0 ? position : -1;
            }
        }
        return -1;
    }

    void cancel() { move = null; }

    void drop(int position) {
        IntConsumer action = move;
        cancel();
        if (action == null || position < 0 || position == from) return;
        int to = destination.applyAsInt(position);
        if (to >= 0) action.accept(to);
    }
}
