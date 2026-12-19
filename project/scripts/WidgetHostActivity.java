package net.nabdhserv.widgetaudit;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.appwidget.AppWidgetHostView;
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
        AppWidgetHostView widget = host.createView(this, id, manager.getAppWidgetInfo(id));
        var resize = new Button(this);
        resize.setText("Resize fixture");
        final int[][] sizes = {{300, 80}, {170, 156}, {300, 245}};
        final int[] next = {0};
        resize.setOnClickListener(view -> {
            int[] size = sizes[next[0]++ % sizes.length];
            var updated = new Bundle();
            updated.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, size[0]);
            updated.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, size[0]);
            updated.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, size[1]);
            updated.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, size[1]);
            float density = getResources().getDisplayMetrics().density;
            widget.setLayoutParams(new LinearLayout.LayoutParams(
                Math.round(size[0] * density), Math.round(size[1] * density)));
            manager.updateAppWidgetOptions(id, updated);
        });
        container.addView(resize);
        container.addView(widget, new LinearLayout.LayoutParams(-1,
            Math.round(130 * getResources().getDisplayMetrics().density)));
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
