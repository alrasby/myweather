package net.nabdhserv.myweather;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetStudio {
    private WidgetStudio() {}

    static final String[] DESIGNS = {"classic", "horizon", "timeline", "ring", "glass", "weekly",
        "detail", "mini", "dual", "live", "week_ranges", "calendar", "detail_ranges"};

    static final String[] GALLERY_DESIGNS = {"classic", "horizon", "timeline", "weekly", "detail", "dual"};
    private static final int[] GALLERY_TITLES = {R.string.widget_family_classic, R.string.widget_family_now,
        R.string.widget_family_hours, R.string.widget_family_week, R.string.widget_family_detail, R.string.widget_family_two};

    static String designTitle(Context context, String design) {
        int family = java.util.Arrays.asList(GALLERY_DESIGNS).indexOf(design);
        if (family >= 0) return context.getString(GALLERY_TITLES[family]);
        int legacy = java.util.Arrays.asList(DESIGNS).indexOf(design);
        String[] names = context.getResources().getStringArray(R.array.widget_studio_designs);
        return legacy >= 0 ? names[legacy] : context.getString(R.string.widget_config_title);
    }

    static int recommendedSize(String design) {
        return switch (design) {
            case "ring", "mini" -> 0;
            case "horizon", "weekly", "detail", "calendar", "detail_ranges", "week_ranges" -> 2;
            default -> 1;
        };
    }

    static int previewWidth(int size) {
        return size == 0 ? 164 : 320;
    }

    static int previewHeight(int size, WeatherWidget.WidgetAppearance appearance) {
        return switch (size) {
            case 0 -> "mini".equals(appearance.design()) ? 112 : 142;
            case 2 -> 230;
            default -> 86;
        };
    }

    static WeatherWidget.WidgetAppearance withDesign(WeatherWidget.WidgetAppearance a, String design) {
        return new WeatherWidget.WidgetAppearance(a.forecast(), a.clock(), a.twelveHour(), a.font(),
            a.dark(), a.tint(), a.tone(), a.strength(), a.opacity(), a.city(), a.gradient(),
            a.shape(), design, a.secondCity(), a.metric());
    }

    static RemoteViews render(Context context, int width, int height, WeatherWidget.WidgetAppearance a) {
        var prefs = WeatherWidget.prefs(context);
        JSONObject root = WeatherWidget.readPayload(prefs);
        JSONObject data = WeatherWidget.pickCity(root, a.city());
        var content = new RemoteViews(context.getPackageName(), R.layout.widget_studio);
        // Launcher hosts can reapply an update to an existing view. Replace its rows.
        content.removeAllViews(R.id.studio_content);
        content.setInt(R.id.root, "setLayoutDirection", root.optBoolean("rtl", true)
            ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        String design = a.design();
        float density = context.getResources().getDisplayMetrics().density;
        int horizontal = Math.round((width < 112 ? 4 : width < 180 ? 7 : 10) * density);
        int vertical = Math.round((height < 64 ? 2 : 5) * density);
        content.setViewPadding(R.id.studio_content, horizontal, vertical, horizontal, vertical);
        String tint = effectiveTint(a, data);
        String shape = WeatherWidget.widgetShape(a.shape(), width, height);
        boolean dark = WeatherWidget.isDarkGlass(context, tint, a.dark());
        float pixelRatio = Math.min(context.getResources().getDisplayMetrics().density,
            Math.min(390f / Math.max(1,width), 290f / Math.max(1,height)));
        if (a.opacity() > 0) {
            content.setImageViewBitmap(R.id.bg, WeatherWidget.glass(
                Math.max(3, Math.round(width * pixelRatio)), Math.max(3, Math.round(height * pixelRatio)),
                a.opacity(), dark, pixelRatio, tint, a.tone(), a.strength(), a.gradient(), shape, context));
        }
        content.setViewVisibility(R.id.bg, a.opacity() > 0 ? View.VISIBLE : View.INVISIBLE);
        int sections = switch (design) {
            case "horizon" -> height >= 128 ? 2 : 1;
            case "timeline", "weekly" -> height >= 144 ? 2 : 1;
            case "detail" -> height >= 198 && width >= 180 && !data.optString("sunLabel").isEmpty()
                ? 3 : height >= 122 ? 2 : 1;
            case "dual" -> width < 118 ? 2 : 1;
            case "calendar" -> height >= 150 ? 2 : 1;
            default -> 1;
        };
        var studio = new WidgetStudioRows(context, content, prefs, root, data, dark, a.font(),
            width - (width < 112 ? 8 : width < 180 ? 14 : 20), height, sections);
        switch (design) {
            case "mini" -> studio.current(false);
            case "horizon" -> {
                studio.current(width >= 205 && height >= 58);
                if (sections == 2) studio.hours();
            }
            case "timeline" -> {
                if (sections == 2) studio.current(false);
                studio.hours();
            }
            case "ring" -> studio.ring(a.metric());
            case "weekly" -> {
                if (sections == 2) studio.current(false);
                studio.week();
            }
            case "detail" -> {
                studio.current(width >= 205 && height >= 58);
                if (sections > 1 && width >= 180) studio.details(sections == 3);
                else if (sections > 1) studio.hours();
            }
            case "dual" -> studio.dual(a.secondCity());
            case "week_ranges" -> studio.rangeForecast(false);
            case "calendar" -> { studio.week(); if (height >= 150) studio.details(false); }
            case "detail_ranges" -> studio.rangeForecast(true);
            default -> studio.current(true);
        }
        return content;
    }

    static String effectiveTint(Context context, WeatherWidget.WidgetAppearance appearance) {
        if (!"live".equals(appearance.design())) return appearance.tint();
        var root = WeatherWidget.readPayload(WeatherWidget.prefs(context));
        return effectiveTint(appearance, WeatherWidget.pickCity(root, appearance.city()));
    }

    private static String effectiveTint(WeatherWidget.WidgetAppearance appearance, JSONObject city) {
        return "live".equals(appearance.design()) ? liveTint(city) : appearance.tint();
    }

    private static String liveTint(JSONObject data) {
        return switch (data.optString("icon")) {
            case "fog" -> "midnight";
            case "rain", "storm" -> "violet";
            case "snow" -> "white";
            case "moon", "partly-night" -> "midnight";
            default -> data.optBoolean("isDay") ? "blue" : "midnight";
        };
    }

    private static final class WidgetStudioRows {
        final Context context;
        final RemoteViews content;
        final android.content.SharedPreferences prefs;
        final JSONObject root, data;
        final int color, secondary;
        final boolean rtl, roomy, dark;
        final int glyphPixels;
        final java.util.Map<String, Bitmap> glyphs = new java.util.HashMap<>();
        final float scale;
        final int width, height, rowHeight;

        WidgetStudioRows(Context context, RemoteViews content, android.content.SharedPreferences prefs,
                         JSONObject root, JSONObject data, boolean dark, int font, int width, int height, int sections) {
            this.context = context;
            this.content = content;
            this.prefs = prefs;
            this.root = root;
            this.data = data;
            this.width = width;
            this.height = height;
            this.rowHeight = Math.max(1, (height - (height < 64 ? 4 : 10)) / sections);
            this.rtl = root.optBoolean("rtl", true);
            this.roomy = height >= 128;
            this.dark = dark;
            this.glyphPixels = Math.min(96, Math.round(28 * context.getResources().getDisplayMetrics().density));
            this.color = dark ? 0xFFF5FAFF : 0xFF142839;
            this.secondary = dark ? 0xFFD2E2EE : 0xFF355168;
            this.scale = Math.min(font / 100f, rowHeight < 65 ? 0.95f : rowHeight < 80 ? 1.05f : 1.25f);
        }

        String label(String ar, String en) { return rtl ? ar : en; }

        void current(boolean detail) {
            var row = row();
            row.addView(R.id.studio_row, cityTile(data, detail));
            if (detail && width >= 205) row.addView(R.id.studio_row,
                tile(data.optString("condition"), data.optString("hilo"), data.optString("feels"), "", 16));
            add(row);
        }

        RemoteViews cityTile(JSONObject city, boolean detail) {
            String temp = WidgetTemperatureJob.temperature(WidgetTemperatureJob.effective(prefs, city), city,
                root.optString("unit","c"), root.optString("locale","en"));
            var tile = new RemoteViews(context.getPackageName(), R.layout.widget_studio_current);
            text(tile, R.id.studio_label, city.optString("city", context.getString(R.string.app_name)), secondary, width < 105 ? 10 : 12);
            text(tile, R.id.studio_value, temp, color, rowHeight < 50 ? 18 : roomy ? 29 : 23);
            text(tile, R.id.studio_note, !detail && rowHeight >= 64 ? city.optString("condition") : "", secondary, 11);
            bindTileGlyph(tile, rowHeight >= 54 && width >= 105 ? city.optString("icon", "cloud") : "");
            return tile;
        }

        void hours() {
            long now = System.currentTimeMillis();
            JSONArray hours = data.optJSONArray("hourly");
            var row = row();
            int shown = 0;
            for (int i = 0; hours != null && i < hours.length() && shown < Math.max(1, Math.min(5, width / Math.max(43, Math.round(scale * 52)))); i++) {
                JSONObject h = hours.optJSONObject(i);
                if (h == null || h.optLong("time") + 3_600_000 <= now) continue;
                String label = h.optString("label");
                if (h.optLong("time") <= now) label = "• " + label;
                row.addView(R.id.studio_row, tile(label, h.optString("temp"), h.optString("rain"), h.optString("icon"), 14));
                shown++;
            }
            add(shown == 0 ? unavailable() : row);
        }

        void week() {
            JSONArray days = data.optJSONArray("forecast");
            var row = row();
            int count = 0;
            String today = today();
            for (int i = 0; days != null && i < days.length() && count < Math.max(1, Math.min(6, (width - 20) / Math.max(46, Math.round(scale * 58)))); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null || d.optString("dateKey").compareTo(today) < 0) continue;
                String day = (today.equals(d.optString("dateKey")) ? "• " : "") + d.optString("abbreviated");
                var column = tile(day, d.optString("high"),
                    d.optString("low") + (rowHeight >= 94 ? " · " + d.optString("rain") : ""), d.optString("icon"), 14);
                text(column, R.id.studio_date, rowHeight >= 78 ? d.optString("date") : "", secondary, 10);
                row.addView(R.id.studio_row, column);
                count++;
            }
            add(count == 0 ? unavailable() : row);
        }

        void rangeForecast(boolean detail) {
            if (height < 96 || width < 180) {
                week();
                return;
            }
            boolean current = height >= 144;
            boolean metrics = detail && height >= 215;
            if (current) current(detail);
            if (metrics) details(false);
            int remaining = height - 10 - (current ? 66 : 0) - (metrics ? 53 : 0);
            ranges(Math.max(2, Math.min(4, remaining / 28)));
        }

        void ranges(int maxDays) {
            JSONArray days = data.optJSONArray("forecast");
            if (days == null || days.length() == 0) { add(unavailable()); return; }
            double low = Double.POSITIVE_INFINITY, high = Double.NEGATIVE_INFINITY;
            String today = today();
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null || d.optString("dateKey").compareTo(today) < 0) continue;
                double lo = d.optDouble("min"), hi = d.optDouble("max");
                if (Double.isFinite(lo) && Double.isFinite(hi)) { low = Math.min(lo, low); high = Math.max(hi, high); }
            }
            int shown = 0;
            for (int i = 0; i < days.length() && shown < maxDays; i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null || d.optString("dateKey").compareTo(today) < 0) continue;
                var row = new RemoteViews(context.getPackageName(), R.layout.widget_studio_range);
                text(row, R.id.studio_label, d.optString("abbreviated"), color, 11);
                text(row, R.id.studio_value, d.optString("high"), color, 13);
                text(row, R.id.studio_note, d.optString("low"), secondary, 12);
                row.setImageViewBitmap(R.id.studio_glyph, glyph(d.optString("icon")));
                row.setImageViewBitmap(R.id.studio_bar, rangeBar(low, high, d.optDouble("min"), d.optDouble("max")));
                add(row);
                shown++;
            }
            if (shown == 0) add(unavailable());
        }

        void ring(String metric) {
            var row = row();
            var tile = cityTile(data, false);
            String key = switch (metric) { case "rain" -> "rainValue"; case "uv" -> "uvValue"; default -> "humidityValue"; };
            String caption = switch (metric) {
                case "rain" -> label("المطر", "Rain");
                case "uv" -> "UV";
                default -> label("الرطوبة", "Humidity");
            };
            double value = data.optDouble(key);
            text(tile, R.id.studio_note, Double.isFinite(value)
                ? caption + " · " + Math.round(value) + ("uv".equals(metric) ? "" : "%") : data.optString("condition"), secondary, 11);
            if (Double.isFinite(value)) {
                tile.setViewVisibility(R.id.studio_glyph, View.VISIBLE);
                tile.setImageViewBitmap(R.id.studio_glyph, ringMark(value / ("uv".equals(metric) ? 11 : 100)));
            }
            row.addView(R.id.studio_row, tile);
            add(row);
        }

        void dual(String second) {
            JSONObject other = WeatherWidget.pickCity(root, second);
            // A missing selection must never be presented as a second copy of the primary city.
            if (second.trim().isEmpty() || (other == root && !second.equals(root.optString("id")))) {
                other = new JSONObject();
            }
            if (width < 104 && height < 142) {
                add(dualLine(data, false));
                add(dualLine(other, true));
                return;
            }
            // Keep names and temperatures visible before adding the icon or clock.
            float textScale = scale * context.getResources().getConfiguration().fontScale;
            int textHeight = (int) Math.ceil(42 * textScale);
            int glyphHeight = android.os.Build.VERSION.SDK_INT < 31 ? 28
                : rowHeight < 72 ? 19 : rowHeight < 100 ? 25 : 30;
            boolean showIcon = rowHeight >= textHeight + glyphHeight + 6 &&
                (width < 104 || width >= 158);
            boolean showTime = rowHeight >= textHeight + (showIcon ? glyphHeight + 2 : 0)
                + (int) Math.ceil(15 * textScale) + 6 && (width < 104 || width >= 222);
            var firstRow = row();
            firstRow.addView(R.id.studio_row, dualTile(data, false, showIcon, showTime));
            var secondTile = dualTile(other, true, showIcon, showTime);
            if (width < 104) {
                add(firstRow);
                var secondRow = row();
                secondRow.addView(R.id.studio_row, secondTile);
                add(secondRow);
            } else {
                firstRow.addView(R.id.studio_row, secondTile);
                add(firstRow);
            }
        }

        String dualName(JSONObject city, boolean second) {
            return city.optString("city", context.getString(second ? R.string.widget_studio_second : R.string.app_name));
        }

        String dualTemperature(JSONObject city) {
            return city.length() == 0 ? "—" : WidgetTemperatureJob.temperature(
                WidgetTemperatureJob.effective(prefs, city), city, root.optString("unit", "c"), root.optString("locale", "en"));
        }

        RemoteViews dualLine(JSONObject city, boolean second) {
            var line = new RemoteViews(context.getPackageName(), R.layout.widget_studio_city_line);
            text(line, R.id.studio_label, dualName(city, second), secondary, width < 72 ? 8 : 10);
            text(line, R.id.studio_value, dualTemperature(city), dualTemperatureInk(second), width < 72 ? 10 : 13);
            return line;
        }

        RemoteViews dualTile(JSONObject city, boolean second, boolean showIcon, boolean showTime) {
            var tile = tile(dualName(city, second), dualTemperature(city),
                showTime && city.has("timezone") ? cityClock(city) : "",
                showIcon ? city.optString("icon") : "", height < 70 ? 16 : 23);
            tile.setTextColor(R.id.studio_value, dualTemperatureInk(second));
            return tile;
        }

        int dualTemperatureInk(boolean second) {
            return second ? (dark ? 0xFFA8E9FB : 0xFF125A73) : color;
        }

        void details(boolean showSun) {
            var row = row();
            row.addView(R.id.studio_row, tile(label("الرطوبة","Humidity"),data.optString("humidity"),data.optString("visibilityLabel"),"",14));
            String direction = data.has("windDirection") && !data.isNull("windDirection")
                ? " " + data.optInt("windDirection") + "°" : "";
            row.addView(R.id.studio_row, tile(label("الرياح","Wind"),data.optString("windLabel")+direction,data.optString("pressureLabel"),"",14));
            row.addView(R.id.studio_row, tile("UV",data.optString("uvValue","—"),"","",14));
            add(row);
            if (showSun) {
                var sun = row();
                sun.addView(R.id.studio_row, tile("", data.optString("sunLabel"), "", "", 12));
                add(sun);
            }
        }

        RemoteViews row() { return new RemoteViews(context.getPackageName(), R.layout.widget_studio_row); }

        RemoteViews unavailable() {
            var row = row();
            row.addView(R.id.studio_row, tile("", context.getString(R.string.widget_forecast_wait), "", "", 12));
            return row;
        }

        void add(RemoteViews row) { content.addView(R.id.studio_content, row); }

        RemoteViews tile(String label, String value, String note, String icon, int size) {
            var views = new RemoteViews(context.getPackageName(), R.layout.widget_studio_tile);
            boolean shortWidget = rowHeight < 56;
            text(views, R.id.studio_label, label, secondary, shortWidget ? 10 : 12);
            text(views, R.id.studio_value, value, color, shortWidget ? Math.min(size, 15) : size);
            text(views, R.id.studio_note, rowHeight < 65 ? "" : note, secondary, 11);
            bindTileGlyph(views, shortWidget ? "" : icon);
            return views;
        }

        void bindTileGlyph(RemoteViews views, String icon) {
            views.setViewVisibility(R.id.studio_glyph, icon.isEmpty() ? View.GONE : View.VISIBLE);
            if (icon.isEmpty()) return;
            if (android.os.Build.VERSION.SDK_INT >= 31) {
                int size = rowHeight < 72 ? 19 : rowHeight < 100 ? 25 : 30;
                views.setViewLayoutWidth(R.id.studio_glyph, size, TypedValue.COMPLEX_UNIT_DIP);
                views.setViewLayoutHeight(R.id.studio_glyph, size, TypedValue.COMPLEX_UNIT_DIP);
            }
            views.setImageViewBitmap(R.id.studio_glyph, glyph(icon));
        }

        void text(RemoteViews row, int view, String value, int tint, int size) {
            row.setTextViewText(view, value);
            row.setTextColor(view, tint);
            row.setTextViewTextSize(view, TypedValue.COMPLEX_UNIT_SP, size * scale);
            row.setViewVisibility(view, value.trim().isEmpty() ? View.GONE : View.VISIBLE);
        }

        String today() { return format("yyyy-MM-dd", data); }
        String cityClock(JSONObject city) { return format("HH:mm", city); }
        String format(String pattern, JSONObject city) {
            var formatter = new SimpleDateFormat(pattern, Locale.ROOT);
            formatter.setTimeZone(TimeZone.getTimeZone(city.optString("timezone", "UTC")));
            return formatter.format(new Date());
        }
        Bitmap glyph(String icon) {
            return glyphs.computeIfAbsent(icon, name -> WeatherGlyphs.studioFrame(context, name, glyphPixels, dark,
                    WeatherGlyphs.currentLunarPhase(data, System.currentTimeMillis()), data.optBoolean("lunarSouth")));
        }
    }

    private static Bitmap rangeBar(double low, double high, double min, double max) {
        Bitmap bitmap = Bitmap.createBitmap(144, 12, Bitmap.Config.ARGB_8888);
        var canvas = new Canvas(bitmap);
        var paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(0x557D9AAD);
        canvas.drawRoundRect(3, 4, 141, 8, 2, 2, paint);
        if (Double.isFinite(min) && Double.isFinite(max)) {
            double range = Math.max(1, high - low);
            float start = (float) (4 + 132 * (min - low) / range);
            float end = Math.max(start + 3, (float) (4 + 132 * (max - low) / range));
            paint.setShader(new LinearGradient(start, 0, end, 0, 0xFFFFD081, 0xFF7CCDF8, Shader.TileMode.CLAMP));
            canvas.drawRoundRect(new RectF(start, 4, end, 8), 2, 2, paint);
        }
        return bitmap;
    }

    private static Bitmap ringMark(double fraction) {
        var bitmap = Bitmap.createBitmap(88, 88, Bitmap.Config.ARGB_8888);
        var canvas = new Canvas(bitmap);
        var paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE); paint.setStrokeWidth(8);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setColor(0x557D9AAD);
        canvas.drawCircle(44,44,36,paint);
        paint.setColor(Color.rgb(126,218,240));
        canvas.drawArc(8,8,80,80,-90,(float)(Math.max(0,Math.min(1,fraction))*360),false,paint);
        return bitmap;
    }
}
