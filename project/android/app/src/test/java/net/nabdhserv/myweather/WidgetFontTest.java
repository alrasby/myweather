package net.nabdhserv.myweather;

import android.content.SharedPreferences;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class WidgetFontTest {
    @Test
    public void fontChoicesAreIndependentAndKeepTheLegacyDefault() {
        Map<String, Integer> values = new HashMap<>();
        values.put(WeatherWidget.KEY_FONT, 110);
        SharedPreferences prefs = (SharedPreferences) Proxy.newProxyInstance(
            SharedPreferences.class.getClassLoader(), new Class<?>[]{SharedPreferences.class},
            (proxy, method, args) -> {
                if ("getInt".equals(method.getName())) {
                    return values.getOrDefault((String) args[0], (Integer) args[1]);
                }
                throw new UnsupportedOperationException(method.getName());
            });

        assertEquals(110, WeatherWidget.widgetFont(prefs, 42));
        assertEquals(110, WeatherWidget.widgetFont(prefs, 43));
        values.put(WeatherWidget.widgetFontKey(42), 120);
        assertEquals(120, WeatherWidget.widgetFont(prefs, 42));
        assertEquals(110, WeatherWidget.widgetFont(prefs, 43));
        values.put(WeatherWidget.widgetFontKey(43), 85);
        assertEquals(120, WeatherWidget.widgetFont(prefs, 42));
        assertEquals(85, WeatherWidget.widgetFont(prefs, 43));
        assertEquals(110, WeatherWidget.widgetFont(prefs, 44));
    }
}
