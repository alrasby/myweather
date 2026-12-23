package net.nabdhserv.myweather;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

public class WidgetGalleryTest {
    @Test
    public void recommendedShapesUseDistinctPreviewProportionsAndProviders() {
        var defaults = new WeatherWidget.WidgetAppearance(false, true, true, 115, true,
            "midnight", 30, 72, 65, "muscat", "vertical", "soft", "classic", "london", "uv");

        int compact = WidgetStudio.recommendedSize("ring");
        int wide = WidgetStudio.recommendedSize("timeline");
        int detail = WidgetStudio.recommendedSize("calendar");
        assertEquals(WeatherWidget.Compact.class, WeatherWidget.providerForPreview(compact));
        assertEquals(WeatherWidget.Wide.class, WeatherWidget.providerForPreview(wide));
        assertEquals(WeatherWidget.Detailed.class, WeatherWidget.providerForPreview(detail));
        assertTrue(WidgetStudio.previewWidth(compact) < WidgetStudio.previewWidth(wide));
        assertTrue(WidgetStudio.previewHeight(wide, defaults) < WidgetStudio.previewHeight(compact, defaults));
        assertTrue(WidgetStudio.previewHeight(compact, defaults) < WidgetStudio.previewHeight(detail, defaults));
        assertEquals(defaults, WidgetStudio.withDesign(WidgetStudio.withDesign(defaults, "dual"), "classic"));
    }
}
