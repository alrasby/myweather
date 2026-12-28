package net.nabdhserv.myweather;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.TimeZone;
import java.util.Locale;
import org.json.JSONObject;

/** Refreshes the existing widget location without requesting background GPS. */
public final class WidgetTemperatureJob extends JobService {
    private static final int JOB_ID = 3501;
    private static final String READING = "background_temperature";
    private static final String INTERVAL = "temperature_interval_minutes";
    private static final String WIFI_ONLY = "temperature_wifi_only";
    private volatile JobParameters running;

    static void configure(Context context, int minutes, boolean wifiOnly) {
        WeatherWidget.prefs(context).edit().putInt(INTERVAL, minutes)
            .putBoolean(WIFI_ONLY, wifiOnly).apply();
        schedule(context);
    }

    static void schedule(Context context) {
        SharedPreferences prefs = WeatherWidget.prefs(context);
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        int minutes = prefs.getInt(INTERVAL, 0);
        if (minutes <= 0 || (WeatherWidget.widgetIds(context).length == 0 && QiblaWidget.ids(context).length == 0)) {
            scheduler.cancel(JOB_ID);
            return;
        }
        long interval = Math.max(minutes, 15) * 60_000L;
        int network = prefs.getBoolean(WIFI_ONLY, false)
            ? JobInfo.NETWORK_TYPE_UNMETERED : JobInfo.NETWORK_TYPE_ANY;
        JobInfo pending = scheduler.getPendingJob(JOB_ID);
        if (pending == null || pending.getIntervalMillis() != interval
                || pending.getNetworkType() != network) {
            scheduler.schedule(new JobInfo.Builder(JOB_ID,
                    new ComponentName(context, WidgetTemperatureJob.class))
                .setRequiredNetworkType(network).setPeriodic(interval).build());
        }
    }

    static void cancel(Context context) {
        context.getSystemService(JobScheduler.class).cancel(JOB_ID);
    }

    @Override public boolean onStartJob(JobParameters params) {
        running = params;
        new Thread(() -> {
            try {
                refresh(params);
            } finally {
                new android.os.Handler(getMainLooper()).post(() -> {
                    if (running == params) {
                        running = null;
                        jobFinished(params, false);
                    }
                });
            }
        }, "widget-temperature").start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (running == params) running = null;
        return false;
    }

    private void refresh(JobParameters params) {
        SharedPreferences prefs = WeatherWidget.prefs(this);
        var cities = selectedCities(prefs);
        cities.sort(java.util.Comparator.comparingLong(item -> effective(prefs, item).optLong("updatedAt")));
        for (JSONObject city : cities.subList(0, Math.min(3, cities.size()))) {
            if (running != params) break;
            try { refreshCity(params, prefs, city); }
            catch (Exception ignored) { /* Another widget's city can still be refreshed. */ }
        }
    }

    private void refreshCity(JobParameters params, SharedPreferences prefs, JSONObject city) throws Exception {
        double lat = city.optDouble("lat"), lon = city.optDouble("lon");
        String id = city.optString("locationId");
        if (id.isEmpty() || !Double.isFinite(lat) || Math.abs(lat) > 90
                || !Double.isFinite(lon) || Math.abs(lon) > 180) return;
        long now = System.currentTimeMillis();
        if (now - effective(prefs, city).optLong("updatedAt") < 14 * 60_000L) return;
        URL url = new URL(String.format(Locale.ROOT,
            "https://api.open-meteo.com/v1/forecast?latitude=%.6f&longitude=%.6f&current=temperature_2m&models=best_match&cell_selection=land&timezone=GMT",
            lat, lon));
        HttpURLConnection request = (HttpURLConnection) url.openConnection();
        request.setConnectTimeout(7000);
        request.setReadTimeout(7000);
        request.setInstanceFollowRedirects(false);
        try {
            if (request.getResponseCode() != 200) return;
            try (InputStream input = request.getInputStream()) {
                byte[] bytes = new byte[8193];
                int length = 0;
                while (length < bytes.length) {
                    int count = input.read(bytes, length, bytes.length - length);
                    if (count < 0) break;
                    length += count;
                }
                if (length == bytes.length) return;
                JSONObject current = new JSONObject(new String(bytes, 0, length, StandardCharsets.UTF_8))
                    .getJSONObject("current");
                double celsius = current.optDouble("temperature_2m");
                SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.ROOT);
                format.setTimeZone(TimeZone.getTimeZone("UTC"));
                format.setLenient(false);
                long observedAt = format.parse(current.getString("time")).getTime();
                long updatedAt = System.currentTimeMillis();
                if (running != params || !Double.isFinite(celsius) || celsius < -100 || celsius > 70
                        || observedAt > updatedAt + 15 * 60_000L
                        || observedAt < updatedAt - 3 * 3600_000L) return;
                new android.os.Handler(getMainLooper()).post(() -> {
                    if (running != params) return;
                    storeReading(prefs, id, lat, lon, celsius, observedAt, updatedAt);
                });
            }
        } finally {
            request.disconnect();
        }
    }

    private void storeReading(SharedPreferences prefs, String id, double lat, double lon,
                              double celsius, long observedAt, long updatedAt) {
        try {
            JSONObject reading = new JSONObject().put("locationId", id).put("lat", lat).put("lon", lon)
                .put("celsius", celsius).put("observedAt", observedAt).put("updatedAt", updatedAt);
            JSONObject latest = selectedCities(prefs).stream().filter(city -> matches(reading, city)).findFirst().orElse(null);
            if (latest == null || !newer(reading, effective(prefs, latest))) return;
            JSONObject readings = allReadings(prefs);
            readings.remove(id);
            if (readings.length() >= 24) readings.remove(readings.keys().next());
            readings.put(id, reading);
            prefs.edit().putString(READING, reading.toString())
                .putString(READING + "_by_city", readings.toString()).apply();
            WeatherWidget.updateAll(this);
        } catch (org.json.JSONException ignored) { }
    }

    private java.util.List<JSONObject> selectedCities(SharedPreferences prefs) {
        JSONObject payload = WeatherWidget.readPayload(prefs);
        var unique = new java.util.LinkedHashMap<String, JSONObject>();
        for (int widgetId : WeatherWidget.widgetIds(this)) {
            String selected = WeatherWidget.readAppearance(prefs, widgetId).city();
            if ("@here".equals(selected) && payload.optJSONObject("here") == null) continue;
            JSONObject city = WeatherWidget.pickCity(payload, selected);
            if (!city.optString("locationId").isEmpty()) unique.putIfAbsent(city.optString("locationId"), city);
        }
        for (int id : QiblaWidget.ids(this)) {
            JSONObject city = QiblaWidget.cityFor(payload, QiblaWidget.options(this, id));
            String locationId = city.optString("locationId");
            if (!locationId.isEmpty()) unique.putIfAbsent(locationId, city);
        }
        return new java.util.ArrayList<>(unique.values());
    }

    private static JSONObject allReadings(SharedPreferences prefs) {
        try { return new JSONObject(prefs.getString(READING + "_by_city", "{}")); }
        catch (org.json.JSONException ignored) { return new JSONObject(); }
    }

    static String readingJson(SharedPreferences prefs) {
        return prefs.getString(READING, "{}");
    }

    static String readingJsonFor(SharedPreferences prefs, String locationId) {
        JSONObject reading = allReadings(prefs).optJSONObject(locationId);
        return reading == null ? readingJson(prefs) : reading.toString();
    }

    static JSONObject effective(SharedPreferences prefs, JSONObject city) {
        try {
            JSONObject reading = allReadings(prefs).optJSONObject(city.optString("locationId"));
            if (reading == null) reading = new JSONObject(readingJson(prefs));
            if (matches(reading, city) && newer(reading, city)) return reading;
        } catch (org.json.JSONException ignored) { }
        return city;
    }

    private static boolean matches(JSONObject a, JSONObject b) {
        return !a.optString("locationId").isEmpty() && a.optString("locationId").equals(b.optString("locationId"))
            && a.optDouble("lat") == b.optDouble("lat") && a.optDouble("lon") == b.optDouble("lon");
    }

    private static boolean newer(JSONObject a, JSONObject b) {
        long aTime = a.optLong("observedAt"), bTime = b.optLong("observedAt");
        return aTime > bTime || (aTime == bTime && a.optLong("updatedAt") > b.optLong("updatedAt"));
    }

    static String temperature(JSONObject reading, JSONObject city, String unit, String tag) {
        if (reading == city) return city.optString("temp", "--°");
        double celsius = reading.optDouble("celsius");
        return java.text.NumberFormat.getIntegerInstance(Locale.forLanguageTag(tag))
            .format(Math.round("f".equals(unit) ? celsius * 9 / 5 + 32 : celsius)) + "°";
    }
}
