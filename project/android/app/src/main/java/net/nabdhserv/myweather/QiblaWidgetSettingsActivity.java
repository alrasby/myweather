package net.nabdhserv.myweather;

/** Keeps the launcher configuration component stable across upgrades. */
public final class QiblaWidgetSettingsActivity extends WidgetSettingsActivity {
    @Override protected boolean isQibla() { return true; }
}
