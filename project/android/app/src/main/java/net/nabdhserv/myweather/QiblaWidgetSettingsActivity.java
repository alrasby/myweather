package net.nabdhserv.myweather;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.RemoteViews;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AlertDialog;
import androidx.activity.EdgeToEdge;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import org.json.JSONArray;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.UUID;

public final class QiblaWidgetSettingsActivity extends AppCompatActivity {
    private static final int INVALID = AppWidgetManager.INVALID_APPWIDGET_ID;
    private final ArrayList<String> cityIds = new ArrayList<>();
    private static final String SELECTED_CITY = "selectedCity";
    private String selectedCity;
    private Switch temperature;
    private Switch live;
    private Switch ocean;
    private FrameLayout preview;
    private int id;

    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(WidgetSettingsActivity.localizedContext(base));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().getDecorView().setLayoutDirection(getResources().getConfiguration().getLayoutDirection());
        id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, INVALID);
        var result = new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        setResult(RESULT_CANCELED, result);
        if (id != INVALID && Arrays.stream(QiblaWidget.ids(this)).noneMatch(existing -> existing == id)) {
            finish();
            return;
        }
        var options = QiblaWidget.options(this, id);
        EdgeToEdge.enable(this);
        var scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundResource(R.drawable.widget_settings_sky);
        ViewCompat.setOnApplyWindowInsetsListener(scroll, (view, insets) -> {
            var safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return insets;
        });
        var content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(8), dp(16), dp(16));
        scroll.addView(content);
        var header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        var back = new Button(this);
        back.setText(getString(R.string.widget_studio_back));
        back.setOnClickListener(v -> finish());
        header.addView(back);
        var title = label(R.string.widget_qibla_settings, 21);
        title.setPaddingRelative(dp(10), 0, 0, 0);
        ViewCompat.setAccessibilityHeading(title, true);
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        content.addView(header);

        int size = Math.min(216, Math.max(136, getResources().getConfiguration().screenWidthDp - 48));
        preview = new FrameLayout(this);
        preview.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        var params = new LinearLayout.LayoutParams(dp(size), dp(size));
        params.gravity = Gravity.CENTER_HORIZONTAL;
        params.setMargins(0, dp(12), 0, dp(14));
        content.addView(preview, params);

        var controls = new LinearLayout(this);
        controls.setOrientation(LinearLayout.VERTICAL);
        controls.setPadding(dp(12), dp(8), dp(12), dp(10));
        controls.setBackgroundResource(R.drawable.widget_gallery_card);
        content.addView(controls);
        controls.addView(label(R.string.widget_qibla_city_setting, 16));
        var city = new Button(this);
        city.setContentDescription(getString(R.string.widget_qibla_city_setting));
        ArrayList<String> names = new ArrayList<>();
        cityIds.add("");
        names.add(getString(R.string.widget_qibla_follow_city));
        var payload = WeatherWidget.readPayload(WeatherWidget.prefs(this));
        JSONArray cities = payload.optJSONArray("cities");
        for (int i = 0; cities != null && i < cities.length(); i++) {
            var entry = cities.optJSONObject(i);
            if (entry == null || entry.optString("id").isEmpty() || cityIds.contains(entry.optString("id"))) continue;
            cityIds.add(entry.optString("id"));
            names.add(entry.optString("city", entry.optString("id")));
        }
        selectedCity = state == null ? options.city() : state.getString(SELECTED_CITY, options.city());
        if (!cityIds.contains(selectedCity)) {
            cityIds.add(selectedCity);
            names.add(getString(R.string.widget_qibla_choose_city));
        }
        city.setText(names.get(cityIds.indexOf(selectedCity)));
        city.setMinimumHeight(dp(48));
        controls.addView(city, new LinearLayout.LayoutParams(-1, -2));
        city.setOnClickListener(v -> new AlertDialog.Builder(this)
            .setTitle(R.string.widget_qibla_city_setting)
            .setSingleChoiceItems(names.toArray(new String[0]), cityIds.indexOf(selectedCity), (dialog, position) -> {
                selectedCity = cityIds.get(position);
                city.setText(names.get(position));
                dialog.dismiss();
                updatePreview(size);
            }).show());
        temperature = toggle(controls, R.string.widget_qibla_show_temperature, options.temperature());
        live = toggle(controls, R.string.widget_qibla_show_live, options.live());
        ocean = toggle(controls, R.string.widget_qibla_ocean, options.ocean());

        var save = new Button(this);
        save.setText(id == INVALID ? R.string.widget_pin : android.R.string.ok);
        save.setOnClickListener(v -> {
            try {
                if (id == INVALID) {
                    if (pin()) finish();
                } else {
                    QiblaWidget.saveOptions(this, id, draft());
                    setResult(RESULT_OK, result);
                    finish();
                }
            } catch (org.json.JSONException invalid) { showPinError(); }
        });
        content.addView(save, new LinearLayout.LayoutParams(-1, dp(52)));
        setContentView(scroll);
        for (Switch item : new Switch[]{temperature, live, ocean}) item.setOnCheckedChangeListener((button, checked) -> updatePreview(size));
        updatePreview(size);
    }

    private TextView label(int text, int size) {
        var label = new TextView(this);
        label.setText(text);
        label.setTextSize(size);
        label.setTextColor(0xFFF1F8FD);
        return label;
    }

    private Switch toggle(LinearLayout parent, int text, boolean checked) {
        var item = new Switch(this);
        item.setText(text);
        item.setTextColor(0xFFF1F8FD);
        item.setMinHeight(dp(46));
        item.setChecked(checked);
        parent.addView(item, new LinearLayout.LayoutParams(-1, -2));
        return item;
    }

    private QiblaWidget.Options draft() {
        return new QiblaWidget.Options(selectedCity, temperature.isChecked(), live.isChecked(), ocean.isChecked());
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString(SELECTED_CITY, selectedCity);
    }

    private void updatePreview(int size) {
        try {
            var surface = QiblaWidget.surface(this, INVALID, size, size, draft())
                .apply(getApplicationContext(), preview);
            preview.removeAllViews();
            preview.addView(surface, new FrameLayout.LayoutParams(-1, -1));
        } catch (RemoteViews.ActionException | android.view.InflateException |
                 android.content.res.Resources.NotFoundException failure) {
            android.util.Log.w("QiblaWidgetSettings", "Unable to display widget preview", failure);
            if (preview.getChildCount() == 0) {
                var icon = new android.widget.ImageView(this);
                icon.setImageResource(R.drawable.ic_widget_qibla);
                icon.setScaleType(android.widget.ImageView.ScaleType.CENTER_INSIDE);
                preview.addView(icon, new FrameLayout.LayoutParams(-1, -1));
            }
        }
    }

    private boolean pin() throws org.json.JSONException {
        var manager = AppWidgetManager.getInstance(this);
        if (Build.VERSION.SDK_INT < 26 || !manager.isRequestPinAppWidgetSupported()) {
            showPinError();
            return false;
        }
        var result = new Intent(this, WidgetPinReceiver.class)
            .setData(Uri.parse("myweather-widget://qibla/" + UUID.randomUUID()))
            .putExtra(WidgetPinReceiver.QIBLA_OPTIONS, draft().toJson().toString());
        int flags = PendingIntent.FLAG_ONE_SHOT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        var callback = PendingIntent.getBroadcast(this, 0, result, flags);
        var extras = new Bundle();
        extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, QiblaWidget.surface(this, INVALID, 180, 180, draft()));
        try {
            if (manager.requestPinAppWidget(new ComponentName(this, QiblaWidget.class), extras, callback)) return true;
        } catch (IllegalStateException unsupported) { /* Show the launcher fallback message. */ }
        callback.cancel();
        showPinError();
        return false;
    }

    private void showPinError() { Toast.makeText(this, R.string.widget_pin_unsupported, Toast.LENGTH_LONG).show(); }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
