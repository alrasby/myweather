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

    @Override public void onDeleted(Context context, int[] removed) {
        for (int id : removed) {
            if (QiblaLiveService.current(id) != null) context.stopService(QiblaLiveService.intent(context, id));
            WeatherWidget.prefs(context).edit().remove(SETTINGS + id).apply();
        }
    }

    static final String SETTINGS = "qibla_appearance.";

    record Options(String city, boolean temperature, boolean live, boolean ocean, boolean gear,
                   WeatherWidget.WidgetAppearance appearance) {
        Options(String city, boolean temperature, boolean live, boolean ocean) {
            this(city, temperature, live, ocean, true, null);
        }

        WeatherWidget.WidgetAppearance glassAppearance() {
            if (appearance != null) return appearance;
            return new WeatherWidget.WidgetAppearance(false, false, false, 100, true,
                ocean ? "teal" : "midnight", 50, 75, 85, city, "auto", "rounded", "classic", "", "humidity");
        }

        static Options fromJson(org.json.JSONObject json) {
            return new Options(json.optString("city"), json.optBoolean("temperature", true),
                json.optBoolean("live", true), json.optBoolean("ocean"), json.optBoolean("gear", true),
                json.optJSONObject("appearance") == null ? null :
                    WeatherWidget.WidgetAppearance.fromJson(json.optJSONObject("appearance")));
        }

        org.json.JSONObject toJson() throws org.json.JSONException {
            return new org.json.JSONObject().put("city", city).put("temperature", temperature)
                .put("live", live).put("ocean", ocean).put("gear", gear)
                .put("appearance", appearance == null ? null : appearance.toJson());
        }
    }

    static Options options(Context context, int id) {
        String value = WeatherWidget.prefs(context).getString(SETTINGS + id, "{}");
        try { return Options.fromJson(new org.json.JSONObject(value)); }
        catch (org.json.JSONException invalid) { return Options.fromJson(new org.json.JSONObject()); }
    }

    static void saveOptions(Context context, int id, Options value) throws org.json.JSONException {
        WeatherWidget.prefs(context).edit().putString(SETTINGS + id, value.toJson().toString()).apply();
        if (!value.live() && QiblaLiveService.current(id) != null) context.stopService(QiblaLiveService.intent(context, id));
        updateOne(context, id);
        WidgetTemperatureJob.schedule(context);
    }

    static org.json.JSONObject cityFor(org.json.JSONObject payload, Options options) {
        if (options.city().isEmpty()) return payload;
        var city = WeatherWidget.pickCity(payload, options.city());
        return city == payload && !options.city().equals(payload.optString("id"))
            ? new org.json.JSONObject() : city;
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

    static void updateOne(Context context, int id) {
        var manager = AppWidgetManager.getInstance(context);
        for (int owned : ids(context)) if (owned == id) {
            render(context, manager, id, manager.getAppWidgetOptions(id));
            return;
        }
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
        return surface(context, id, width, height, options(context, id));
    }

    static RemoteViews surface(Context context, int id, int width, int height, Options options) {
        var prefs = WeatherWidget.prefs(context);
        var payload = WeatherWidget.readPayload(prefs);
        var city = cityFor(payload, options);
        Context localized = WidgetSettingsActivity.localizedContext(context);
        String language = localized.getResources().getConfiguration().getLocales().get(0).getLanguage();
        var live = QiblaLiveService.current(id);
        double angle = live == null ? bearing(city.optDouble("lat"), city.optDouble("lon")) : live.bearing();
        double heading = live == null ? Double.NaN : live.heading();
        boolean aligned = live != null && live.aligned();
        boolean wide = width >= 185 && width > height * 1.4;
        boolean square = !wide && width >= 125 && height >= 115;
        float density = context.getResources().getDisplayMetrics().density;
        int dialDp = Math.max(24, Math.min(176, wide
            ? Math.min(width / 2 - 9, height - (options.temperature() ? 38 : 25))
            : Math.min(width - 15, height - (height < 103 ? 44 : 54))));
        var widget = new RemoteViews(context.getPackageName(),
            wide ? R.layout.widget_qibla_wide : square ? R.layout.widget_qibla_square : R.layout.widget_qibla);
        widget.setInt(R.id.qibla_container, "setLayoutDirection",
            "ar".equals(language) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        WeatherWidget.fitInsets(widget, R.id.qibla_root, context, width, height);
        var appearance = options.glassAppearance();
        String tint = WidgetStudio.effectiveTint(context, appearance);
        boolean dark = WeatherWidget.isDarkGlass(context, tint, appearance.dark());
        float raster = Math.min(density, Math.min(360f / Math.max(1, width), 280f / Math.max(1, height)));
        widget.setImageViewBitmap(R.id.qibla_background, WeatherWidget.glass(
            Math.max(1, Math.round(width * raster)), Math.max(1, Math.round(height * raster)),
            appearance.opacity(), dark, raster, tint, appearance.tone(), appearance.strength(),
            appearance.gradient(), WeatherWidget.widgetShape(appearance.shape(), width, height), context));
        int foreground = WeatherWidget.widgetTextColor(context, tint, dark);
        float font = Math.min(appearance.font() / 100f, width < 115 || height < 105 ? 1.05f : 1.25f);
        widget.setTextColor(R.id.qibla_title, foreground);
        widget.setTextColor(R.id.qibla_city, foreground);
        widget.setTextColor(R.id.qibla_temperature, foreground);
        widget.setTextColor(R.id.qibla_settings, foreground);
        widget.setTextViewTextSize(R.id.qibla_title, android.util.TypedValue.COMPLEX_UNIT_SP, (width < 115 ? 12 : 14) * font);
        widget.setTextViewTextSize(R.id.qibla_city, android.util.TypedValue.COMPLEX_UNIT_SP, 11 * font);
        widget.setTextViewTextSize(R.id.qibla_temperature, android.util.TypedValue.COMPLEX_UNIT_SP, (square ? 11 : 13) * font);
        widget.setTextViewTextSize(R.id.qibla_live, android.util.TypedValue.COMPLEX_UNIT_SP, 11 * font);
        widget.setViewVisibility(R.id.qibla_settings, options.gear() ? View.VISIBLE : View.GONE);
        widget.setTextViewText(R.id.qibla_title, localized.getString(R.string.widget_qibla_title));
        int dialPx = Math.min(352, Math.round(dialDp * density));
        String cityName = city.optString("city", localized.getString(R.string.widget_qibla_choose_city));
        if (live != null) {
            cityName = localized.getString(live.location() == null ? R.string.widget_qibla_live_locating :
                live.lowAccuracy() ? R.string.widget_qibla_live_calibrate :
                aligned ? R.string.widget_qibla_aligned : R.string.widget_qibla_live_here);
        }
        widget.setTextViewText(R.id.qibla_city, cityName);
        String angleLabel = Double.isFinite(angle)
            ? formatBearing(angle, payload.optString("locale", language)) + "°" : "—";
        widget.setImageViewBitmap(R.id.qibla_dial, dial(dialPx, angle, heading, angleLabel, aligned));
        widget.setContentDescription(R.id.qibla_dial, localized.getString(R.string.widget_qibla_true_north) + " · " + angleLabel);
        String temp = WidgetTemperatureJob.temperature(WidgetTemperatureJob.effective(prefs, city), city,
            payload.optString("unit", "c"), payload.optString("locale", language));
        if (live != null && !nearbyWeather(city, live.location())) temp = "—";
        widget.setViewVisibility(R.id.qibla_live, Build.VERSION.SDK_INT >= 26 && (options.live() || live != null) ? View.VISIBLE : View.GONE);
        if (Build.VERSION.SDK_INT >= 26) {
            widget.setTextViewText(R.id.qibla_live, localized.getString(live == null
                ? R.string.widget_qibla_live : R.string.widget_qibla_live_stop));
            if (id != AppWidgetManager.INVALID_APPWIDGET_ID) widget.setOnClickPendingIntent(R.id.qibla_live, liveAction(context, id, live != null));
        }
        widget.setViewVisibility(R.id.qibla_temperature, options.temperature() ? View.VISIBLE : View.GONE);
        widget.setTextViewText(R.id.qibla_temperature, square ? localized.getString(R.string.widget_qibla_temperature, temp) : temp);
        widget.setContentDescription(R.id.qibla_temperature, localized.getString(R.string.widget_qibla_temperature, temp));
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return widget;
        Intent settings = new Intent(context, QiblaWidgetSettingsActivity.class)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        widget.setContentDescription(R.id.qibla_settings, localized.getString(R.string.widget_qibla_settings));
        widget.setOnClickPendingIntent(R.id.qibla_settings, PendingIntent.getActivity(context, id, settings,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent open = openIntent(context);
        if (!options.city().isEmpty()) open.putExtra(WeatherWidget.OPEN_CITY, options.city());
        widget.setOnClickPendingIntent(R.id.qibla_root, PendingIntent.getActivity(context, id, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return widget;
    }

    private static boolean nearbyWeather(org.json.JSONObject city, android.location.Location fix) {
        double lat = city.optDouble("lat"), lon = city.optDouble("lon");
        if (fix == null || !Double.isFinite(lat) || !Double.isFinite(lon)) return false;
        float[] distance = new float[1];
        android.location.Location.distanceBetween(lat, lon, fix.getLatitude(), fix.getLongitude(), distance);
        return distance[0] <= 15_000;
    }

    private static PendingIntent liveAction(Context context, int id, boolean active) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent intent = QiblaLiveService.intent(context, id);
        if (active) return PendingIntent.getService(context, id, intent.setAction(QiblaLiveService.STOP), flags);
        return PendingIntent.getActivity(context, id, new Intent(context, QiblaLivePermissionActivity.class)
            .putExtra(QiblaLiveService.WIDGET_ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), flags);
    }

    private static String formatBearing(double angle, String locale) {
        return java.text.NumberFormat.getIntegerInstance(Locale.forLanguageTag(locale)).format(Math.round(angle) % 360);
    }

    static Bitmap dial(int pixels, double bearing) {
        return dial(pixels, bearing, Double.NaN);
    }

    static Bitmap dial(int pixels, double bearing, double heading) {
        return dial(pixels, bearing, heading,
            Double.isFinite(bearing) ? formatBearing(bearing, "en") + "°" : "—", false);
    }

    private static Bitmap dial(int pixels, double bearing, double heading, String angleLabel, boolean aligned) {
        double north = Double.isFinite(heading) ? -heading : 0;
        if (Double.isFinite(heading)) bearing = QiblaLiveService.relative(bearing, heading);
        Bitmap bitmap = Bitmap.createBitmap(pixels, pixels, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        canvas.scale(pixels / 160f, pixels / 160f);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(aligned ? 0x8034D399 : 0x70407388);
        canvas.drawCircle(80, 80, 75, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(1.4f);
        paint.setColor(aligned ? 0xFF34D399 : CYAN);
        canvas.drawCircle(80, 80, 74, paint);
        paint.setColor(0x729ACADB);
        canvas.drawCircle(80, 80, 67, paint);

        canvas.save();
        canvas.rotate((float) north, 80, 80);
        for (int i = 0; i < 72; i++) {
            paint.setColor(i % 3 == 0 ? 0xB5C5E9F4 : 0x5FA9D0E1);
            paint.setStrokeWidth(i % 18 == 0 ? 1.9f : 1.1f);
            canvas.save();
            canvas.rotate(i * 5f, 80, 80);
            canvas.drawLine(80, 14, 80, i % 18 == 0 ? 25 : i % 3 == 0 ? 21 : 17, paint);
            canvas.restore();
        }
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0xFFFF7585);
        polygon(canvas, paint, 80, 36, 87, 58, 80, 54, 73, 58);
        canvas.restore();

        paint.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        paint.setTextAlign(Paint.Align.CENTER);
        String[] cardinals = {"N", "E", "S", "W"};
        for (int i = 1; i < cardinals.length; i++) {
            double radians = Math.toRadians(north + 90 * i);
            float x = 80 + 51 * (float) Math.sin(radians);
            float y = Math.min(120, 80 - 51 * (float) Math.cos(radians));
            paint.setColor(CYAN);
            paint.setTextSize(13);
            canvas.drawText(cardinals[i], x, y + 4, paint);
        }
        if (Double.isFinite(bearing)) {
            canvas.save();
            canvas.rotate((float) bearing, 80, 80);
            paint.setColor(0xFF9C692C);
            polygon(canvas, paint, 80, 9, 99, 87, 80, 76, 61, 87);
            paint.setColor(aligned ? 0xFF34D399 : GOLD);
            polygon(canvas, paint, 80, 13, 96, 83, 80, 73, 64, 83);
            canvas.restore();

            // Keep the Kaaba upright even when the needle rotates like the in-app compass.
            double radians = Math.toRadians(bearing);
            float markerRadius = Math.abs(bearing - 180) < 32 ? 38 : 45;
            float x = 80 + markerRadius * (float) Math.sin(radians);
            float y = 80 - markerRadius * (float) Math.cos(radians);
            canvas.save();
            canvas.translate(x, y);
            paint.setColor(0xFA0D253B);
            canvas.drawCircle(0, 0, 15, paint);
            paint.setColor(0xFF62646A);
            polygon(canvas, paint, -11, -6, 0, -12, 11, -6, 0, -1);
            paint.setColor(0xFF272A30);
            polygon(canvas, paint, -11, -6, 0, -1, 0, 11, -11, 5);
            paint.setColor(0xFF15191D);
            polygon(canvas, paint, 0, -1, 11, -6, 11, 5, 0, 11);
            paint.setColor(GOLD);
            polygon(canvas, paint, -11, -3, 0, 2, 11, -3, 11, 0, 0, 5, -11, 0);
            canvas.restore();
            paint.setColor(GOLD);
            canvas.drawCircle(80, 80, 6, paint);
            paint.setColor(0xFFF3FAFF);
            canvas.drawCircle(80, 80, 3, paint);
        }
        double northRadians = Math.toRadians(north);
        float northX = 80 + 64 * (float) Math.sin(northRadians);
        float northY = 80 - 64 * (float) Math.cos(northRadians);
        paint.setColor(0xFF14304D);
        canvas.drawRoundRect(northX - 11, northY - 10, northX + 11, northY + 8, 7, 7, paint);
        paint.setColor(0xFFFF8B98);
        paint.setTextSize(15);
        canvas.drawText(cardinals[0], northX, northY + 5, paint);
        paint.setColor(0xF0102740);
        canvas.drawRoundRect(55, 126, 105, 147, 8, 8, paint);
        paint.setColor(0xFFF3FAFF);
        paint.setTextSize(14);
        canvas.drawText(angleLabel, 80, 141, paint);
        return bitmap;
    }

    private static void polygon(Canvas canvas, Paint paint, float... points) {
        var path = new Path();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        path.close();
        canvas.drawPath(path, paint);
    }
}
