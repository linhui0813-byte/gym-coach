package io.github.linhui0813byte.gymcoach;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** Line icons drawn in a square viewport, independently of their touch area. */
final class ClassicIcon extends Drawable {
    enum Mark { BOOK, DUMBBELL, ADD, PLUS, CHECK, MINUS, GRIP, MORE, BACK, FORWARD, RIGHT, UP, DOWN,
        EDIT, TRASH, DOWNLOAD, CLOSE, IMAGE }

    private final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final int size, background;
    private final float scale;

    ClassicIcon(Mark mark, int color, int size) {
        this.size = size;
        pen.setColor(color);
        pen.setStyle(Paint.Style.STROKE);
        pen.setStrokeWidth(2);
        pen.setStrokeCap(Paint.Cap.ROUND);
        pen.setStrokeJoin(Paint.Join.ROUND);
        switch (mark) {
            case BOOK:
                path.moveTo(12, 6);
                path.cubicTo(9, 4, 5, 4, 2, 5);
                path.lineTo(2, 19);
                path.cubicTo(5, 18, 9, 18, 12, 20);
                path.cubicTo(15, 18, 19, 18, 22, 19);
                path.lineTo(22, 5);
                path.cubicTo(19, 4, 15, 4, 12, 6);
                path.lineTo(12, 20);
                break;
            case DUMBBELL:
                line(1,12,23,12);
                for (int x : new int[]{4,20}) line(x,8,x,16);
                for (int x : new int[]{7,17}) line(x,5,x,19);
                break;
            case ADD:
            case PLUS: line(12,5,12,19); line(5,12,19,12); break;
            case CHECK: line(4,12,10,18,21,6); break;
            case MINUS: line(5,12,19,12); break;
            case GRIP:
                for (int y = 5; y <= 19; y += 7) { dot(9,y,1.65f); dot(15,y,1.65f); }
                break;
            case MORE:
                for (int y = 5; y <= 19; y += 7) dot(12,y,1.8f);
                break;
            case BACK: line(20,12,4,12); line(11,5,4,12,11,19); break;
            case FORWARD: line(4,12,20,12); line(13,5,20,12,13,19); break;
            case RIGHT: line(9,5,16,12,9,19); break;
            case UP: line(5,15,12,8,19,15); break;
            case DOWN: line(5,9,12,16,19,9); break;
            case EDIT:
                line(4,20,5,15,17,3,21,7,9,19,4,20);
                line(14,6,18,10);
                break;
            case TRASH:
                line(3,6,21,6); line(9,6,9,3,15,3,15,6);
                line(5,6,6,21,18,21,19,6);
                line(10,10,10,17); line(14,10,14,17);
                break;
            case DOWNLOAD:
                line(12,3,12,15); line(7,10,12,15,17,10);
                line(3,15,3,20,21,20,21,15);
                break;
            case CLOSE: line(6,6,18,18); line(6,18,18,6); break;
            case IMAGE:
                path.addRoundRect(3,4,21,20,3,3,Path.Direction.CW);
                path.addCircle(9,9,1,Path.Direction.CW);
                line(4,18,10,13,13,16,17,12,21,16);
                break;
        }
        boolean select = mark == Mark.CHECK || mark == Mark.PLUS;
        background = select ? (mark == Mark.CHECK ? Views.BLUE : 0xffe8f0ff)
                : mark == Mark.MINUS ? 0xffeff3f8 : 0;
        scale = background == 0 ? 1f : .62f;
        if (background != 0) pen.setStrokeWidth(2.6f);
    }

    private void line(float x, float y, float... points) {
        path.moveTo(x, y);
        for (int i = 0; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
    }

    private void dot(float x, float y, float radius) {
        pen.setStyle(Paint.Style.FILL);
        path.addCircle(x, y, radius, Path.Direction.CW);
    }

    @Override public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        canvas.save();
        canvas.translate(bounds.exactCenterX(), bounds.exactCenterY());
        float side = Math.min(bounds.width(), bounds.height());
        if (background != 0) {
            int color = pen.getColor();
            pen.setColor(background);
            pen.setStyle(Paint.Style.FILL);
            canvas.drawCircle(0, 0, side / 2, pen);
            pen.setColor(color);
            pen.setStyle(Paint.Style.STROKE);
        }
        canvas.scale(side * scale / 24, side * scale / 24);
        canvas.translate(-12, -12);
        canvas.drawPath(path, pen);
        canvas.restore();
    }

    @Override public int getIntrinsicWidth() { return size; }
    @Override public int getIntrinsicHeight() { return size; }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public void setAlpha(int alpha) { pen.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { pen.setColorFilter(filter); invalidateSelf(); }
}
