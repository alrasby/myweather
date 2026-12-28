package net.nabdhserv.myweather;

import android.content.Context;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetForecast {
    private WidgetForecast() {}

    static RemoteViews render(Context context, int width, int height,
                              WeatherWidget.WidgetAppearance appearance) {
        boolean strip = width >= 220 && height < 128;
        boolean detail = width >= 285 && height >= 220;
        int columnsWidth = width - (strip ? 88 : 22);
        int columnWidth = Math.max(34, Math.round(42 * Math.min(1.25f, appearance.font() / 100f)));
        int count = Math.max(2, Math.min(strip ? 5 : 6, columnsWidth / columnWidth));
        int layout = detail ? R.layout.widget_forecast_detail : strip
            ? R.layout.widget_forecast_strip : R.layout.widget_forecast_compact;
        var prefs = WeatherWidget.prefs(context);
        JSONObject root = WeatherWidget.readPayload(prefs);
        JSONObject data = WeatherWidget.pickCity(root, appearance.city());
        var views = new RemoteViews(context.getPackageName(), layout);
        WeatherWidget.fitInsets(views, R.id.widget_body, context, width, height);
        boolean rtl = root.optBoolean("rtl", true);
        views.setInt(R.id.root, "setLayoutDirection", rtl ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        String tint = appearance.tint();
        boolean dark = WeatherWidget.isDarkGlass(context, tint, appearance.dark());
        int color = WeatherWidget.widgetTextColor(context, tint, dark);
        int muted = dark ? 0xFFC6D8E5 : 0xFF334B60;
        float density = context.getResources().getDisplayMetrics().density;
        float raster = Math.min(density, Math.min(400f / width, 280f / height));
        views.setImageViewBitmap(R.id.bg, WeatherWidget.glass(
            Math.max(1, Math.round(width * raster)), Math.max(1, Math.round(height * raster)),
            appearance.opacity(), dark, raster, tint, appearance.tone(), appearance.strength(), appearance.gradient(), WeatherWidget.widgetShape(appearance.shape(), width, height), context));

        var date = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        date.setTimeZone(TimeZone.getTimeZone(data.optString("timezone", "UTC")));
        String today = date.format(new Date());
        JSONArray days = data.optJSONArray("forecast");
        views.removeAllViews(R.id.forecast_columns);
        int visible = 0;
        float scale = Math.min(appearance.font() / 100f, height < 120 ? 1.05f : 1.25f);
        for (int i = 0; days != null && i < days.length() && visible < count; i++) {
            JSONObject day = days.optJSONObject(i);
            if (day == null || day.optString("dateKey").compareTo(today) < 0) continue;
            var column = new RemoteViews(context.getPackageName(), strip
                ? R.layout.widget_forecast_short_column : R.layout.widget_forecast_day_column);
            String weekday = strip || columnsWidth / count < 48 ? "short" : "abbreviated";
            text(column, R.id.forecast_weekday, day.optString(weekday, day.optString("weekday")),
                color, 11 * scale);
            if (!strip) {
                column.setViewVisibility(R.id.forecast_divider, visible == 0 ? View.GONE : View.VISIBLE);
                text(column, R.id.forecast_day, day.optString("date"), color, 15 * scale);
                column.setInt(R.id.forecast_day, "setBackgroundResource",
                    today.equals(day.optString("dateKey")) ? R.drawable.widget_forecast_today : 0);
                text(column, R.id.forecast_low, day.optString("low"), muted, 11 * scale);
            }
            text(column, R.id.forecast_high, day.optString("high"), color, 13 * scale);
            String icon = day.optString("icon");
            column.setImageViewResource(R.id.forecast_icon,
                "sun".equals(icon) ? R.drawable.widget_forecast_sun : WeatherWidget.iconOf(icon));
            views.addView(R.id.forecast_columns, column);
            visible++;
        }

        if (visible == 0) {
            var empty = new RemoteViews(context.getPackageName(), R.layout.widget_forecast_message);
            text(empty, R.id.forecast_message, context.getString(R.string.widget_forecast_wait), color, 12 * scale);
            views.addView(R.id.forecast_columns, empty);
        }
        if (strip) {
            JSONObject reading = WidgetTemperatureJob.effective(prefs, data);
            text(views, R.id.forecast_temp, WidgetTemperatureJob.temperature(reading, data,
                root.optString("unit", "c"), root.optString("locale", "en")), color, 25 * scale);
            text(views, R.id.forecast_condition, data.optString("condition"), muted, 11 * scale);
        }
        if (detail) {
            boolean currentDetails = today.equals(data.optString("snapshotDateKey"));
            text(views, R.id.forecast_date, currentDetails ? data.optString("dateLabel") : "", color, 13 * scale);
            text(views, R.id.forecast_conditions, currentDetails ? data.optString("conditionsLabel") : "", color, 13 * scale);
            text(views, R.id.forecast_sun, currentDetails ? data.optString("sunLabel") : "", color, 13 * scale);
            text(views, R.id.forecast_extra, currentDetails ? data.optString("extraLabel") : "", muted, 12 * scale);
            views.setViewVisibility(R.id.forecast_detail_body, currentDetails ? View.VISIBLE : View.GONE);
        }
        return views;
    }

    private static void text(RemoteViews views, int id, String value, int color, float size) {
        views.setTextViewText(id, value);
        views.setTextColor(id, color);
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, size);
    }
}
