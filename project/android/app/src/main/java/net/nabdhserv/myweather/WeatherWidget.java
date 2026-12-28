package net.nabdhserv.myweather;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.res.Configuration;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.util.TypedValue;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Arrays;
import java.util.stream.IntStream;
import org.json.JSONArray;
import org.json.JSONObject;

public class WeatherWidget extends AppWidgetProvider {
    public static final class Compact extends WeatherWidget {}
    public static final class Wide extends WeatherWidget {}
    public static final class Detailed extends WeatherWidget {}

    static Class<?> providerForPreview(int size) {
        return switch (size) {
            case 0 -> Compact.class;
            case 2 -> Detailed.class;
            default -> Wide.class;
        };
    }

    static int[] widgetIds(Context context) {
        var manager = AppWidgetManager.getInstance(context);
        return Arrays.stream(new Class<?>[]{WeatherWidget.class, Compact.class, Wide.class, Detailed.class})
            .flatMapToInt(provider -> IntStream.of(manager.getAppWidgetIds(new ComponentName(context, provider))))
            .toArray();
    }

    static final String PREFS = "myweather_widget";
    static final String OPEN_CITY = "widgetOpenCity";
    static final String KEY_JSON = "payload";
    static final String KEY_FONT = "font_percent";
    static final int MIN_FONT = 80;
    static final int MAX_FONT = 160;

    static int fontPercent(int value) {
        return Math.max(MIN_FONT, Math.min(MAX_FONT, value));
    }

    static String widgetFontKey(int id) {
        return KEY_FONT + "." + id;
    }

    static int widgetFont(SharedPreferences prefs, int id) {
        int legacy = prefs.getInt(KEY_FONT, 100);
        return fontPercent(prefs.getInt(widgetFontKey(id), legacy));
    }

    static final String KEY_ALPHA = "alpha";
    static final String KEY_TINT = "tint";
    static final String KEY_GRADIENT = "gradientDirection";
    static final String KEY_GLASS_SHAPE = "glassShape";
    static final String KEY_TONE = "tone";
    static final String KEY_STRENGTH = "strength";
    static final String KEY_DARK = "dark";
    private static final String KEY_12_HOUR = "clock_12_hour";

    static String clockFormatKey(int id) {
        return id == AppWidgetManager.INVALID_APPWIDGET_ID ? KEY_12_HOUR : KEY_12_HOUR + "_" + id;
    }

    static boolean uses12Hour(SharedPreferences prefs, int id) {
        return prefs.getBoolean(clockFormatKey(id), prefs.getBoolean(KEY_12_HOUR, false));
    }

    static String clockPattern(boolean twelveHour) {
        return twelveHour ? "h:mm a" : "HH:mm";
    }

    static final String KEY_CLOCK = "clock";
    static String forecastKey(int id) { return id <= 0 ? "forecast" : "forecast." + id; }
    static final String KEY_PLACE = "place";

    private static final int[] ROWS = { R.id.row0, R.id.row1, R.id.row2, R.id.row3 };
    private static final int[] NAMES = { R.id.n0, R.id.n1, R.id.n2, R.id.n3 };
    private static final int[] ICONS = { R.id.i0, R.id.i1, R.id.i2, R.id.i3 };
    private static final int[] TEMPS = { R.id.t0, R.id.t1, R.id.t2, R.id.t3 };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id);
        WidgetTemperatureJob.schedule(context);
    }

    @Override
    public void onDisabled(Context context) {
        WidgetTemperatureJob.schedule(context);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        SharedPreferences.Editor editor = prefs(context).edit();
        for (int id : ids) editor.remove(widgetFontKey(id)).remove(clockFormatKey(id)).remove(forecastKey(id)).remove(appearanceKey(id));
        editor.apply();
        super.onDeleted(context, ids);
    }

    @Override
    public void onRestored(Context context, int[] oldIds, int[] newIds) {
        SharedPreferences prefs = prefs(context);
        SharedPreferences.Editor editor = prefs.edit();
        for (int oldId : oldIds) editor.remove(widgetFontKey(oldId)).remove(clockFormatKey(oldId)).remove(forecastKey(oldId)).remove(appearanceKey(oldId));
        for (int i = 0; i < Math.min(oldIds.length, newIds.length); i++) {
            if (prefs.contains(appearanceKey(oldIds[i]))) {
                editor.putString(appearanceKey(newIds[i]), prefs.getString(appearanceKey(oldIds[i]), ""));
            }
            if (prefs.contains(forecastKey(oldIds[i]))) {
                editor.putBoolean(forecastKey(newIds[i]), prefs.getBoolean(forecastKey(oldIds[i]), false));
            }
            if (prefs.contains(clockFormatKey(oldIds[i]))) {
                editor.putBoolean(clockFormatKey(newIds[i]), uses12Hour(prefs, oldIds[i]));
            }
            if (prefs.contains(widgetFontKey(oldIds[i]))) {
                editor.putInt(widgetFontKey(newIds[i]), widgetFont(prefs, oldIds[i]));
            }
        }
        editor.apply();
        super.onRestored(context, oldIds, newIds);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        // Refresh Material You color when One UI/Android changes wallpaper or
        // system appearance, without sampling private wallpaper pixels.
        String action = intent == null ? null : intent.getAction();
        if (Intent.ACTION_WALLPAPER_CHANGED.equals(action) ||
            Intent.ACTION_CONFIGURATION_CHANGED.equals(action)) {
            var manager = AppWidgetManager.getInstance(context);
            for (int id : manager.getAppWidgetIds(new ComponentName(context, getClass()))) {
                if ("adaptive".equals(readAppearance(prefs(context), id).tint())) render(context, manager, id);
            }
        }
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = widgetIds(context);
        for (int id : ids) render(context, manager, id);
        QiblaWidget.updateAll(context);
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void render(Context context, AppWidgetManager manager, int id) {
        Bundle opts = manager.getAppWidgetOptions(id);
        int minWidth = positiveSize(opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), 110);
        int minHeight = positiveSize(opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT), 40);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ArrayList<?> sizes = opts.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            Map<SizeF, RemoteViews> variants = new LinkedHashMap<>();
            if (sizes != null && sizes.size() <= 4) {
                for (Object entry : sizes) {
                    if (!(entry instanceof SizeF)) continue;
                    SizeF size = (SizeF) entry;
                    if (!Float.isFinite(size.getWidth()) || !Float.isFinite(size.getHeight()) ||
                        size.getWidth() < 1 || size.getHeight() < 1 || variants.containsKey(size)) continue;
                    variants.put(size, buildWidget(context, id, (int) size.getWidth(), (int) size.getHeight()));
                }
            }
            if (!variants.isEmpty()) {
                manager.updateAppWidget(id, new RemoteViews(variants));
                return;
            }
        }
        // Older launchers and hosts that omit exact sizes: use both safe minima.
        manager.updateAppWidget(id, buildWidget(context, id, minWidth, minHeight));
    }

    // A capsule belongs to a single horizontal row (2 or 4 launcher columns).
    static boolean supportsCapsule(int widthDp, int heightDp) {
        return heightDp > 0 && heightDp <= 96 && widthDp >= 110 && widthDp <= 420
            && widthDp * 2 >= heightDp * 3;
    }

    static String widgetShape(String requested, int widthDp, int heightDp) {
        return "capsule".equals(requested) && !supportsCapsule(widthDp, heightDp) ? "rounded" : requested;
    }

    private static int positiveSize(int size, int fallback) {
        return size > 0 ? size : fallback;
    }

    record WidgetAppearance(boolean forecast, boolean clock, boolean twelveHour, int font, boolean dark,
                            String tint, int tone, int strength, int opacity, String city, String gradient, String shape, String design, String secondCity, String metric) {
        JSONObject toJson() throws org.json.JSONException {
            return new JSONObject().put("forecast", forecast).put("clock", clock).put("twelveHour", twelveHour)
                .put("font", font).put("dark", dark).put("tint", tint).put("tone", tone).put("strength", strength)
                .put("opacity", opacity).put("city", city).put("gradient", gradient).put("shape", shape).put("design", design)
                .put("secondCity", secondCity).put("metric", metric);
        }

        static WidgetAppearance fromJson(JSONObject json) {
            return new WidgetAppearance(json.optBoolean("forecast"), json.optBoolean("clock"),
                json.optBoolean("twelveHour"), fontPercent(json.optInt("font", 100)), json.optBoolean("dark"),
                json.optString("tint", "ocean"), json.optInt("tone", 50), json.optInt("strength", 75),
                json.optInt("opacity", 60), json.optString("city"), json.optString("gradient", "auto"),
                json.optString("shape", "rounded"), json.optString("design", "classic"),
                json.optString("secondCity"), json.optString("metric", "humidity"));
        }
    }

    private static String appearanceKey(int id) { return "appearance." + id; }

    static WidgetAppearance readAppearance(SharedPreferences sp, int id) {
        String stored = sp.getString(appearanceKey(id), "");
        if (stored.isEmpty() && id != AppWidgetManager.INVALID_APPWIDGET_ID &&
                !sp.contains(forecastKey(id)) && !sp.contains(clockFormatKey(id)) && !sp.contains(widgetFontKey(id))) {
            stored = sp.getString(appearanceKey(AppWidgetManager.INVALID_APPWIDGET_ID), "");
        }
        if (!stored.isEmpty()) {
            try { return WidgetAppearance.fromJson(new JSONObject(stored)); }
            catch (org.json.JSONException ignored) { /* Retain legacy preferences. */ }
        }
        return new WidgetAppearance(sp.getBoolean(forecastKey(id), sp.getBoolean(forecastKey(-1), false)),
            sp.getBoolean(KEY_CLOCK, false), uses12Hour(sp, id), widgetFont(sp, id), sp.getBoolean(KEY_DARK, false),
            sp.getString(KEY_TINT, "ocean"), sp.getInt(KEY_TONE, 50), sp.getInt(KEY_STRENGTH, 75),
            sp.getInt(KEY_ALPHA, 60), sp.getString(KEY_PLACE, ""), sp.getString(KEY_GRADIENT, "auto"),
            sp.getString(KEY_GLASS_SHAPE, "rounded"), "classic", "", "humidity");
    }

    static void saveAppearance(Context context, int id, WidgetAppearance appearance) {
        SharedPreferences sp = prefs(context);
        var editor = sp.edit();
        try {
            if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
                // Freeze existing widgets before updating dashboard defaults.
                for (int existing : widgetIds(context)) {
                    if (!sp.contains(appearanceKey(existing))) {
                        editor.putString(appearanceKey(existing), readAppearance(sp, existing).toJson().toString());
                    }
                }
            }
            editor.putString(appearanceKey(id), appearance.toJson().toString()).apply();
        } catch (org.json.JSONException ignored) { /* All fields are primitive or strings. */ }
    }

    private static RemoteViews buildWidget(Context context, int id, int w, int h) {
        WidgetAppearance appearance = readAppearance(prefs(context), id);
        RemoteViews views = widgetSurface(context, w, h, appearance);
        Intent open = new Intent(context, MainActivity.class).putExtra(OPEN_CITY, appearance.city());
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, id + 17, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.root, pi);
        return views;
    }

    static RemoteViews widgetSurface(Context context, int w, int h, WidgetAppearance appearance) {
        if (!"classic".equals(appearance.design())) return WidgetStudio.render(context, w, h, appearance);
        if (appearance.forecast() && (h >= 105 || w >= 220 && h >= 64)) {
            return WidgetForecast.render(context, w, h, appearance);
        }
        boolean wide = w >= 230;
        boolean clock = appearance.clock();
        boolean tall = h >= (clock ? 144 : 106);
        boolean expanded = wide && h >= 150;
        String tint = appearance.tint();
        boolean dark = isDarkGlass(context, tint, appearance.dark());
        int layout;
        boolean forecast = false;
        boolean details = false;
        boolean timed = false;
        if (!tall && (!wide || h < 54)) {
            layout = R.layout.widget_2x1;
        } else if (wide && !tall) {
            layout = clock ? R.layout.widget_4x1_clock : R.layout.widget_4x1;
            details = !clock;
            timed = clock;
        } else if (!expanded) {
            layout = clock ? R.layout.widget_2x2_clock : R.layout.widget_2x2;
            details = !clock;
            timed = clock;
        } else {
            layout = clock ? R.layout.widget_4x2_clock : R.layout.widget_4x2;
            details = true;
            forecast = !clock;
            timed = clock;
        }
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        JSONObject root = readPayload(prefs(context));
        JSONObject data = pickCity(root, appearance.city());
        boolean rtl = root.optBoolean("rtl", true);
        views.setInt(R.id.root, "setLayoutDirection", rtl ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        // Keep weather glyph colors independent of the glass palette.
        int fg = widgetTextColor(context, tint, dark);
        // The secondary text is small and sits over translucent wallpaper.
        int muted = "adaptive".equals(tint) ? fg
            : dark ? 0xFFE1E9F0 : 0xFF192E40;
        JSONObject reading = WidgetTemperatureJob.effective(prefs(context), data);
        String name = data.optString("city", context.getString(R.string.app_name));
        views.setTextViewText(R.id.city, name);
        views.setTextColor(R.id.city, muted);
        views.setTextViewText(R.id.temp, WidgetTemperatureJob.temperature(reading, data,
            root.optString("unit", "c"), root.optString("locale", "en")));
        views.setTextColor(R.id.temp, fg);
        float density = densityOf(context);
        int iconDp = iconDp(w, h, wide, tall);
        bindGlyph(context, views, data, dark, density, iconDp);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setViewLayoutWidth(R.id.flip, iconDp, TypedValue.COMPLEX_UNIT_DIP);
            views.setViewLayoutHeight(R.id.flip, iconDp, TypedValue.COMPLEX_UNIT_DIP);
        }
        if (details) {
            views.setTextViewText(R.id.condition, data.optString("condition", ""));
            views.setTextColor(R.id.condition, muted);
            views.setTextViewText(R.id.hilo, data.optString("hilo", ""));
            views.setTextColor(R.id.hilo, fg);
        }
        boolean twelveHour = timed && appearance.twelveHour();
        if (timed) {
            String pattern = clockPattern(twelveHour);
            views.setCharSequence(R.id.clock, "setFormat12Hour", pattern);
            views.setCharSequence(R.id.clock, "setFormat24Hour", pattern);
            views.setTextColor(R.id.clock, fg);
            views.setTextColor(R.id.date, muted);
        }
        if (forecast) bindDays(views, data, fg, dark, density, h >= 190 ? 4 : 3);
        int font = appearance.font();
        // Short cards with a deeper launcher slot can use more of it.
        float fit = 1f;
        if (!tall && !timed && w >= 145 && h >= 54) {
            fit = Math.min(1.15f, 1f + (h - 54) / 110f);
        }
        // Keep the city readable without letting it absorb the visual gain
        // intended for the temperature in a roomy compact widget.
        float temperatureBoost = layout == R.layout.widget_2x1 && w >= 140 && h >= 56
            ? 1.15f : 1f;
        if (font != 100 || fit != 1f || temperatureBoost != 1f || twelveHour) {
            applyTextSize(views, layout, font / 100f * fit, temperatureBoost, details, timed, forecast, twelveHour);
        }
        float rasterDensity = Math.min(density, Math.min(400f / w, 280f / h));
        int wPx = Math.max(1, Math.round(w * rasterDensity));
        int hPx = Math.max(1, Math.round(h * rasterDensity));
        views.setImageViewBitmap(R.id.bg, glass(wPx, hPx, appearance.opacity(), dark,
            rasterDensity, tint, appearance.tone(), appearance.strength(), appearance.gradient(), widgetShape(appearance.shape(), w, h), context));
        return views;
    }

    private static void applyTextSize(RemoteViews views, int layout, float scale,
                                      float temperatureBoost, boolean details, boolean timed, boolean forecast,
                                      boolean twelveHour) {
        // Match the base SP sizes in the corresponding widget XML layouts.
        int temperature = 22, city = 12, condition = 14, hiLo = 13, clock = 20, date = 13;
        if (layout == R.layout.widget_2x1) temperature = 20;
        if (layout == R.layout.widget_4x1) { condition = 13; hiLo = 12; }
        if (layout == R.layout.widget_4x1_clock) date = 11;
        if (layout == R.layout.widget_2x2) { temperature = 32; city = 13; }
        if (layout == R.layout.widget_2x2_clock) { temperature = 30; city = 13; clock = 30; }
        if (layout == R.layout.widget_4x2) { temperature = 36; city = 14; }
        if (layout == R.layout.widget_4x2_clock) { temperature = 40; city = 15; clock = 32; }
        views.setTextViewTextSize(R.id.temp, TypedValue.COMPLEX_UNIT_SP, temperature * scale * temperatureBoost);
        views.setTextViewTextSize(R.id.city, TypedValue.COMPLEX_UNIT_SP, city * scale);
        if (details) {
            views.setTextViewTextSize(R.id.condition, TypedValue.COMPLEX_UNIT_SP, condition * scale);
            views.setTextViewTextSize(R.id.hilo, TypedValue.COMPLEX_UNIT_SP, hiLo * scale);
        }
        if (timed) {
            views.setTextViewTextSize(R.id.clock, TypedValue.COMPLEX_UNIT_SP, clock * scale * (twelveHour ? 0.75f : 1f));
            views.setTextViewTextSize(R.id.date, TypedValue.COMPLEX_UNIT_SP, date * scale);
        }
        if (forecast) {
            for (int id : new int[]{R.id.n0, R.id.t0, R.id.n1, R.id.t1, R.id.n2, R.id.t2, R.id.n3, R.id.t3}) {
                views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, 13 * scale);
            }
        }
    }

    private static float densityOf(Context context) {
        return context.getResources().getDisplayMetrics().density;
    }

    private static int iconDp(int w, int h, boolean wide, boolean tall) {
        int desired = Math.round(h * (tall ? 0.33f : 0.92f));
        int available = Math.min(Math.round(w * (tall ? 0.35f : 0.44f)), Math.max(18, h - 6));
        int cap = wide ? 68 : tall ? 52 : 62;
        return Math.max(18, Math.min(available, Math.min(cap, desired)));
    }

    private static void bindGlyph(Context context, RemoteViews views, JSONObject data, boolean dark,
                                  float density, int dp) {
        int px = Math.max(96, Math.round(dp * density));
        String name = data.optString("icon", "cloud");
        Bitmap glyph = ("moon".equals(name) || "partly-night".equals(name))
            ? WeatherGlyphs.studioFrame(context, name, px, dark,
                WeatherGlyphs.currentLunarPhase(data, System.currentTimeMillis()), data.optBoolean("lunarSouth"))
            : WeatherGlyphs.frame(name, px, dark, 0);
        views.setImageViewBitmap(R.id.icon_a, glyph);
    }

    private static void bindDays(RemoteViews views, JSONObject data, int fg, boolean dark, float density, int maxRows) {
        JSONArray days = data.optJSONArray("days");
        int mark = Math.max(24, Math.round(18f * density));
        for (int i = 0; i < 4; i++) {
            if (days == null || i >= days.length() || i >= maxRows) {
                views.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            JSONObject day = days.optJSONObject(i);
            if (day == null) {
                views.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            views.setViewVisibility(ROWS[i], View.VISIBLE);
            views.setTextViewText(NAMES[i], day.optString("name", ""));
            views.setTextColor(NAMES[i], fg);
            views.setTextViewText(TEMPS[i], day.optString("temp", ""));
            views.setTextColor(TEMPS[i], fg);
            views.setImageViewBitmap(ICONS[i], WeatherGlyphs.frame(day.optString("icon", "cloud"), mark, dark, 0));
        }
    }

    static JSONObject readPayload(SharedPreferences sp) {
        try {
            String raw = sp.getString(KEY_JSON, "");
            if (raw != null && raw.length() > 2) return new JSONObject(raw);
        } catch (Exception ignored) {
            /* حمولة تالفة */
        }
        return new JSONObject();
    }

    static JSONObject pickCity(JSONObject root, String want) {
        if ("@here".equals(want)) {
            JSONObject here = root.optJSONObject("here");
            if (here != null && here.optString("city", "").length() > 0) return here;
        }
        if (want == null || want.isEmpty() || "@here".equals(want)) return root;
        JSONArray cities = root.optJSONArray("cities");
        if (cities == null) return root;
        for (int i = 0; i < cities.length(); i++) {
            JSONObject city = cities.optJSONObject(i);
            if (city != null && want.equals(city.optString("id")) && city.has("temp")) return city;
        }
        return root;
    }

    static int iconOf(String name) {
        if ("sun".equals(name)) return R.drawable.ic_w_sun;
        if ("moon".equals(name)) return R.drawable.ic_w_moon;
        if ("partly".equals(name)) return R.drawable.ic_w_partly;
        if ("rain".equals(name)) return R.drawable.ic_w_rain;
        if ("snow".equals(name)) return R.drawable.ic_w_snow;
        if ("storm".equals(name)) return R.drawable.ic_w_storm;
        if ("fog".equals(name)) return R.drawable.ic_w_fog;
        return R.drawable.ic_w_cloud;
    }

    static boolean isDarkGlass(Context context, String choice, boolean requestedDark) {
        if ("black".equals(choice)) return true;
        if ("white".equals(choice)) return false;
        if ("adaptive".equals(choice)) {
            return (context.getResources().getConfiguration().uiMode &
                Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        }
        return requestedDark;
    }

    /** Contrast-aware wallpaper-derived typography, independent of glyphs. */
    static int widgetTextColor(Context context, String choice, boolean dark) {
        if (!"adaptive".equals(choice)) return dark ? 0xFFF7F8FA : 0xFF142433;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                String resource = dark ? "system_neutral1_50" : "system_neutral1_900";
                int id = context.getResources().getIdentifier(resource, "color", "android");
                if (id != 0) return context.getColor(id);
            } catch (RuntimeException ignored) { /* OEM palette optional */ }
        }
        return dark ? 0xFFF4F8FB : 0xFF152739;
    }

    /** Material You wallpaper-derived system palette on Android 12+.
     * No wallpaper image access, sensitive permissions or background sampler.
     * OEMs without a dynamic palette use our established ocean glass fallback.
     */
    static int glassTint(Context context, String choice, boolean dark, int tone, int strength) {
        int ocean = glassTint("ocean", dark, tone, strength);
        if (!"adaptive".equals(choice)) return glassTint(choice, dark, tone, strength);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return ocean;

        // Blend the system accent into the glass using the existing strength
        // control. This uses Android's palette, with no wallpaper image access.
        int accent = context.getColor(dark ? android.R.color.system_accent1_800
            : android.R.color.system_accent1_200);
        float weight = Math.max(0, Math.min(100, strength)) / 100f;
        float shade = (Math.max(0, Math.min(100, tone)) - 50) / 100f;
        int toned = mixRgb(accent, shade < 0 ? Color.WHITE : Color.BLACK, Math.abs(shade) * 0.38f);
        return mixRgb(ocean, toned, weight);
    }

    /** Colors are separate from opacity: reducing opacity never forces a dark or white wash. */
    static int glassTint(String choice, boolean dark) {
        return glassTint(choice, dark, 50, 75);
    }

    /** Tone and color strength are separate from opacity. */
    static int glassTint(String choice, boolean dark, int tone, int strength) {
        if ("white".equals(choice)) return 0xFFF3F7FB;
        if ("black".equals(choice)) return 0xFF111926;
        int base;
        switch (choice == null ? "" : choice) {
            case "midnight": base = 0xFF253C59; break;
            case "aurora": base = 0xFF245752; break;
            case "blue":   base = Color.parseColor(dark ? "#1D60C3" : "#75B8FA"); break;
            case "teal":   base = Color.parseColor(dark ? "#17474B" : "#80DDD1"); break;
            case "violet": base = Color.parseColor(dark ? "#433C85" : "#B8A9F8"); break;
            case "rose":   base = Color.parseColor(dark ? "#773E69" : "#F1A6DA"); break;
            default:       base = Color.parseColor(dark ? "#244C65" : "#91C6E7"); break;
        }
        float shade = Math.max(0f, Math.min(100f, tone)) / 100f;
        float saturation = Math.max(0f, Math.min(100f, strength)) / 100f;
        int pale = Color.parseColor(dark ? "#749CB9" : "#E7F5FC");
        int deep = Color.parseColor(dark ? "#081629" : "#193D75");
        int toned = shade < 0.5f
            ? mixRgb(base, pale, (0.5f - shade) * 0.85f)
            : mixRgb(base, deep, (shade - 0.5f) * 0.65f);
        int neutral = Color.parseColor(dark ? "#6F7C92" : "#DCE4EC");
        return mixRgb(neutral, toned, saturation);
    }

    private static int mixRgb(int a, int b, float weight) {
        float t = Math.max(0f, Math.min(1f, weight));
        return Color.rgb(
            Math.round(Color.red(a) * (1f - t) + Color.red(b) * t),
            Math.round(Color.green(a) * (1f - t) + Color.green(b) * t),
            Math.round(Color.blue(a) * (1f - t) + Color.blue(b) * t)
        );
    }

    /**
     * Siri-inspired luminous glass: translucent color field, soft radial light,
     * a thin upper-edge glint and a delicate inner border.
     *
     * Home-screen widgets cannot blur the wallpaper behind RemoteViews on
     * every launcher. Draw genuine alpha rather than simulating blur with an
     * opaque black or white layer. No timers, bitmap animation or battery cost.
     */
    static Bitmap glass(int w, int h, int alphaPct, boolean dark,
                        float density, String tintName, int tone, int strength, String gradient, String shape, Context context) {
        int a = Math.round(255f * Math.max(0, Math.min(100, alphaPct)) / 100f);
        int tint = glassTint(context, tintName, dark, tone, strength);
        int topRgb = mixRgb(tint, Color.WHITE, dark ? 0.16f : 0.27f);
        int bottomRgb = mixRgb(tint, dark ? Color.BLACK : Color.WHITE, dark ? 0.17f : 0.07f);
        boolean midnight = "midnight".equals(tintName);
        boolean aurora = "aurora".equals(tintName);
        if (midnight || aurora) {
            float weight = Math.max(0, Math.min(100, strength)) / 100f;
            topRgb = mixRgb(topRgb, midnight ? 0xFF465362 : 0xFF205950, weight);
            bottomRgb = mixRgb(bottomRgb, midnight ? 0xFF122C50 : 0xFF39325F, weight);
        }
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        if (a == 0) return bmp;
        Canvas canvas = new Canvas(bmp);
        float shortEdge = Math.min(w, h);
        float r = switch (shape) {
            case "capsule" -> shortEdge * 0.5f;
            case "soft" -> Math.min(shortEdge * 0.42f, 14f * density);
            default -> Math.min(shortEdge * 0.42f, 25f * density);
        };
        float inset = Math.max(0.75f, density);
        RectF box = new RectF(inset, inset, w - inset, h - inset);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        boolean horizontal = "horizontal".equals(gradient);
        boolean vertical = "vertical".equals(gradient) || ("auto".equals(gradient) && midnight);
        paint.setShader(new LinearGradient(0, 0, horizontal ? w : vertical ? 0 : w * 0.22f,
            horizontal ? 0 : h,
            Color.argb(a, Color.red(topRgb), Color.green(topRgb), Color.blue(topRgb)),
            Color.argb(a, Color.red(bottomRgb), Color.green(bottomRgb), Color.blue(bottomRgb)),
            Shader.TileMode.CLAMP));
        canvas.drawRoundRect(box, r, r, paint);
        // Interior frosted sheen follows requested opacity; does not wash out
        // the entire rectangle or block the live wallpaper.
        int glow = Math.min(100, Math.round(a * (dark ? 0.36f : 0.22f)));
        paint.setShader(new android.graphics.RadialGradient(
            w * 0.14f, h * 0.03f, Math.max(w * 0.72f, h),
            new int[]{ Color.argb(glow, 242, 253, 255),
                Color.argb(Math.round(glow * 0.25f), 188, 229, 255),
                Color.TRANSPARENT },
            new float[]{0f, 0.35f, 1f}, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(box, r, r, paint);
        // Subtle bright rim and lower shadow give depth without a fixed
        // background resource underneath the alpha image.
        paint.setShader(null);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(Math.max(1.1f, 0.95f * density));
        paint.setColor(Color.argb(Math.min(190, 36 + Math.round(a * 0.58f)),
            226, 244, 255));
        canvas.drawRoundRect(box, r, r, paint);
        paint.setStrokeWidth(Math.max(1f, 0.55f * density));
        paint.setColor(Color.argb(Math.round(a * 0.23f), 20, 49, 85));
        canvas.drawRoundRect(new RectF(inset + density, inset + density,
            w - inset - density, h - inset - density), Math.max(0f, r - density), Math.max(0f, r - density), paint);
        return bmp;
    }

    public static final class Bridge {
        private final Context context;

        Bridge(Context context) {
            this.context = context.getApplicationContext();
        }

        @JavascriptInterface
        public void configureRefresh(int minutes, boolean wifiOnly) {
            if (minutes == 0 || minutes == 15 || minutes == 30 || minutes == 60
                    || minutes == 180 || minutes == 360) {
                WidgetTemperatureJob.configure(context, minutes, wifiOnly);
            }
        }

        @JavascriptInterface
        public String backgroundTemperature() {
            return WidgetTemperatureJob.readingJson(prefs(context));
        }

        @JavascriptInterface
        public String backgroundTemperatureFor(String locationId) {
            return WidgetTemperatureJob.readingJsonFor(prefs(context), locationId);
        }

        @JavascriptInterface
        public String selectedPlace() {
            int[] ids = widgetIds(context);
            return ids.length == 0 ? "" : readAppearance(prefs(context), ids[0]).city();
        }

        @JavascriptInterface
        public void push(String json) {
            if (json == null || json.length() < 2 || json.length() > 196608) return;
            try {
                JSONObject root = new JSONObject(json);
                JSONArray cities = root.optJSONArray("cities");
                if (cities != null && cities.length() > 32) return;
            } catch (Exception invalid) {
                return;
            }
            prefs(context).edit().putString(KEY_JSON, json).apply();
            updateAll(context);
        }

        @JavascriptInterface
        public boolean unmetered() {
            try {
                ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
                if (cm == null) return true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Network network = cm.getActiveNetwork();
                    if (network == null) return false;
                    NetworkCapabilities caps = cm.getNetworkCapabilities(network);
                    if (caps == null) return true;
                    return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
                }
            } catch (Exception ignored) {
                return true;
            }
            return true;
        }

        @JavascriptInterface
        public void setUiLanguage(String language) {
            if (!"ar".equals(language) && !"en".equals(language)) return;
            var store = prefs(context);
            if (language.equals(store.getString("widget_ui_language", ""))) return;
            store.edit().putString("widget_ui_language", language).apply();
            QiblaWidget.updateAll(context);
        }

        @JavascriptInterface
        public void openSettings() {
            Intent intent = new Intent(context, WidgetGalleryActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            context.startActivity(intent);
        }
    }
}
