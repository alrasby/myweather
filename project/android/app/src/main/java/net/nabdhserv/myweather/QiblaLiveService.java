package net.nabdhserv.myweather;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Surface;
import android.view.WindowManager;
import android.widget.Toast;

/** A user-started navigation session, scoped to one widget and bounded to one minute. */
public final class QiblaLiveService extends Service implements SensorEventListener, LocationListener {
    static final String WIDGET_ID = "qiblaLiveWidget";
    static final String STOP = "net.nabdhserv.myweather.QIBLA_LIVE_STOP";
    private static final String CHANNEL = "qibla_live";
    private static final int NOTIFICATION = 15010;
    private static final long SESSION_MS = 60_000;
    record Reading(int widgetId, Location location, double bearing, double heading, boolean lowAccuracy) {
        boolean aligned() {
            double offset = relative(bearing, heading);
            return location != null && !lowAccuracy && Math.min(offset, 360 - offset) <= 5;
        }
    }
    private static Reading reading;
    static Reading current(int id) {
        Reading current = reading;
        return current != null && current.widgetId() == id ? current : null;
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final float[] acceleration = new float[3];
    private final float[] magnetic = new float[3];
    private boolean hasAcceleration;
    private boolean hasMagnetic;
    private final float[] rotation = new float[9];
    private final float[] remapped = new float[9];
    private final float[] orientation = new float[3];
    private final Runnable finish = this::stopSelf;
    private final BroadcastReceiver screenOff = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { stopSelf(); }
    };
    private SensorManager sensors;
    private LocationManager locations;
    private Location fix;
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;
    private int accuracy = SensorManager.SENSOR_STATUS_UNRELIABLE;
    private long lastPaint;
    private float declination;
    private boolean screenReceiverRegistered;
    private boolean started;

    static Intent intent(Context context, int id) {
        return new Intent(context, QiblaLiveService.class).putExtra(WIDGET_ID, id);
    }

    static boolean hasLocation(Context context) {
        return context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean canStart(Context context) {
        return hasLocation(context) && context.getSystemService(NotificationManager.class).areNotificationsEnabled()
            && (Build.VERSION.SDK_INT < 33
            || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
    }

    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(WidgetSettingsActivity.localizedContext(base));
    }

    @Override public IBinder onBind(Intent ignored) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || STOP.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        int id = intent.getIntExtra(WIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (!canStart(this) || !QiblaWidget.options(this, id).live() || java.util.Arrays.stream(QiblaWidget.ids(this)).noneMatch(value -> value == id)) {
            android.util.Log.w("QiblaLive", "Widget or permissions unavailable for session");
            stopSelf();
            return START_NOT_STICKY;
        }
        if (started && id == widgetId) return START_NOT_STICKY;
        int prior = widgetId;
        widgetId = id;
        try {
            startForeground(NOTIFICATION, notification());
            if (!started) {
                started = true;
                startInputs();
            }
        } catch (IllegalStateException | SecurityException error) {
            android.util.Log.w("QiblaLive", "Unable to start foreground navigation", error);
            Toast.makeText(this, R.string.widget_qibla_live_unavailable, Toast.LENGTH_SHORT).show();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!started || sensors == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        reading = new Reading(id, fix, bearing(), Double.NaN, false);
        QiblaWidget.updateOne(this, prior);
        QiblaWidget.updateOne(this, id);
        main.removeCallbacks(finish);
        main.postDelayed(finish, SESSION_MS);
        return START_NOT_STICKY;
    }

    private Notification notification() {
        var manager = getSystemService(NotificationManager.class);
        var channel = new NotificationChannel(CHANNEL, getString(R.string.widget_qibla_title), NotificationManager.IMPORTANCE_LOW);
        manager.createNotificationChannel(channel);
        var stop = PendingIntent.getService(this, 1, intent(this, widgetId).setAction(STOP),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        var open = PendingIntent.getActivity(this, 2, QiblaWidget.openIntent(this),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_widget_qibla)
            .setContentTitle(getString(R.string.widget_qibla_live))
            .setContentText(getString(R.string.widget_qibla_live_notification))
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
            .addAction(new Notification.Action.Builder(null, getString(R.string.widget_qibla_live_stop), stop).build()).build();
    }

    private void startInputs() {
        sensors = getSystemService(SensorManager.class);
        Sensor sensor = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if (sensor == null && sensors != null) sensor = sensors.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
        boolean listening = sensor != null && sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI);
        if (!listening && sensors != null) {
            Sensor accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            Sensor magnetometer = sensors.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
            if (accelerometer != null && magnetometer != null) {
                listening = sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_UI)
                    && sensors.registerListener(this, magnetometer, SensorManager.SENSOR_DELAY_UI);
            }
        }
        if (!listening) {
            if (sensors != null) sensors.unregisterListener(this);
            sensors = null;
            android.util.Log.w("QiblaLive", "No supported direction sensor");
            Toast.makeText(this, R.string.widget_qibla_live_unavailable, Toast.LENGTH_SHORT).show();
            return;
        }
        var filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenOff, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(screenOff, filter);
        screenReceiverRegistered = true;
        locations = getSystemService(LocationManager.class);
        if (locations == null) return;
        for (String provider : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
            if (!locations.isProviderEnabled(provider)) continue;
            try {
                Location cached = locations.getLastKnownLocation(provider);
                if (cached != null && cached.getElapsedRealtimeNanos() > 0
                    && SystemClock.elapsedRealtimeNanos() - cached.getElapsedRealtimeNanos() < 120_000_000_000L) accept(cached);
                locations.requestLocationUpdates(provider, 1_000L, 0, this, getMainLooper());
            } catch (IllegalArgumentException | SecurityException ignored) { /* A second provider may be available. */ }
        }
    }

    private void accept(Location location) {
        if (fix != null && location.getAccuracy() >= fix.getAccuracy()) return;
        fix = location;
        declination = new GeomagneticField((float) fix.getLatitude(), (float) fix.getLongitude(),
            (float) fix.getAltitude(), System.currentTimeMillis()).getDeclination();
    }

    @Override public void onLocationChanged(Location location) {
        accept(location);
        if (fix != null && fix.hasAccuracy() && fix.getAccuracy() <= 100) locations.removeUpdates(this);
    }

    @Override public void onProviderEnabled(String provider) { }
    @Override public void onProviderDisabled(String provider) { }
    @Override public void onStatusChanged(String provider, int status, android.os.Bundle extras) { }

    private double bearing() {
        return fix == null ? Double.NaN : QiblaWidget.bearing(fix.getLatitude(), fix.getLongitude());
    }

    static double relative(double bearing, double heading) {
        return ((bearing - heading) % 360 + 360) % 360;
    }

    @Override public void onSensorChanged(SensorEvent event) {
        int type = event.sensor.getType();
        if (type == Sensor.TYPE_ACCELEROMETER) {
            System.arraycopy(event.values, 0, acceleration, 0, 3);
            hasAcceleration = true;
        } else if (type == Sensor.TYPE_MAGNETIC_FIELD) {
            System.arraycopy(event.values, 0, magnetic, 0, 3);
            hasMagnetic = true;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - lastPaint < 250 || current(widgetId) == null) return;
        lastPaint = now;
        boolean low = accuracy < SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM;
        double heading = Double.NaN;
        if (!low && fix != null) {
            if (type == Sensor.TYPE_ACCELEROMETER || type == Sensor.TYPE_MAGNETIC_FIELD) {
                if (!hasAcceleration || !hasMagnetic || !SensorManager.getRotationMatrix(rotation, null, acceleration, magnetic)) return;
            } else {
                SensorManager.getRotationMatrixFromVector(rotation, event.values);
            }
            int display = getSystemService(WindowManager.class).getDefaultDisplay().getRotation();
            int x = switch (display) {
                case Surface.ROTATION_90 -> SensorManager.AXIS_Y;
                case Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X;
                case Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y;
                default -> SensorManager.AXIS_X;
            };
            int y = switch (display) {
                case Surface.ROTATION_90 -> SensorManager.AXIS_MINUS_X;
                case Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_Y;
                case Surface.ROTATION_270 -> SensorManager.AXIS_X;
                default -> SensorManager.AXIS_Y;
            };
            if (SensorManager.remapCoordinateSystem(rotation, x, y, remapped)) {
                SensorManager.getOrientation(remapped, orientation);
                heading = relative(Math.toDegrees(orientation[0]) + declination, 0);
            }
        }
        var previous = current(widgetId);
        var next = new Reading(widgetId, fix, bearing(), heading, low);
        if (previous != null && previous.location() == fix && previous.lowAccuracy() == low
            && previous.aligned() == next.aligned()
            && ((!Double.isFinite(heading) && !Double.isFinite(previous.heading()))
                || Math.abs(relative(heading - previous.heading() + 180, 0) - 180) < 1)) return;
        reading = next;
        QiblaWidget.updateOne(this, widgetId);
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {
        if (sensor.getType() != Sensor.TYPE_ACCELEROMETER) this.accuracy = accuracy;
    }

    @Override public void onDestroy() {
        main.removeCallbacks(finish);
        if (sensors != null) sensors.unregisterListener(this);
        if (locations != null) locations.removeUpdates(this);
        if (screenReceiverRegistered) unregisterReceiver(screenOff);
        reading = null;
        QiblaWidget.updateOne(this, widgetId);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
