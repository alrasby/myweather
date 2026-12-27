package net.nabdhserv.myweather;

import android.content.Intent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.SeekBar;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

@RunWith(AndroidJUnit4.class)
public class WidgetResizeTest {
    @Test
    public void galleryKeepsSixFamiliesAndLegacyDesignsRemainAddressable() {
        assertArrayEquals(new String[]{"classic", "horizon", "timeline", "weekly", "detail", "dual"},
            WidgetStudio.GALLERY_DESIGNS);
        assertEquals(13, WidgetStudio.DESIGNS.length);
        assertTrue(java.util.Arrays.asList(WidgetStudio.DESIGNS)
            .containsAll(java.util.Arrays.asList(WidgetStudio.GALLERY_DESIGNS)));
    }

    @Test
    public void everyDesignReplacesRowsDuringResizeAndRefresh() {
        var instrumentation = InstrumentationRegistry.getInstrumentation();
        instrumentation.runOnMainSync(() -> {
            var context = instrumentation.getTargetContext();
            var preferences = WeatherWidget.prefs(context);
            String original = preferences.getString(WeatherWidget.KEY_JSON, null);
            preferences.edit().putString(WeatherWidget.KEY_JSON, forecast()).commit();
            try {
                checkDesigns(context);
            } finally {
                preferences.edit().putString(WeatherWidget.KEY_JSON, original).commit();
            }
        });
    }

    @Test
    public void glassPresetsAndGradientDirectionsChangeTheRenderedPixels() {
        var context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        var horizontal = WeatherWidget.glass(320, 86, 75, true, 1f, "midnight",
            50, 75, "horizontal", "rounded", context);
        var vertical = WeatherWidget.glass(320, 86, 75, true, 1f, "midnight",
            50, 75, "vertical", "rounded", context);
        var aurora = WeatherWidget.glass(320, 86, 75, true, 1f, "aurora",
            50, 75, "vertical", "rounded", context);
        assertNotEquals(horizontal.getPixel(270, 16), vertical.getPixel(270, 16));
        assertNotEquals(vertical.getPixel(270, 16), aurora.getPixel(270, 16));
        assertEquals("capsule", WeatherWidget.widgetShape("capsule", 164, 76));
        assertEquals("capsule", WeatherWidget.widgetShape("capsule", 320, 86));
        assertEquals("rounded", WeatherWidget.widgetShape("capsule", 164, 142));
        assertEquals("rounded", WeatherWidget.widgetShape("capsule", 320, 230));
    }

    @Test
    public void editorKeepsThemeGlassGradientAndSizeControlsInSync() {
        var context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        for (String design : new String[]{"horizon", "timeline"}) {
            var intent = new Intent(context, WidgetSettingsActivity.class)
                .putExtra(WidgetGalleryActivity.DESIGN, design);
            try (ActivityScenario<WidgetSettingsActivity> scenario = ActivityScenario.launch(intent)) {
                scenario.onActivity(activity -> {
                    View capsule = activity.findViewById(R.id.shapeCapsule);
                    assertEquals("timeline".equals(design) ? View.VISIBLE : View.GONE, capsule.getVisibility());
                    selectTint(activity, R.id.tintWhite);
                    assertTrue(activity.findViewById(R.id.light).isSelected());
                    select(activity, R.id.dark);
                    assertTintSelected(activity.findViewById(R.id.tintOcean));
                    selectTint(activity, R.id.tintAurora);
                    select(activity, R.id.gradientHorizontal);
                    select(activity, R.id.gradientVertical);
                    assertTrue(!activity.findViewById(R.id.gradientHorizontal).isSelected());
                    SeekBar opacity = activity.findViewById(R.id.alpha);
                    opacity.setProgress(50);
                    activity.findViewById(R.id.alphaPlus).performClick();
                    assertEquals(52, opacity.getProgress());
                    activity.findViewById(R.id.alphaMinus).performClick();
                    assertEquals(50, opacity.getProgress());
                });
            }
        }
    }

    private static void selectTint(WidgetSettingsActivity activity, int id) {
        View view = activity.findViewById(id);
        assertTrue(view.performClick());
        assertTintSelected(view);
    }

    private static void assertTintSelected(View view) {
        var drawable = view.getBackground().getConstantState().newDrawable().mutate();
        var bitmap = android.graphics.Bitmap.createBitmap(160, 80, android.graphics.Bitmap.Config.ARGB_8888);
        drawable.setBounds(0, 0, 160, 80);
        drawable.draw(new android.graphics.Canvas(bitmap));
        assertEquals(0xFFDEA73D, bitmap.getPixel(80, 2));
    }

    private static void select(WidgetSettingsActivity activity, int id) {
        View view = activity.findViewById(id);
        assertTrue(view.performClick());
        assertTrue(activity.getResources().getResourceEntryName(id), view.isSelected());
    }

    private static void checkDesigns(android.content.Context context) {
        var parent = new FrameLayout(context);
        int[][] sizes = {{320, 230}, {110, 40}, {164, 142}, {320, 86}, {420, 310}, {110, 40}};
        var defaults = new WeatherWidget.WidgetAppearance(false, false, false, 125, true,
            "midnight", 50, 75, 65, "", "auto", "rounded", "classic", "", "humidity");

        for (String design : WidgetStudio.DESIGNS) {
            var appearance = WidgetStudio.withDesign(defaults, design);
            View active = null;
            int layoutId = 0;
            for (int[] size : sizes) {
                RemoteViews update = WeatherWidget.widgetSurface(context, size[0], size[1], appearance);
                View clean = update.apply(context, parent);
                if (active == null || update.getLayoutId() != layoutId) {
                    active = update.apply(context, parent);
                    layoutId = update.getLayoutId();
                }
                for (int repeat = 0; repeat < 4; repeat++) update.reapply(context, active);

                ViewGroup expectedRows = clean.findViewById(R.id.studio_content);
                ViewGroup actualRows = active.findViewById(R.id.studio_content);
                if (expectedRows != null) {
                    assertTrue(design, actualRows.getChildCount() > 0);
                    assertEquals(design, expectedRows.getChildCount(), actualRows.getChildCount());
                }
                float density = context.getResources().getDisplayMetrics().density;
                active.measure(View.MeasureSpec.makeMeasureSpec(Math.round(size[0] * density), View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(Math.round(size[1] * density), View.MeasureSpec.EXACTLY));
                active.layout(0, 0, active.getMeasuredWidth(), active.getMeasuredHeight());
                if (actualRows != null) {
                    for (int i = 0; i < actualRows.getChildCount(); i++) {
                        assertTrue(design + " row " + i, actualRows.getChildAt(i).getHeight() > 0);
                    }
                }
            }
        }
    }

    private static String forecast() {
        try {
            var days = new JSONArray();
            var hours = new JSONArray();
            for (int i = 0; i < 7; i++) {
                days.put(new JSONObject().put("dateKey", "2099-01-0" + (i + 1))
                    .put("abbreviated", "Mon").put("date", String.valueOf(i + 1))
                    .put("high", "25°").put("low", "17°").put("min", 17).put("max", 25)
                    .put("icon", "sun").put("rain", "0%"));
                hours.put(new JSONObject().put("time", System.currentTimeMillis() + i * 3_600_000L)
                    .put("label", "08:00").put("temp", "20°").put("icon", "partly").put("rain", "0%"));
            }
            return new JSONObject().put("city", "Muscat").put("temp", "20°").put("icon", "sun")
                .put("timezone", "Asia/Muscat").put("hilo", "25° / 17°").put("condition", "Clear")
                .put("humidity", "51%").put("windLabel", "12 km/h").put("sunLabel", "06:40 / 17:25")
                .put("humidityValue", 51).put("forecast", days).put("hourly", hours).toString();
        } catch (JSONException e) {
            throw new AssertionError(e);
        }
    }
}
