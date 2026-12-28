package net.nabdhserv.myweather;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;
import java.util.ArrayList;

/** Opens only from the explicit Live widget action when a runtime permission is needed. */
public final class QiblaLivePermissionActivity extends Activity {
    private boolean prepareStart;
    @Override protected void attachBaseContext(android.content.Context base) {
        super.attachBaseContext(WidgetSettingsActivity.localizedContext(base));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) return;
        var missing = new ArrayList<String>();
        if (!QiblaLiveService.hasLocation(this)) {
            missing.add(Manifest.permission.ACCESS_FINE_LOCATION);
            missing.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) missing.add(Manifest.permission.POST_NOTIFICATIONS);
        if (missing.isEmpty()) prepareStart = true;
        else requestPermissions(missing.toArray(new String[0]), 10);
    }

    @Override protected void onPostResume() {
        super.onPostResume();
        if (!prepareStart) return;
        prepareStart = false;
        getWindow().getDecorView().post(this::startOrExplain);
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == 10) startOrExplain();
    }

    private void startOrExplain() {
        if (QiblaLiveService.canStart(this)) {
            try { startForegroundService(QiblaLiveService.intent(this, getIntent().getIntExtra(QiblaLiveService.WIDGET_ID, -1))); }
            catch (IllegalStateException | SecurityException error) {
                android.util.Log.w("QiblaLive", "Unable to request foreground navigation", error);
                Toast.makeText(this, R.string.widget_qibla_live_unavailable, Toast.LENGTH_SHORT).show();
            }
        } else {
            Toast.makeText(this, R.string.widget_qibla_live_permissions, Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
