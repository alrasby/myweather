package net.nabdhserv.myweather;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;
import java.util.UUID;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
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
    private int previewSize = 1;
    private boolean previewScheduled;
    private final Runnable refreshPreview = this::renderPreview;
    private int font;
    private boolean dark;
    private boolean clock;
    private boolean forecast;
    private String design = "classic";
    private String secondCity = "";
    private String metric = "humidity";
    private WeatherWidget.WidgetAppearance original;
    private boolean addingFromGallery;
    private int originalSize;
    private final androidx.activity.result.ActivityResultLauncher<Intent> galleryPicker =
        registerForActivityResult(new androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (result.getResultCode() != RESULT_OK || result.getData() == null) return;
                design = result.getData().getStringExtra(WidgetGalleryActivity.DESIGN);
                if (!configuring) previewSize = WidgetStudio.recommendedSize(design);
                refreshDraft();
            });
    private boolean twelveHour;
    private String placeId = "";
    private LinearLayout cities;

    @Override
    protected void attachBaseContext(Context base) {
        super.attachBaseContext(localizedContext(base));
    }

    static Context localizedContext(Context base) {
        JSONObject payload = WeatherWidget.readPayload(WeatherWidget.prefs(base));
        if (payload.has("rtl")) {
            Configuration config = new Configuration(base.getResources().getConfiguration());
            config.setLocale(payload.optBoolean("rtl") ? Locale.forLanguageTag("ar") : Locale.ENGLISH);
            base = base.createConfigurationContext(config);
        }
        return base;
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
        var manager = AppWidgetManager.getInstance(this);
        var info = configuring ? manager.getAppWidgetInfo(widgetId) : null;
        if (info != null) {
            String provider = info.provider.getClassName();
            if (provider.equals(WeatherWidget.Compact.class.getName())) previewSize = 0;
            else if (provider.equals(WeatherWidget.Detailed.class.getName())) previewSize = 2;
        }
        var initial = WeatherWidget.readAppearance(WeatherWidget.prefs(this), widgetId);
        String selectedDesign = getIntent().getStringExtra(WidgetGalleryActivity.DESIGN);
        addingFromGallery = !configuring && selectedDesign != null;
        if (addingFromGallery) {
            initial = WidgetStudio.withDesign(initial, selectedDesign);
            previewSize = WidgetStudio.recommendedSize(selectedDesign);
        }
        original = initial;
        originalSize = previewSize;
        if (savedInstanceState != null) {
            previewSize = savedInstanceState.getInt("previewSize", previewSize);
            try {
                initial = WeatherWidget.WidgetAppearance.fromJson(
                    new JSONObject(savedInstanceState.getString("draft", "{}")));
            } catch (org.json.JSONException ignored) {
                // Keep the persisted defaults when the draft is unavailable.
            }
        }
        design = initial.design();
        secondCity = initial.secondCity();
        metric = initial.metric();
        font = initial.font();
        alpha = initial.opacity();
        tint = initial.tint();
        gradient = initial.gradient();
        shape = initial.shape();
        tone = initial.tone();
        strength = initial.strength();
        dark = initial.dark();
        clock = initial.clock();
        forecast = initial.forecast();
        twelveHour = initial.twelveHour();
        placeId = initial.city();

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
        findViewById(R.id.studioGalleryToggle).setOnClickListener(v ->
            galleryPicker.launch(new Intent(this, WidgetGalleryActivity.class)
                .putExtra(WidgetGalleryActivity.PICK, true).putExtra(WidgetGalleryActivity.DESIGN, design)));
        if (addingFromGallery) {
            findViewById(R.id.done).setVisibility(View.GONE);
            findViewById(R.id.studioSave).setContentDescription(getString(R.string.widget_pin));
        }
        findViewById(R.id.studioSecondary).setOnClickListener(v -> chooseSecondCity());
        findViewById(R.id.studioMetric).setOnClickListener(v -> chooseMetric());
        findViewById(R.id.studioBack).setOnClickListener(v -> confirmDiscard());
        findViewById(R.id.studioSave).setOnClickListener(v -> finishOk());
        findViewById(R.id.previewCompact).setOnClickListener(v -> selectPreviewSize(0));
        findViewById(R.id.previewWide).setOnClickListener(v -> selectPreviewSize(1));
        findViewById(R.id.previewDetailed).setOnClickListener(v -> selectPreviewSize(2));
        preview.addOnLayoutChangeListener((v, l, t, r, b, oldL, oldT, oldR, oldB) -> {
            if (r - l != oldR - oldL || b - t != oldB - oldT) updatePreview(false);
        });
        findViewById(R.id.widgetFontHint).setVisibility(View.GONE);
        fontBar.setMax(WeatherWidget.MAX_FONT - WeatherWidget.MIN_FONT);
        fontBar.setProgress(font - WeatherWidget.MIN_FONT);
        fontValue.setText(getString(R.string.widget_font_percent, font));
        fontBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) {
                font = WeatherWidget.fontPercent(WeatherWidget.MIN_FONT + value);
                fontValue.setText(getString(R.string.widget_font_percent, font));
                updateStepButtons(R.id.widgetFont, R.id.fontMinus, R.id.fontPlus);
                updatePreview(false);
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { updatePreview(true); }
        });

        SeekBar bar = findViewById(R.id.alpha);
        bar.setProgress(Math.max(0, Math.min(100, alpha)));
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                alpha = progress;
                showAlpha();
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {}

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {
                refreshDraft();
            }
        });
        findViewById(R.id.light).setOnClickListener(v -> {
            dark = false;
            if ("adaptive".equals(tint)) tint = "white";
            refreshDraft();
        });
        findViewById(R.id.dark).setOnClickListener(v -> {
            dark = true;
            if ("adaptive".equals(tint)) tint = "black";
            refreshDraft();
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
            @Override public void onStopTrackingTouch(SeekBar seekBar) { refreshDraft(); }
        });
        SeekBar intensityBar = findViewById(R.id.strength);
        intensityBar.setProgress(strength);
        intensityBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar seekBar, int value, boolean fromUser) {
                strength = value;
                showAlpha();
            }
            @Override public void onStartTrackingTouch(SeekBar seekBar) {}
            @Override public void onStopTrackingTouch(SeekBar seekBar) { refreshDraft(); }
        });
        findViewById(R.id.styleWeather).setOnClickListener(v -> {
            design = "classic";
            forecast = false;
            clock = false;
            refreshDraft();
        });
        findViewById(R.id.styleClock).setOnClickListener(v -> {
            design = "classic";
            forecast = false;
            clock = true;
            refreshDraft();
        });
        findViewById(R.id.styleForecast).setOnClickListener(v -> { design = "classic"; forecast = true; refreshDraft(); });
        findViewById(R.id.clock12).setOnClickListener(v -> saveClockFormat(true));
        findViewById(R.id.clock24).setOnClickListener(v -> saveClockFormat(false));
        findViewById(R.id.done).setOnClickListener(v -> finishOk());
        findViewById(R.id.pinWidget).setOnClickListener(v -> pinWidget());
        bindSteps(R.id.widgetFont, R.id.fontMinus, R.id.fontPlus, 5);
        bindSteps(R.id.alpha, R.id.alphaMinus, R.id.alphaPlus, 2);
        bindSteps(R.id.tone, R.id.toneMinus, R.id.tonePlus, 1);
        bindSteps(R.id.strength, R.id.strengthMinus, R.id.strengthPlus, 1);
        cities = findViewById(R.id.cities);
        showAlpha();
        paintChips();
        buildCities();
        // Android gesture navigation bypasses the deprecated onBackPressed().
        // Keep launcher-widget configuration result semantics identical.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                confirmDiscard();
            }
        });
    }

    private void showAlpha() {
        ((TextView) findViewById(R.id.alphaValue)).setText(alpha + "%");
        ((TextView) findViewById(R.id.toneValue)).setText(String.valueOf(tone));
        ((TextView) findViewById(R.id.strengthValue)).setText(strength + "%");
        updateStepButtons(R.id.alpha, R.id.alphaMinus, R.id.alphaPlus);
        updateStepButtons(R.id.tone, R.id.toneMinus, R.id.tonePlus);
        updateStepButtons(R.id.strength, R.id.strengthMinus, R.id.strengthPlus);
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

    private void selectPreviewSize(int size) {
        previewSize = size;
        paintPreviewSizes();
        updatePreview(true);
    }

    private void paintPreviewSizes() {
        chip(R.id.previewCompact, previewSize == 0);
        chip(R.id.previewWide, previewSize == 1);
        chip(R.id.previewDetailed, previewSize == 2);
    }

    private void renderPreview() {
        previewScheduled = false;
        int availableWidth = preview.getWidth();
        if (availableWidth == 0) return;
        float density = getResources().getDisplayMetrics().density;
        int width = previewWidth();
        int height = previewHeight();
        int screen = getResources().getConfiguration().screenHeightDp;
        float heightScale = screen > 0 ? Math.max(92f, screen * 0.34f) / height : 1f;
        float previewScale = Math.min(Math.min(1f, heightScale), availableWidth / (float) dp(width));
        FrameLayout backdrop = findViewById(R.id.previewBackdrop);
        var backdropParams = backdrop.getLayoutParams();
        int previewHeight = Math.round(dp(height) * previewScale) + dp(28);
        if (backdropParams.height != previewHeight) {
            backdropParams.height = previewHeight;
            backdrop.setLayoutParams(backdropParams);
        }

        var appearance = draftAppearance();
        // The application context keeps framework views from being substituted by AppCompat.
        View sample = WeatherWidget.widgetSurface(this, width, height, appearance)
            .apply(getApplicationContext(), preview);
        sample.setScaleX(previewScale);
        sample.setScaleY(previewScale);
        preview.addView(sample, new FrameLayout.LayoutParams(dp(width), dp(height), Gravity.CENTER));
        // Replace only after the next surface has been fully inflated and bound.
        while (preview.getChildCount() > 1) preview.removeViewAt(0);
    }

    @Override
    protected void onDestroy() {
        if (preview != null) preview.removeCallbacks(refreshPreview);
        super.onDestroy();
    }

    private void saveClockFormat(boolean use12Hour) {
        twelveHour = use12Hour;
        refreshDraft();
    }

    private void paintChips() {
        String[] names = getResources().getStringArray(R.array.widget_studio_designs);
        int index = java.util.Arrays.asList(WidgetStudio.DESIGNS).indexOf(design);
        if (index >= 0) ((TextView) findViewById(R.id.title)).setText(names[index]);
        chip(R.id.clock12, twelveHour);
        chip(R.id.clock24, !twelveHour);
        chip(R.id.light, !dark);
        chip(R.id.dark, dark);
        chip(R.id.styleWeather, "classic".equals(design) && !clock && !forecast);
        chip(R.id.styleClock, "classic".equals(design) && clock && !forecast);
        chip(R.id.styleForecast, "classic".equals(design) && forecast);
        findViewById(R.id.studioSecondary).setVisibility("dual".equals(design) ? View.VISIBLE : View.GONE);
        findViewById(R.id.studioMetric).setVisibility("ring".equals(design) ? View.VISIBLE : View.GONE);
        findViewById(R.id.styleOptions).setVisibility("classic".equals(design) ? View.VISIBLE : View.GONE);
        findViewById(R.id.clockOptions).setVisibility("classic".equals(design) && clock && !forecast ? View.VISIBLE : View.GONE);
        tintChip(R.id.tintAdaptive, "adaptive");
        tintChip(R.id.tintWhite, "white");
        tintChip(R.id.tintBlack, "black");
        tintChip(R.id.tintOcean, "ocean");
        tintChip(R.id.tintBlue, "blue");
        paintPreviewSizes();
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
            refreshDraft();
        });
    }

    private void bindTint(int id, String name) {
        findViewById(id).setOnClickListener(v -> {
            tint = name;
            if ("white".equals(name)) dark = false;
            if ("black".equals(name)) dark = true;
            refreshDraft();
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

    private void refreshDraft() {
        paintChips();
        paintCities();
    }

    private WeatherWidget.WidgetAppearance draftAppearance() {
        return new WeatherWidget.WidgetAppearance(forecast, clock, twelveHour, font, dark,
            tint, tone, strength, alpha, placeId, gradient, shape, design, secondCity, metric);
    }

    private void confirmDiscard() {
        if (original.equals(draftAppearance()) && originalSize == previewSize) {
            finish();
            return;
        }
        new androidx.appcompat.app.AlertDialog.Builder(this)
            .setMessage(R.string.widget_studio_discard)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.widget_studio_discard_action, (dialog, which) -> finish())
            .show();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        try {
            outState.putString("draft", draftAppearance().toJson().toString());
            outState.putInt("previewSize", previewSize);
        } catch (org.json.JSONException ignored) {
            // The saved appearance remains available if serializing the draft fails.
        }
    }

    private void chooseMetric() {
        String[] choices = {"humidity", "rain", "uv"};
        new androidx.appcompat.app.AlertDialog.Builder(this).setTitle(R.string.widget_studio_metric)
            .setItems(R.array.widget_studio_metrics, (dialog, choice) -> { metric = choices[choice]; refreshDraft(); })
            .show();
    }

    private void chooseSecondCity() {
        JSONObject root = WeatherWidget.readPayload(WeatherWidget.prefs(this));
        JSONArray saved = root.optJSONArray("cities");
        var ids = new java.util.ArrayList<String>();
        var names = new java.util.ArrayList<String>();
        if (root.optJSONObject("here") != null) {
            ids.add("@here"); names.add(getString(R.string.widget_here));
        }
        for (int i = 0; saved != null && i < saved.length(); i++) {
            JSONObject city = saved.optJSONObject(i);
            if (city == null || city.optString("id").isEmpty()) continue;
            ids.add(city.optString("id")); names.add(city.optString("city"));
        }
        new androidx.appcompat.app.AlertDialog.Builder(this).setTitle(R.string.widget_studio_second)
            .setItems(names.toArray(new String[0]), (dialog, choice) -> { secondCity = ids.get(choice); refreshDraft(); })
            .show();
    }

    private int previewWidth() { return WidgetStudio.previewWidth(previewSize); }

    private int previewHeight() { return WidgetStudio.previewHeight(previewSize, draftAppearance()); }

    private void bindSteps(int seekId, int minusId, int plusId, int step) {
        SeekBar bar = findViewById(seekId);
        findViewById(minusId).setOnClickListener(v -> bar.setProgress(Math.max(0, bar.getProgress() - step)));
        findViewById(plusId).setOnClickListener(v -> bar.setProgress(Math.min(bar.getMax(), bar.getProgress() + step)));
        updateStepButtons(seekId, minusId, plusId);
    }

    private void updateStepButtons(int seekId, int minusId, int plusId) {
        SeekBar bar = findViewById(seekId);
        findViewById(minusId).setEnabled(bar.getProgress() > 0);
        findViewById(plusId).setEnabled(bar.getProgress() < bar.getMax());
    }

    private void pinWidget() {
        var manager = AppWidgetManager.getInstance(this);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !manager.isRequestPinAppWidgetSupported()) {
            Toast.makeText(this, R.string.widget_pin_unsupported, Toast.LENGTH_LONG).show();
            return;
        }
        var appearance = draftAppearance();
        try {
            Intent result = new Intent(this, WidgetPinReceiver.class)
                .setData(Uri.parse("myweather-widget://pin/" + UUID.randomUUID()))
                .putExtra(WidgetPinReceiver.APPEARANCE, appearance.toJson().toString());
            int flags = PendingIntent.FLAG_ONE_SHOT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags |= PendingIntent.FLAG_MUTABLE;
            // The launcher supplies the newly allocated widget ID to this explicit callback.
            PendingIntent callback = PendingIntent.getBroadcast(this, 0, result, flags);
            Bundle extras = new Bundle();
            extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW,
                WeatherWidget.widgetSurface(this, previewWidth(), previewHeight(), appearance));
            var provider = new ComponentName(this, WeatherWidget.providerForPreview(previewSize));
            if (!manager.requestPinAppWidget(provider, extras, callback)) {
                callback.cancel();
                Toast.makeText(this, R.string.widget_pin_unsupported, Toast.LENGTH_LONG).show();
            }
        } catch (org.json.JSONException | IllegalStateException ignored) {
            Toast.makeText(this, R.string.widget_pin_unsupported, Toast.LENGTH_LONG).show();
        }
    }

    private void applyAppearance() {
        WeatherWidget.saveAppearance(this, widgetId, draftAppearance());
        if (configuring) WeatherWidget.render(this, AppWidgetManager.getInstance(this), widgetId);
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
            refreshDraft();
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
        if (addingFromGallery) {
            pinWidget();
            return;
        }
        applyAppearance();
        if (configuring) {
            Intent data = new Intent();
            data.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            setResult(RESULT_OK, data);
        }
        finish();
    }

}
