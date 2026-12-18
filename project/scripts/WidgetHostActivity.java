package net.nabdhserv.widgetaudit;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;

public class WidgetHostActivity extends Activity {
    private static final String WEATHER = "net.nabdhserv.myweather";
    private AppWidgetHost host;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        host = new AppWidgetHost(this, 1);
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        int id = host.allocateAppWidgetId();
        var provider = new ComponentName(WEATHER, WEATHER + ".WeatherWidget");
        var options = new Bundle();
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 130);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 300);
        options.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 130);
        if (!manager.bindAppWidgetIdIfAllowed(id, provider, options)) {
            throw new IllegalStateException("Could not bind release widget");
        }

        var container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(16, 100, 16, 16);
        var configure = new Button(this);
        configure.setText("Configure widget");
        configure.setOnClickListener(view ->
            host.startAppWidgetConfigureActivityForResult(this, id, 0, 1, null));
        container.addView(configure);
        container.addView(host.createView(this, id, manager.getAppWidgetInfo(id)),
            new LinearLayout.LayoutParams(-1, (int) (130 * getResources().getDisplayMetrics().density)));
        setContentView(container);
    }

    @Override
    protected void onStart() {
        super.onStart();
        host.startListening();
    }

    @Override
    protected void onStop() {
        host.stopListening();
        super.onStop();
    }
}
