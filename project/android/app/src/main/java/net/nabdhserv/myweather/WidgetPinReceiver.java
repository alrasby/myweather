package net.nabdhserv.myweather;

import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.Arrays;
import org.json.JSONObject;

public final class WidgetPinReceiver extends BroadcastReceiver {
    static final String QIBLA_OPTIONS = "qiblaOptions";
    static final String APPEARANCE = "widgetAppearance";

    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID);
        String qibla = intent.getStringExtra(QIBLA_OPTIONS);
        if (qibla != null) {
            if (Arrays.stream(QiblaWidget.ids(context)).noneMatch(existing -> existing == id)) return;
            try {
                QiblaWidget.saveOptions(context, id, QiblaWidget.Options.fromJson(new JSONObject(qibla)));
            } catch (org.json.JSONException ignored) { /* Preserve saved options. */ }
            return;
        }
        String snapshot = intent.getStringExtra(APPEARANCE);
        if (snapshot == null || !Arrays.stream(WeatherWidget.widgetIds(context)).anyMatch(existing -> existing == id)) return;
        try {
            var appearance = WeatherWidget.WidgetAppearance.fromJson(new JSONObject(snapshot));
            WeatherWidget.saveAppearance(context, id, appearance);
            WeatherWidget.render(context, AppWidgetManager.getInstance(context), id);
            WidgetTemperatureJob.schedule(context);
        } catch (org.json.JSONException ignored) { /* An invalid request must not change a widget. */ }
    }
}
