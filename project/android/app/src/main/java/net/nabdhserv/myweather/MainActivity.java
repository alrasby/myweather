package net.nabdhserv.myweather;

import android.content.Intent;
import android.content.res.Configuration;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.GeomagneticField;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Surface;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private CompassBridge compass;
    private boolean compassBound;
    private boolean widgetBound;
    private boolean returnHome;
    private boolean qiblaPending;
    private int qiblaRoute;
    private int qiblaDelivery = -1;

    private boolean collectQiblaIntent(Intent intent) {
        if (!intent.getBooleanExtra(QiblaWidget.OPEN_QIBLA, false)) return false;
        intent.removeExtra(QiblaWidget.OPEN_QIBLA);
        qiblaPending = true;
        qiblaRoute++;
        return true;
    }

    private void deliverQibla(int attempt, int route) {
        if (attempt == 0 && qiblaDelivery == route) return;
        if (!qiblaPending || qiblaRoute != route || isFinishing() || isDestroyed() || attempt >= 24
            || getBridge() == null || getBridge().getWebView() == null) return;
        qiblaDelivery = route;
        WebView web = getBridge().getWebView();
        web.evaluateJavascript("typeof window.__wxQibla === 'function' && window.__wxQibla()", answer -> {
            if (qiblaRoute != route) return;
            if ("true".equals(answer)) qiblaPending = false;
            else web.postDelayed(() -> deliverQibla(attempt + 1, route), 500);
        });
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        collectQiblaIntent(getIntent());
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(0xFF0C1424);
        }
        EdgeToEdge.enable(this);
        applyStatusBarContrast();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (collectQiblaIntent(intent)) {
            if (intent.hasExtra(WeatherWidget.OPEN_CITY)) showHome();
            deliverQibla(0, qiblaRoute);
        } else showHome();
    }

    @Override
    public void onUserLeaveHint() {
        returnHome = true;
        super.onUserLeaveHint();
    }

    @Override
    public void onStop() {
        if (!isChangingConfigurations()) returnHome = true;
        super.onStop();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyStatusBarContrast();
        ensureCompass();
        if (compass != null) compass.onHostResume();
        ensureWidget();
        if (qiblaPending) deliverQibla(0, qiblaRoute);
        if (returnHome || getIntent().hasExtra(WeatherWidget.OPEN_CITY)) {
            returnHome = false;
            showHome();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        applyStatusBarContrast();
    }

    private void applyStatusBarContrast() {
        // Capacitor paints the status area natively on WebViews without
        // viewport-fit safe-area support, and via CSS on newer WebViews.
        // Both paths need the same dark backdrop and light icons.
        getWindow().getDecorView().setBackgroundColor(0xFF0C1424);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(false);
    }

    private void showHome() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView web = getBridge().getWebView();
        String city = getIntent().getStringExtra(WeatherWidget.OPEN_CITY);
        getIntent().removeExtra(WeatherWidget.OPEN_CITY);
        String argument = org.json.JSONObject.quote(city == null ? "" : city);
        web.post(() -> web.evaluateJavascript(
            "(function(){var city=" + argument + ";try{sessionStorage.setItem('myweather-home','1');"
                + "if(city)sessionStorage.setItem('myweather-widget-city',city)}catch(e){}"
                + "if(window.__wxHome)window.__wxHome(city||undefined)})()",
            null
        ));
    }

    @Override
    public void onPause() {
        if (compass != null) compass.onHostPause();
        super.onPause();
    }

    @Override
    public void onDestroy() {
        // The JavascriptInterface holds this Activity while WebView exists.
        // Unregister the sensor and pending Handler callbacks before teardown
        // so neither a delayed location update nor a rotation callback retains it.
        if (compass != null) {
            compass.dispose();
            compass = null;
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView web = getBridge().getWebView();
            web.removeJavascriptInterface("AndroidCompass");
            web.removeJavascriptInterface("AndroidWidget");
        }
        compassBound = false;
        widgetBound = false;
        super.onDestroy();
    }

    private void ensureWidget() {
        if (widgetBound || getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().addJavascriptInterface(new WeatherWidget.Bridge(this), "AndroidWidget");
        widgetBound = true;
    }

    private void ensureCompass() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView web = getBridge().getWebView();
        if (compass == null) compass = new CompassBridge(this);
        compass.attach(web);
        if (!compassBound) {
            web.addJavascriptInterface(compass, "AndroidCompass");
            compassBound = true;
        }
    }

    public static final class CompassBridge implements SensorEventListener {
        private final MainActivity activity;
        private final Handler main = new Handler(Looper.getMainLooper());
        private WebView web;
        private SensorManager sensors;
        private boolean listening;
        private boolean requested;
        private boolean foreground;
        private float last = -999f;
        private float declination = 0f;
        private boolean hasLocation;
        private int accuracy = SensorManager.SENSOR_STATUS_UNRELIABLE;

        CompassBridge(MainActivity activity) {
            this.activity = activity;
        }

        void attach(WebView web) {
            this.web = web;
        }

        @JavascriptInterface
        public void setLocation(double lat, double lon) {
            main.post(() -> {
                if (!Double.isFinite(lat) || !Double.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
                    hasLocation = false;
                    last = -999f; // Publish uncorrected status even if phone is stationary.
                    return;
                }
                declination = new GeomagneticField((float) lat, (float) lon, 0f, System.currentTimeMillis()).getDeclination();
                hasLocation = true;
                last = -999f;
            });
        }

        @JavascriptInterface
        public void start() {
            main.post(() -> {
                requested = true;
                listen();
            });
        }

        @JavascriptInterface
        public void stop() {
            main.post(() -> {
                requested = false;
                halt();
            });
        }

        void onHostPause() {
            foreground = false;
            halt();
        }

        void dispose() {
            requested = false;
            foreground = false;
            halt();
            main.removeCallbacksAndMessages(null);
            web = null;
            sensors = null;
        }

        void onHostResume() {
            foreground = true;
            if (requested) listen();
        }

        private void listen() {
            if (!foreground || !requested || listening || web == null) return;
            sensors = (SensorManager) activity.getSystemService(SENSOR_SERVICE);
            if (sensors == null) return;
            Sensor sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (sensor == null) sensor = sensors.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
            if (sensor == null) return;
            listening = sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI, main);
        }

        private void halt() {
            if (sensors != null && listening) sensors.unregisterListener(this);
            listening = false;
            last = -999f;
        }

        @Override
        public void onSensorChanged(SensorEvent event) {
            if (web == null || event.values == null) return;
            float[] rotation = new float[9];
            float[] remapped = new float[9];
            float[] orientation = new float[3];
            SensorManager.getRotationMatrixFromVector(rotation, event.values);
            int x = SensorManager.AXIS_X;
            int y = SensorManager.AXIS_Y;
            int display = Surface.ROTATION_0;
            try {
                display = activity.getWindowManager().getDefaultDisplay().getRotation();
            } catch (RuntimeException ignored) {
                display = Surface.ROTATION_0;
            }
            if (display == Surface.ROTATION_90) {
                x = SensorManager.AXIS_Y;
                y = SensorManager.AXIS_MINUS_X;
            } else if (display == Surface.ROTATION_180) {
                x = SensorManager.AXIS_MINUS_X;
                y = SensorManager.AXIS_MINUS_Y;
            } else if (display == Surface.ROTATION_270) {
                x = SensorManager.AXIS_MINUS_Y;
                y = SensorManager.AXIS_X;
            }
            if (!SensorManager.remapCoordinateSystem(rotation, x, y, remapped)) return;
            SensorManager.getOrientation(remapped, orientation);
            float deg = (float) Math.toDegrees(orientation[0]);
            // Android azimuth is magnetic-north referenced. Convert to true north
            // with the geomagnetic model for the currently selected location.
            if (hasLocation) deg += declination;
            deg = ((deg % 360f) + 360f) % 360f;
            float delta = deg - last;
            if (delta > 180) delta -= 360;
            if (delta < -180) delta += 360;
            if (Math.abs(delta) < 0.6f) return;
            last = deg;
            String js = "window.__wxHeadingMeta&&window.__wxHeadingMeta(" +
                String.format(Locale.US, "%.2f", deg) + "," + accuracy + "," + hasLocation + ")";
            web.evaluateJavascript(js, null);
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {
            if (this.accuracy != accuracy) {
                this.accuracy = accuracy;
                // Publish calibration change even when the device is stationary.
                last = -999f;
            }
        }
    }
}
