package net.nabdhserv.myweather;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.util.LinkedHashMap;
import java.util.Locale;

public final class QiblaWidget extends AppWidgetProvider {
    static final String OPEN_QIBLA = "widgetOpenQibla";
    private static final double KAABA_LAT = 21.4224779;
    private static final double KAABA_LON = 39.8251832;
    private static final int GOLD = 0xFFFFD273;
    private static final int CYAN = 0xFFA9E7F9;

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id, manager.getAppWidgetOptions(id));
        WidgetTemperatureJob.schedule(context);
    }

    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id, options);
    }

    @Override public void onDisabled(Context context) {
        WidgetTemperatureJob.schedule(context);
    }

    static int[] ids(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, QiblaWidget.class));
    }

    static void updateAll(Context context) {
        var manager = AppWidgetManager.getInstance(context);
        for (int id : ids(context)) render(context, manager, id, manager.getAppWidgetOptions(id));
    }

    private static void render(Context context, AppWidgetManager manager, int id, Bundle options) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            var sizes = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            var layouts = new LinkedHashMap<SizeF, RemoteViews>();
            if (sizes != null) for (Object item : sizes) {
                if (!(item instanceof SizeF size) || !Float.isFinite(size.getWidth()) || !Float.isFinite(size.getHeight())
                    || size.getWidth() < 1 || size.getHeight() < 1 || layouts.containsKey(size)) continue;
                layouts.put(size, surface(context, id, (int) size.getWidth(), (int) size.getHeight()));
                if (layouts.size() == 4) break;
            }
            if (!layouts.isEmpty()) {
                manager.updateAppWidget(id, new RemoteViews(layouts));
                return;
            }
        }
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140);
        manager.updateAppWidget(id, surface(context, id, width, height));
    }

    static double bearing(double latitude, double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)
            || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return Double.NaN;
        double a = Math.toRadians(latitude);
        double b = Math.toRadians(KAABA_LAT);
        double delta = Math.toRadians(KAABA_LON - longitude);
        double y = Math.sin(delta) * Math.cos(b);
        double x = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(delta);
        if (Math.hypot(x, y) < 1e-12) return Double.NaN;
        return (Math.toDegrees(Math.atan2(y, x)) + 360) % 360;
    }

    static Intent openIntent(Context context) {
        return new Intent(context, MainActivity.class).putExtra(OPEN_QIBLA, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    static RemoteViews surface(Context context, int id, int width, int height) {
        var prefs = WeatherWidget.prefs(context);
        var city = WeatherWidget.readPayload(prefs);
        double angle = bearing(city.optDouble("lat"), city.optDouble("lon"));
        boolean wide = width >= 185 && width > height * 1.4;
        boolean square = !wide && width >= 125 && height >= 115;
        float density = context.getResources().getDisplayMetrics().density;
        int dialDp = Math.max(20, Math.min(128, wide
            ? Math.min(width / 2 - 12, height - 27) : square ? Math.min(width / 2 - 8, height - 56)
            : Math.min(width - 22, height - (height < 103 ? 49 : 73))));
        var widget = new RemoteViews(context.getPackageName(),
            wide ? R.layout.widget_qibla_wide : square ? R.layout.widget_qibla_square : R.layout.widget_qibla);
        widget.setInt(R.id.qibla_root, "setLayoutDirection",
            city.optBoolean("rtl", true) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        int dialPx = Math.min(256, Math.round(dialDp * density));
        widget.setViewVisibility(R.id.qibla_title, wide || height >= 103 ? View.VISIBLE : View.GONE);
        widget.setImageViewBitmap(R.id.qibla_dial, dial(dialPx, angle));
        widget.setTextViewText(R.id.qibla_city, city.optString("city", context.getString(R.string.widget_qibla_choose_city)));
        String angleLabel = Double.isFinite(angle)
            ? formatBearing(angle, city.optString("locale", "en")) + "°" : "—";
        widget.setTextViewText(R.id.qibla_bearing, angleLabel);
        widget.setContentDescription(R.id.qibla_dial, context.getString(R.string.widget_qibla_true_north) + " · " + angleLabel);
        String temp = WidgetTemperatureJob.temperature(WidgetTemperatureJob.effective(prefs, city), city,
            city.optString("unit", "c"), city.optString("locale", "en"));
        widget.setTextViewText(R.id.qibla_temperature, square ? context.getString(R.string.widget_qibla_temperature, temp) : temp);
        widget.setContentDescription(R.id.qibla_temperature, context.getString(R.string.widget_qibla_temperature, temp));
        widget.setOnClickPendingIntent(R.id.qibla_root, PendingIntent.getActivity(context, id, openIntent(context),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return widget;
    }

    private static String formatBearing(double angle, String locale) {
        return java.text.NumberFormat.getIntegerInstance(Locale.forLanguageTag(locale)).format(Math.round(angle) % 360);
    }

    static Bitmap dial(int pixels, double bearing) {
        Bitmap bitmap = Bitmap.createBitmap(pixels, pixels, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.scale(pixels / 160f, pixels / 160f);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(0x703A718B);
        paint.setStyle(Paint.Style.FILL);
        canvas.drawCircle(80, 80, 74, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1.5f);
        paint.setColor(CYAN);
        canvas.drawCircle(80, 80, 73, paint);
        for (int i = 0; i < 48; i++) {
            paint.setAlpha(i % 4 == 0 ? 210 : 100);
            canvas.save();
            canvas.rotate(i * 7.5f, 80, 80);
            canvas.drawLine(80, 11, 80, i % 4 == 0 ? 21 : 15, paint);
            canvas.restore();
        }
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(CYAN);
        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextSize(19);
        paint.setTextAlign(Paint.Align.CENTER);
        if (Double.isFinite(bearing)) {
            canvas.save();
            canvas.rotate((float) bearing, 80, 80);
            paint.setColor(GOLD);
            paint.setStrokeWidth(5.5f);
            paint.setStrokeCap(Paint.Cap.ROUND);
            canvas.drawLine(80, 80, 80, 32, paint);
            Path arrow = new Path();
            arrow.moveTo(80, 24);
            arrow.lineTo(69, 41);
            arrow.lineTo(91, 41);
            arrow.close();
            canvas.drawPath(arrow, paint);
            canvas.restore();
            double radians = Math.toRadians(bearing);
            float x = 80 + 45 * (float) Math.sin(radians);
            float y = 80 - 45 * (float) Math.cos(radians);
            paint.setColor(GOLD);
            canvas.drawCircle(x, y, 15, paint);
            paint.setColor(0xFF15191D);
            canvas.drawRoundRect(x - 11, y - 10, x + 11, y + 10, 2, 2, paint);
            paint.setColor(0xFF45494D);
            canvas.drawRect(x - 11, y - 10, x + 11, y - 5, paint);
            paint.setColor(GOLD);
            canvas.drawRect(x - 11, y - 3, x + 11, y + 1, paint);
            canvas.drawRect(x + 2, y + 2, x + 5, y + 6, paint);
            canvas.drawCircle(80, 80, 4, paint);
        }
        paint.setColor(0xFF14304D);
        canvas.drawRoundRect(67, 4, 93, 23, 7, 7, paint);
        paint.setColor(CYAN);
        paint.setTextSize(15);
        canvas.drawText("N", 80, 19, paint);
        return bitmap;
    }
}
