package net.nabdhserv.myweather;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextClock;
import android.widget.SeekBar;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowInsetsCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Locale;

public class WidgetSettingsActivity extends AppCompatActivity {
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private boolean configuring;
    private int alpha = 60;
    private String tint = "ocean";
    private String gradient = "auto";
    private String shape = "rounded";
    private int tone = 50;
    private int strength = 75;
    private FrameLayout preview;
    private boolean previewScheduled;
    private final Runnable refreshPreview = this::renderPreview;
    private int font;
    private boolean dark;
    private boolean clock;
    private boolean forecast;
    private boolean twelveHour;
    private String placeId = "";
    private LinearLayout cities;

    @Override
    protected void attachBaseContext(Context base) {
        JSONObject payload = WeatherWidget.readPayload(WeatherWidget.prefs(base));
        if (payload.has("rtl")) {
            Configuration config = new Configuration(base.getResources().getConfiguration());
            config.setLocale(payload.optBoolean("rtl") ? Locale.forLanguageTag("ar") : Locale.ENGLISH);
            base = base.createConfigurationContext(config);
        }
        super.attachBaseContext(base);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        setContentView(R.layout.activity_widget_settings);
        View settings = findViewById(R.id.widgetSettings);
        ViewCompat.setOnApplyWindowInsetsListener(settings, (view, insets) -> {
            Insets safeArea = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    | WindowInsetsCompat.Type.ime());
            view.setPadding(safeArea.left, safeArea.top, safeArea.right, safeArea.bottom);
            return insets;
        });
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        configuring = widgetId != AppWidgetManager.INVALID_APPWIDGET_ID;
        if (configuring) {
            Intent data = new Intent();
            data.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            setResult(RESULT_CANCELED, data);
        }
        SharedPreferences sp = WeatherWidget.prefs(this);
        font = WeatherWidget.widgetFont(sp, widgetId);
        alpha = sp.getInt(WeatherWidget.KEY_ALPHA, 60);
        tint = sp.getString(WeatherWidget.KEY_TINT, "ocean");
        gradient = sp.getString(WeatherWidget.KEY_GRADIENT, "auto");
        shape = sp.getString(WeatherWidget.KEY_GLASS_SHAPE, "rounded");
        tone = Math.max(0, Math.min(100, sp.getInt(WeatherWidget.KEY_TONE, 50)));
        strength = Math.max(0, Math.min(100, sp.getInt(WeatherWidget.KEY_STRENGTH, 75)));
        dark = sp.getBoolean(WeatherWidget.KEY_DARK, false);
        clock = sp.getBoolean(WeatherWidget.KEY_CLOCK, false);
        forecast = sp.getBoolean(WeatherWidget.forecastKey(widgetId), sp.getBoolean(WeatherWidget.forecastKey(-1), false));
        twelveHour = WeatherWidget.uses12Hour(sp, widgetId);
        placeId = sp.getString(WeatherWidget.KEY_PLACE, "");

        ((TextView) findViewById(R.id.title)).setText(getString(R.string.widget_config_title));
        ((TextView) findViewById(R.id.hint)).setText(getString(R.string.widget_desc));
        ((TextView) findViewById(R.id.labelAlpha)).setText(getString(R.string.widget_opacity));
        ((TextView) findViewById(R.id.labelTheme)).setText(getString(R.string.widget_theme));
        ((TextView) findViewById(R.id.labelTint)).setText(getString(R.string.widget_tint));
        ((TextView) findViewById(R.id.tintOcean)).setText(getString(R.string.widget_tint_ocean));
        ((TextView) findViewById(R.id.tintAdaptive)).setText(getString(R.string.widget_tint_adaptive));
        ((TextView) findViewById(R.id.tintWhite)).setText(getString(R.string.widget_tint_white));
        ((TextView) findViewById(R.id.tintBlack)).setText(getString(R.string.widget_tint_black));
        ((TextView) findViewById(R.id.tintBlue)).setText(getString(R.string.widget_tint_blue));
        ((TextView) findViewById(R.id.labelTone)).setText(getString(R.string.widget_tone));
        ((TextView) findViewById(R.id.labelStrength)).setText(getString(R.string.widget_strength));
        ((TextView) findViewById(R.id.tintTeal)).setText(getString(R.string.widget_tint_teal));
        ((TextView) findViewById(R.id.tintViolet)).setText(getString(R.string.widget_tint_violet));
        ((TextView) findViewById(R.id.tintRose)).setText(getString(R.string.widget_tint_rose));
        ((TextView) findViewById(R.id.labelStyle)).setText(getString(R.string.widget_style));
        ((TextView) findViewById(R.id.labelCity)).setText(getString(R.string.widget_city));
        ((TextView) findViewById(R.id.light)).setText(getString(R.string.widget_light));
        ((TextView) findViewById(R.id.dark)).setText(getString(R.string.widget_dark));
        ((TextView) findViewById(R.id.styleWeather)).setText(getString(R.string.widget_style_weather));
        ((TextView) findViewById(R.id.styleClock)).setText(getString(R.string.widget_style_clock));
        ((TextView) findViewById(R.id.done)).setText(getString(R.string.widget_done));

        SeekBar fontBar = findViewById(R.id.widgetFont);
        TextView fontValue = findViewById(R.id.widgetFontValue);
        preview = findViewById(R.id.widgetPreview);
        getLayoutInflater().inflate(R.layout.widget_4x2_clock, preview, true);
        preview.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> {
            if (r - l != oldR - oldL || b - t != oldB - oldT) updatePreview(false);
        });
        findViewById(R.id.widgetFontLabel).setVisibility(configuring ? View.VISIBLE : View.GONE);
        findViewById(R.id.widgetFontControls).setVisibility(configuring ? View.VISIBLE : View.GONE);
        findViewById(R.id.widgetFontHint).setVisibility(configuring ? View.GONE : View.VISIBLE);
        fontBar.setMax(WeatherWidget.MAX_FONT - WeatherWidget.MIN_FONT);
        fontBar.setProgress(font - WeatherWidget.MIN_FONT);
        fontValue.setText(getString(R.string.widget_font_percent, font));
        fontBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) {
                font = WeatherWidget.fontPercent(WeatherWidget.MIN_FONT + value);
                fontValue.setText(getString(R.string.widget_font_percent, font));
                updatePreview(false);
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { saveWidgetFont(); }
        });

        SeekBar bar = findViewById(R.id.alpha);
        bar.setProgress(Math.max(0, Math.min(80, alpha - 15)));
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                alpha = progress + 15;
                showAlpha();
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {}

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {
                save();
            }
        });
        findViewById(R.id.light).setOnClickListener(v -> {
            dark = false;
            if ("adaptive".equals(tint)) tint = "white";
            save();
        });
        findViewById(R.id.dark).setOnClickListener(v -> {
            dark = true;
            if ("adaptive".equals(tint)) tint = "black";
            save();
        });
        bindTint(R.id.tintOcean, "ocean");
        bindTint(R.id.tintAdaptive, "adaptive");
        bindTint(R.id.tintWhite, "white");
        bindTint(R.id.tintBlack, "black");
        bindTint(R.id.tintBlue, "blue");
        bindTint(R.id.tintTeal, "teal");
        bindTint(R.id.tintViolet, "violet");
        bindTint(R.id.tintRose, "rose");
        bindTint(R.id.tintMidnight, "midnight");
        bindTint(R.id.tintAurora, "aurora");
        bindAppearance(R.id.gradientAuto, "auto", true);
        bindAppearance(R.id.gradientHorizontal, "horizontal", true);
        bindAppearance(R.id.gradientVertical, "vertical", true);
        bindAppearance(R.id.shapeRounded, "rounded", false);
        bindAppearance(R.id.shapeSoft, "soft", false);
        bindAppearance(R.id.shapeCapsule, "capsule", false);
        SeekBar toneBar = findViewById(R.id.tone);
        toneBar.setProgress(tone);
        toneBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) {
                tone = value;
                showAlpha();
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { save(); }
        });
        SeekBar intensityBar = findViewById(R.id.strength);
        intensityBar.setProgress(strength);
        intensityBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) {
                strength = value;
                showAlpha();
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { save(); }
        });
        findViewById(R.id.styleWeather).setOnClickListener(v -> {
            forecast = false;
            clock = false;
            save();
        });
        findViewById(R.id.styleClock).setOnClickListener(v -> {
            forecast = false;
            clock = true;
            save();
        });
        findViewById(R.id.styleForecast).setOnClickListener(v -> { forecast = true; save(); });
        findViewById(R.id.clock12).setOnClickListener(v -> saveClockFormat(true));
        findViewById(R.id.clock24).setOnClickListener(v -> saveClockFormat(false));
        findViewById(R.id.done).setOnClickListener(v -> finishOk());
        cities = findViewById(R.id.cities);
        showAlpha();
        paintChips();
        buildCities();
        // Android gesture navigation bypasses the deprecated onBackPressed().
        // Keep launcher-widget configuration result semantics identical.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (configuring) {
                    Intent data = new Intent();
                    data.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
                    setResult(RESULT_CANCELED, data);
                }
                finish();
            }
        });
    }

    private void showAlpha() {
        ((TextView) findViewById(R.id.alphaValue)).setText(alpha + "%");
        ((TextView) findViewById(R.id.toneValue)).setText(String.valueOf(tone));
        ((TextView) findViewById(R.id.strengthValue)).setText(strength + "%");
        updatePreview(false);
    }

    private void updatePreview(boolean immediate) {
        if (immediate) {
            preview.removeCallbacks(refreshPreview);
            renderPreview();
        } else if (preview.getWidth() > 0 && !previewScheduled) {
            previewScheduled = true;
            preview.postOnAnimationDelayed(refreshPreview, 48);
        }
    }

    private void renderPreview() {
        previewScheduled = false;
        if (preview.getWidth() == 0 || preview.getHeight() == 0) return;
        float density = getResources().getDisplayMetrics().density;
        if (forecast) {
            int width = Math.round(preview.getWidth() / density);
            int height = Math.round(preview.getHeight() / density);
            var appearance = new WeatherWidget.WidgetAppearance(true, clock, twelveHour, font, dark,
                tint, tone, strength, alpha, placeId, gradient, shape);
            // AppCompat's activity inflater replaces framework views with subclasses
            // that lack RemoteViews annotations on their overridden methods.
            Context frameworkContext = getApplicationContext();
            View forecastPreview = WidgetForecast.render(this, width, height, appearance)
                .apply(frameworkContext, preview);
            preview.removeAllViews();
            preview.addView(forecastPreview);
            return;
        }
        if (preview.findViewById(R.id.clock) == null) {
            preview.removeAllViews();
            getLayoutInflater().inflate(R.layout.widget_4x2_clock, preview, true);
        }
        SharedPreferences prefs = WeatherWidget.prefs(this);
        JSONObject payload = WeatherWidget.readPayload(prefs);
        JSONObject data = WeatherWidget.pickCity(payload, placeId);
        JSONObject reading = WidgetTemperatureJob.effective(prefs, data);
        boolean darkGlass = WeatherWidget.isDarkGlass(this, tint, dark);
        int color = WeatherWidget.widgetTextColor(this, tint, darkGlass);
        float scale = font / 100f;

        float bitmapScale = Math.min(1f, Math.min(400f / preview.getWidth(), 280f / preview.getHeight()));
        ImageView glass = preview.findViewById(R.id.bg);
        glass.setImageBitmap(WeatherWidget.glass(
            Math.max(1, Math.round(preview.getWidth() * bitmapScale)),
            Math.max(1, Math.round(preview.getHeight() * bitmapScale)),
            alpha, darkGlass, density * bitmapScale, tint, tone, strength, gradient, shape, this));

        ImageView icon = preview.findViewById(R.id.icon_a);
        icon.setImageResource(WeatherWidget.iconOf(data.optString("icon", "cloud")));
        String updated = WidgetTemperatureJob.timeLabel(reading, data);
        String city = data.optString("city", getString(R.string.app_name));
        bindPreviewText(R.id.city, updated.isEmpty() ? city : city + " · " + updated, color, 15 * scale);
        bindPreviewText(R.id.temp, WidgetTemperatureJob.temperature(reading, data,
            payload.optString("unit", "c"), payload.optString("locale", "en")), color, 40 * scale);
        bindPreviewText(R.id.condition, data.optString("condition"), color, 14 * scale);
        bindPreviewText(R.id.hilo, data.optString("hilo"), color, 13 * scale);

        TextClock time = preview.findViewById(R.id.clock);
        String format = WeatherWidget.clockPattern(twelveHour);
        time.setFormat12Hour(format);
        time.setFormat24Hour(format);
        time.setTextSize((twelveHour ? 24 : 32) * scale);
        time.setTextColor(color);
        time.setVisibility(clock ? View.VISIBLE : View.GONE);

        TextClock date = preview.findViewById(R.id.date);
        date.setTextSize(13 * scale);
        date.setTextColor(color);
        date.setVisibility(clock ? View.VISIBLE : View.GONE);
    }

    private void bindPreviewText(int id, String text, int color, float size) {
        TextView label = preview.findViewById(id);
        label.setText(text);
        label.setTextColor(color);
        label.setTextSize(size);
        label.setVisibility(text.isEmpty() ? View.GONE : View.VISIBLE);
    }

    @Override
    protected void onDestroy() {
        if (preview != null) preview.removeCallbacks(refreshPreview);
        super.onDestroy();
    }

    private void saveClockFormat(boolean use12Hour) {
        twelveHour = use12Hour;
        WeatherWidget.prefs(this).edit()
            .putBoolean(WeatherWidget.clockFormatKey(widgetId), use12Hour).apply();
        paintChips();
        if (configuring) {
            WeatherWidget.render(this, AppWidgetManager.getInstance(this), widgetId);
        } else {
            WeatherWidget.updateAll(this);
        }
    }

    private void paintChips() {
        findViewById(R.id.clockOptions).setVisibility(clock && !forecast ? View.VISIBLE : View.GONE);
        chip(R.id.clock12, twelveHour);
        chip(R.id.clock24, !twelveHour);
        chip(R.id.light, !dark);
        chip(R.id.dark, dark);
        chip(R.id.styleWeather, !clock && !forecast);
        chip(R.id.styleClock, clock && !forecast);
        chip(R.id.styleForecast, forecast);
        tintChip(R.id.tintAdaptive, "adaptive");
        tintChip(R.id.tintWhite, "white");
        tintChip(R.id.tintBlack, "black");
        tintChip(R.id.tintOcean, "ocean");
        tintChip(R.id.tintBlue, "blue");
        updatePreview(true);
        tintChip(R.id.tintTeal, "teal");
        tintChip(R.id.tintViolet, "violet");
        tintChip(R.id.tintRose, "rose");
        tintChip(R.id.tintMidnight, "midnight");
        tintChip(R.id.tintAurora, "aurora");
        chip(R.id.gradientAuto, "auto".equals(gradient));
        chip(R.id.gradientHorizontal, "horizontal".equals(gradient));
        chip(R.id.gradientVertical, "vertical".equals(gradient));
        chip(R.id.shapeRounded, "rounded".equals(shape));
        chip(R.id.shapeSoft, "soft".equals(shape));
        chip(R.id.shapeCapsule, "capsule".equals(shape));
    }

    private void chip(int id, boolean on) {
        TextView view = findViewById(id);
        view.setSelected(on);
        view.setBackgroundResource(on ? R.drawable.widget_chip_on : R.drawable.widget_chip);
        view.setTextColor(on ? 0xFFFFFFFF : 0xFF1C1C1E);
    }

    private void bindAppearance(int id, String value, boolean isGradient) {
        findViewById(id).setOnClickListener(v -> {
            if (isGradient) gradient = value;
            else shape = value;
            save();
        });
    }

    private void bindTint(int id, String name) {
        findViewById(id).setOnClickListener(v -> {
            tint = name;
            if ("white".equals(name)) dark = false;
            if ("black".equals(name)) dark = true;
            save();
        });
    }

    private void tintChip(int id, String name) {
        TextView view = findViewById(id);
        boolean selected = name.equals(tint);
        GradientDrawable background = new GradientDrawable();
        background.setCornerRadius(dp(18));
        int color = WeatherWidget.glassTint(this, name,
            WeatherWidget.isDarkGlass(this, name, dark), tone, strength);
        background.setColor(color);
        background.setStroke(dp(selected ? 3 : 1), selected ? 0xFFDEA73D : 0xFF98A7B6);
        view.setBackground(background);
        double luma = 0.299 * Color.red(color) + 0.587 * Color.green(color) + 0.114 * Color.blue(color);
        view.setTextColor(luma < 139 ? Color.WHITE : Color.rgb(20, 36, 56));
    }

    private void saveWidgetFont() {
        if (!configuring) return;
        WeatherWidget.prefs(this).edit().putInt(WeatherWidget.widgetFontKey(widgetId), font).apply();
        WeatherWidget.render(this, AppWidgetManager.getInstance(this), widgetId);
    }

    private void save() {
        WeatherWidget.prefs(this).edit()
            .putInt(WeatherWidget.KEY_ALPHA, alpha)
            .putString(WeatherWidget.KEY_TINT, tint)
            .putString(WeatherWidget.KEY_GRADIENT, gradient)
            .putString(WeatherWidget.KEY_GLASS_SHAPE, shape)
            .putInt(WeatherWidget.KEY_TONE, tone)
            .putInt(WeatherWidget.KEY_STRENGTH, strength)
            .putBoolean(WeatherWidget.KEY_DARK, dark)
            .putBoolean(WeatherWidget.KEY_CLOCK, clock)
            .putBoolean(WeatherWidget.forecastKey(widgetId), forecast)
            .putString(WeatherWidget.KEY_PLACE, placeId == null ? "" : placeId)
            .commit();
        paintChips();
        paintCities();
        WeatherWidget.updateAll(this);
    }

    private void buildCities() {
        cities.removeAllViews();
        addCity("@here", getString(R.string.widget_here));
        JSONObject root = WeatherWidget.readPayload(WeatherWidget.prefs(this));
        JSONArray list = root.optJSONArray("cities");
        if (list == null || list.length() == 0) {
            addCity(root.optString("id", ""), root.optString("city", getString(R.string.app_name)));
        } else {
            for (int i = 0; i < list.length(); i++) {
                JSONObject city = list.optJSONObject(i);
                if (city == null) continue;
                String id = city.optString("id", "");
                if ("@here".equals(id)) continue;
                addCity(id, city.optString("city", ""));
            }
        }
        if (cities.getChildCount() == 1 && root.optString("id", "").isEmpty()) {
            /* موقعي فقط حين لا توجد مدينة محفوظة بعد */
        }
        paintCities();
    }

    private void addCity(String id, String name) {
        TextView view = new TextView(this);
        view.setText(name == null || name.isEmpty() ? getString(R.string.app_name) : name);
        view.setTag(id == null ? "" : id);
        view.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        view.setFocusable(true);
        view.setMinHeight(dp(48));
        view.setTextSize(15);
        int pad = dp(12);
        view.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        view.setLayoutParams(lp);
        view.setOnClickListener(v -> {
            placeId = String.valueOf(v.getTag());
            save();
        });
        cities.addView(view);
    }

    private void paintCities() {
        String active = WeatherWidget.readPayload(WeatherWidget.prefs(this)).optString("id", "");
        String chosen = placeId == null ? "" : placeId;
        if (chosen.isEmpty()) chosen = active;
        boolean known = false;
        for (int i = 0; i < cities.getChildCount(); i++) {
            View child = cities.getChildAt(i);
            if (child.getTag() != null && chosen.equals(String.valueOf(child.getTag()))) known = true;
        }
        boolean fallbackUsed = false;
        for (int i = 0; i < cities.getChildCount(); i++) {
            View child = cities.getChildAt(i);
            if (!(child instanceof TextView)) continue;
            TextView view = (TextView) child;
            String id = child.getTag() == null ? "" : String.valueOf(child.getTag());
            boolean on = known ? id.equals(chosen) : !"@here".equals(id) && !fallbackUsed;
            if (on && !known) fallbackUsed = true;
            view.setSelected(on);
            view.setBackgroundResource(on ? R.drawable.widget_chip_on : R.drawable.widget_chip);
            view.setTextColor(on ? 0xFFFFFFFF : 0xFF1C1C1E);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void finishOk() {
        saveWidgetFont();
        save();
        if (configuring) {
            Intent data = new Intent();
            data.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            setResult(RESULT_OK, data);
        }
        finish();
    }

}
