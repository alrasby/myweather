package net.nabdhserv.myweather;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Verify the real system-bar state, not a browser imitation of Android icons. */
@RunWith(AndroidJUnit4.class)
public class StatusBarContrastTest {
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private WebView web;

    private String evaluate(String script) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        instrumentation.runOnMainSync(() -> web.evaluateJavascript(script, value -> {
            result.set(value); done.countDown();
        }));
        assertTrue("Status-bar JS callback timed out", done.await(5, TimeUnit.SECONDS));
        return result.get();
    }

    private void awaitScript(String script) throws Exception {
        long until = SystemClock.elapsedRealtime() + 15000;
        while (SystemClock.elapsedRealtime() < until) {
            if ("true".equals(evaluate(script))) return;
            SystemClock.sleep(100);
        }
        fail("Status-bar surface did not become ready: " + script);
    }

    @Test
    public void lightIconsStayVisibleOnEveryTab() throws Exception {
        Context context = instrumentation.getTargetContext();
        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        MainActivity activity = (MainActivity) instrumentation.startActivitySync(intent);
        try {
            instrumentation.runOnMainSync(() -> web = activity.getBridge().getWebView());
            awaitScript("document.querySelectorAll('.wx-bottom-nav button').length===3 && !!document.querySelector('.wx-status-scrim')");
            String mode = (activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES ? "dark" : "light";
            File dir = context.getExternalFilesDir("statusbar-qa");
            assertNotNull(dir);
            assertTrue(dir.isDirectory() || dir.mkdirs());
            for (int tab : new int[] {0, 2, 1}) {
                evaluate("setTimeout(()=>document.querySelectorAll('.wx-bottom-nav button')[" + tab + "].click(),0);true");
                String surface = tab == 0 ? ".wx-home" : tab == 2 ? ".wx-settings" : ".map-stage";
                // A zero CSS inset is valid only when Capacitor has already
                // reserved the real status area natively (older WebViews).
                awaitScript("!!document.querySelector('" + surface + "') && !!document.querySelector('.wx-status-scrim')");
                instrumentation.runOnMainSync(() -> {
                    assertFalse("Dark icons disappear on the dark sky surface",
                        WindowCompat.getInsetsController(activity.getWindow(), activity.getWindow().getDecorView()).isAppearanceLightStatusBars());
                    WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(activity.getWindow().getDecorView());
                    assertNotNull(insets);
                    assertTrue("Status bar must remain visible", insets.isVisible(WindowInsetsCompat.Type.statusBars()));
                });
                JSONArray box = new JSONArray(evaluate("(()=>{const e=document.querySelector('.wx-status-scrim'),r=e.getBoundingClientRect(),s=getComputedStyle(e);return [r.top,r.height,devicePixelRatio,s.backgroundColor,s.pointerEvents]})()"));
                assertEquals(0, box.getDouble(0), 0.1);
                assertEquals("rgb(12, 20, 36)", box.getString(3));
                assertEquals("none", box.getString(4));
                // Compare the painted CSS area and the actual native WebView
                // offset against the real Android status/cutout inset. Do not
                // assume all system WebView versions expose a nonzero CSS inset.
                int[] geometry = new int[2];
                AtomicReference<Integer> nativeColor = new AtomicReference<>(0);
                long deadline = SystemClock.elapsedRealtime() + 15000;
                do {
                    instrumentation.runOnMainSync(() -> {
                        View decor = activity.getWindow().getDecorView();
                        WindowInsetsCompat windowInsets = ViewCompat.getRootWindowInsets(decor);
                        assertNotNull(windowInsets);
                        geometry[0] = windowInsets.getInsets(WindowInsetsCompat.Type.statusBars()
                            | WindowInsetsCompat.Type.displayCutout()).top;
                        int[] location = new int[2];
                        web.getLocationOnScreen(location);
                        geometry[1] = location[1];
                        if (decor.getBackground() instanceof ColorDrawable) {
                            nativeColor.set(((ColorDrawable) decor.getBackground()).getColor());
                        }
                    });
                    box = new JSONArray(evaluate("(()=>{const e=document.querySelector('.wx-status-scrim'),r=e.getBoundingClientRect(),s=getComputedStyle(e);return [r.top,r.height,devicePixelRatio,s.backgroundColor,s.pointerEvents]})()"));
                    if (geometry[0] > 0 && Math.abs(geometry[1] + box.getDouble(1) * box.getDouble(2) - geometry[0]) <= 2.0) break;
                    SystemClock.sleep(100);
                } while (SystemClock.elapsedRealtime() < deadline);
                assertTrue("Native status/cutout inset must be measurable", geometry[0] > 0);
                assertEquals("Native plus CSS backdrop must cover exactly the status area",
                    geometry[0], geometry[1] + box.getDouble(1) * box.getDouble(2), 2.0);
                assertEquals(0, box.getDouble(0), 0.1);
                assertEquals("rgb(12, 20, 36)", box.getString(3));
                assertEquals("none", box.getString(4));
                if (geometry[1] > 2) {
                    assertEquals("Native path must reserve the complete status area", geometry[0], geometry[1], 2.0);
                    assertEquals("Native path must use the dark backdrop", Integer.valueOf(0xFF0C1424), nativeColor.get());
                    assertEquals("No double inset", 0, box.getDouble(1) * box.getDouble(2), 2.0);
                } else {
                    assertEquals("CSS path must cover the complete status area", geometry[0], box.getDouble(1) * box.getDouble(2), 2.0);
                }
                instrumentation.waitForIdleSync();
                SystemClock.sleep(500); // Let WebView commit the selected tab before capturing pixels.
                Bitmap image = instrumentation.getUiAutomation().takeScreenshot();
                assertNotNull(image);
                try (FileOutputStream file = new FileOutputStream(new File(dir, mode + "-tab" + tab + ".png"))) {
                    assertTrue(image.compress(Bitmap.CompressFormat.PNG, 100, file));
                    // Sample the central status background, away from the usual
                    // clock and signal icons, to verify actual rendered contrast.
                    int darkSamples = 0;
                    for (int percent : new int[] {35, 42, 50, 58, 65}) {
                        int pixel = image.getPixel(image.getWidth() * percent / 100, Math.min(image.getHeight() - 1, geometry[0] / 2));
                        if (Math.abs(Color.red(pixel) - 12) <= 8
                                && Math.abs(Color.green(pixel) - 20) <= 8
                                && Math.abs(Color.blue(pixel) - 36) <= 8) darkSamples++;
                    }
                    assertTrue("The actual status bar must have a dark painted backdrop: " + darkSamples, darkSamples >= 3);
                } finally { image.recycle(); }
            }
        } finally { instrumentation.runOnMainSync(activity::finish); }
    }
}
