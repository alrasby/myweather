package net.nabdhserv.myweather;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Shader;
import org.json.JSONObject;

public final class WeatherGlyphs {
    private static Bitmap moonFace;

    private WeatherGlyphs() {
    }

    public static Bitmap[] frames(String kind, int px, boolean dark) {
        Bitmap[] out = new Bitmap[3];
        for (int i = 0; i < 3; i++) {
            out[i] = frame(kind, px, dark, i);
        }
        return out;
    }

    public static Bitmap frame(String kind, int px, boolean dark, int step) {
        return render(null, kind, px, dark, step, false, Double.NaN, false);
    }

    private static synchronized Bitmap moonFace(Context context) {
        if (moonFace == null) {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 2;
            moonFace = BitmapFactory.decodeResource(context.getResources(), R.drawable.widget_moon_face, options);
        }
        return moonFace;
    }

    static Bitmap studioFrame(Context context, String kind, int px, boolean dark) {
        return studioFrame(context, kind, px, dark, Double.NaN, false);
    }

    static Bitmap studioFrame(Context context, String kind, int px, boolean dark, double phase, boolean south) {
        Bitmap face = ("moon".equals(kind) || "partly-night".equals(kind)) ? moonFace(context) : null;
        return render(face, kind, px, dark, 0, true, phase, south);
    }

    static double currentLunarPhase(JSONObject payload, long now) {
        double phase = payload.optDouble("lunarPhase");
        long sample = payload.optLong("lunarAt");
        long elapsed = now - sample;
        if (!Double.isFinite(phase) || phase < 0.0d || phase >= 1.0d || sample <= 0 || elapsed < 0 || elapsed > 259200000) {
            return Double.NaN;
        }
        double current = (elapsed / 2.5514428768992E9d) + phase;
        return current - Math.floor(current);
    }

    private static Bitmap render(Bitmap face, String kind, int px, boolean dark, int step, boolean studio, double phase, boolean south) {
        int size = Math.max(24, px);
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        canvas.scale(size / 48.0f, size / 48.0f);
        draw(canvas, kind == null ? "cloud" : kind, dark, step, studio, phase, south, face);
        return bmp;
    }

    private static void draw(Canvas canvas, String kind, boolean dark, int step, boolean studio, double phase, boolean south, Bitmap face) {
        int cloud = Color.parseColor("#78ACCE");
        int drop = (studio && dark) ? -9316865 : -14181920;
        int snow = Color.parseColor("#EDF8FF");
        if (!"sun".equals(kind)) {
            if (!"moon".equals(kind)) {
                if (!"partly".equals(kind)) {
                    if (!"partly-night".equals(kind)) {
                        if (!"rain".equals(kind)) {
                            if (!"snow".equals(kind)) {
                                if (!"storm".equals(kind)) {
                                    if (!"fog".equals(kind)) {
                                        cloud(canvas, ((step - 1) * 0.28f) + 24.0f, 25.2f, 1.62f, cloud, studio, dark);
                                        return;
                                    } else {
                                        fog(canvas, step, cloud);
                                        return;
                                    }
                                }
                                cloud(canvas, 24.0f, 17.0f, 0.92f, cloud, studio, dark);
                                bolt(canvas, Color.parseColor(step == 1 ? "#FFE08A" : "#F0B429"));
                                return;
                            }
                            cloud(canvas, 24.0f, 18.0f, 0.92f, cloud, studio, dark);
                            flakes(canvas, step, snow);
                            return;
                        }
                        cloud(canvas, 24.0f, 18.0f, 0.92f, cloud, studio, dark);
                        drops(canvas, step, drop);
                        return;
                    }
                    drawMoon(canvas, 31.0f, 16.0f, studio ? 8.5f : 7.0f, step, phase, south, face);
                    cloud(canvas, (step * 0.8f) + 20.0f, 31.0f, 1.0f, cloud, studio, dark);
                    return;
                }
                sun(canvas, 31.0f, 16.0f, 6.2f, step * 16.0f, studio);
                cloud(canvas, (step * 0.8f) + 20.0f, 30.0f, 1.0f, cloud, studio, dark);
                return;
            }
            drawMoon(canvas, 24.0f, 24.0f, studio ? 15.0f : 11.0f, step, phase, south, face);
            return;
        }
        sun(canvas, 24.0f, 24.0f, 8.6f, step * 18.0f, studio);
    }

    private static void sun(Canvas canvas, float cx, float cy, float r, float turn, boolean studio) {
        Paint ray = paint(Color.parseColor("#FFE08A"));
        ray.setStyle(Paint.Style.STROKE);
        ray.setStrokeWidth(2.2f);
        ray.setStrokeCap(Paint.Cap.ROUND);
        canvas.save();
        canvas.rotate(turn, cx, cy);
        for (int i = 0; i < 8; i++) {
            canvas.save();
            canvas.rotate(i * 45.0f, cx, cy);
            canvas.drawLine(cx, (cy - r) - 5.2f, cx, (cy - r) - 1.6f, ray);
            canvas.restore();
        }
        canvas.restore();
        Paint disc = paint(-605115);
        if (studio) {
            disc.setShader(new LinearGradient(cx - r, cy - r, cx + r, cy + r, -3672, -25055, Shader.TileMode.CLAMP));
        }
        canvas.drawCircle(cx, cy, r, disc);
    }

    private static void drawMoon(Canvas canvas, float cx, float cy, float r, int step, double phase, boolean south, Bitmap face) {
        float f;
        if (face == null) {
            moon(canvas, cx, cy, r, step);
            return;
        }
        BitmapShader shader = new BitmapShader(face, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        Matrix matrix = new Matrix();
        matrix.setScale((r * 2.0f) / face.getWidth(), (2.0f * r) / face.getHeight());
        matrix.postTranslate(cx - r, cy - r);
        shader.setLocalMatrix(matrix);
        Paint surface = paint(-1);
        surface.setShader(shader);
        canvas.drawCircle(cx, cy, r, surface);
        double phase2 = Double.isFinite(phase) ? phase : 0.18d;
        float side = ((phase2 > 0.5d ? 1 : (phase2 == 0.5d ? 0 : -1)) < 0) != south ? 1.0f : -1.0f;
        float terminator = (float) Math.cos(2.0d * phase2 * 3.141592653589793d);
        Path lit = new Path();
        lit.moveTo(cx, cy - r);
        int i = 1;
        while (true) {
            f = 0.0f;
            if (i > 24) {
                break;
            }
            float y = (i / 12.0f) - 1.0f;
            BitmapShader shader2 = shader;
            float edge = (float) Math.sqrt(Math.max(0.0f, 1.0f - (y * y)));
            float f2 = (side * r * edge) + cx;
            float edge2 = cy + (r * y);
            lit.lineTo(f2, edge2);
            i++;
            shader = shader2;
        }
        int i2 = 23;
        while (i2 >= 0) {
            float y2 = (i2 / 12.0f) - 1.0f;
            float edge3 = (float) Math.sqrt(Math.max(f, 1.0f - (y2 * y2)));
            lit.lineTo((side * r * edge3 * terminator) + cx, (r * y2) + cy);
            i2--;
            f = 0.0f;
        }
        lit.close();
        Path shade = new Path();
        shade.setFillType(Path.FillType.EVEN_ODD);
        shade.addCircle(cx, cy, r, Path.Direction.CW);
        shade.addPath(lit);
        canvas.drawPath(shade, paint(-1290526669));
    }

    private static void moon(Canvas canvas, float cx, float cy, float r, int step) {
        canvas.drawCircle(cx, cy, r, paint(Color.parseColor("#F4E7B8")));
        Paint cut = paint(0);
        cut.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));
        canvas.drawCircle((0.48f * r) + cx + (step * 0.4f), cy - (0.22f * r), 0.78f * r, cut);
    }

    private static void cloud(Canvas canvas, float cx, float cy, float sc, int color, boolean studio, boolean dark) {
        Paint p = paint(color);
        if (studio) {
            p.setShader(new LinearGradient(cx, cy - (11.0f * sc), cx, cy + (sc * 8.0f), dark ? -787457 : -2624513, dark ? -9779718 : -12673071, Shader.TileMode.CLAMP));
        }
        canvas.drawCircle(cx - (sc * 7.0f), (1.5f * sc) + cy, 6.2f * sc, p);
        canvas.drawCircle(cx, cy - (3.0f * sc), sc * 8.0f, p);
        canvas.drawCircle((sc * 8.0f) + cx, (1.2f * sc) + cy, 6.4f * sc, p);
        canvas.drawRoundRect(cx - (13.0f * sc), cy, cx + (14.0f * sc), cy + (8.5f * sc), sc * 5.0f, sc * 5.0f, p);
        Paint shine = paint(Color.parseColor("#C6E4F3"));
        shine.setAlpha(176);
        canvas.drawArc(cx - (6.0f * sc), cy - (8.0f * sc), cx + (7.0f * sc), cy + (5.0f * sc), 198.0f, 88.0f, false, shine);
    }

    private static void drops(Canvas canvas, int step, int color) {
        Paint p = paint(color);
        float[] xs = {16.0f, 24.0f, 32.0f};
        for (int i = 0; i < xs.length; i++) {
            float y = (((step * 4.0f) + (i * 3.5f)) % 11.0f) + 30.0f;
            canvas.drawRoundRect(xs[i], y, 2.1f + xs[i], y + 6.2f, 1.2f, 1.2f, p);
        }
    }

    private static void flakes(Canvas canvas, int step, int color) {
        Paint p = paint(color);
        float[] xs = {16.0f, 24.0f, 33.0f};
        for (int i = 0; i < xs.length; i++) {
            float y = (((step * 3.5f) + (i * 4.0f)) % 10.0f) + 31.0f;
            canvas.drawCircle(xs[i], y, 1.7f, p);
        }
    }

    private static void bolt(Canvas canvas, int color) {
        Path path = new Path();
        path.moveTo(27.0f, 24.0f);
        path.lineTo(20.0f, 33.0f);
        path.lineTo(24.5f, 33.0f);
        path.lineTo(21.0f, 42.0f);
        path.lineTo(31.0f, 30.5f);
        path.lineTo(26.0f, 30.5f);
        path.close();
        canvas.drawPath(path, paint(color));
    }

    private static void fog(Canvas canvas, int step, int color) {
        Paint p = paint(color);
        float shift = (step - 1) * 1.4f;
        canvas.drawRoundRect(shift + 10.0f, 16.0f, shift + 36.0f, 19.2f, 2.0f, 2.0f, p);
        p.setAlpha(170);
        canvas.drawRoundRect(13.0f - shift, 24.0f, 37.0f - shift, 27.2f, 2.0f, 2.0f, p);
        p.setAlpha(120);
        canvas.drawRoundRect(shift + 11.0f, 32.0f, shift + 33.0f, 35.2f, 2.0f, 2.0f, p);
    }

    private static Paint paint(int color) {
        Paint p = new Paint(1);
        p.setColor(color);
        return p;
    }
}
