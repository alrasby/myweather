package net.nabdhserv.myweather;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

public final class WidgetGalleryActivity extends AppCompatActivity {
    static final String DESIGN = "widget.gallery.design";
    static final String PICK = "widget.gallery.pick";

    @Override
    protected void attachBaseContext(android.content.Context base) {
        super.attachBaseContext(WidgetSettingsActivity.localizedContext(base));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        var root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundResource(R.drawable.widget_settings_sky);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            var safe = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return insets;
        });

        var header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(14), dp(4), dp(18), dp(4));
        var back = new Button(this);
        back.setText("‹");
        if (getResources().getConfiguration().getLayoutDirection() == View.LAYOUT_DIRECTION_RTL) {
            back.setScaleX(-1);
        }
        back.setContentDescription(getString(R.string.widget_studio_back));
        back.setOnClickListener(view -> finish());
        header.addView(back, new LinearLayout.LayoutParams(dp(48), dp(48)));
        var title = label(getString(R.string.widget_studio_gallery), 24, 0xFFF1F8FD);
        ViewCompat.setAccessibilityHeading(title, true);
        title.setPaddingRelative(dp(10), 0, 0, 0);
        header.addView(title);
        root.addView(header);

        var scroll = new ScrollView(this);
        scroll.setId(R.id.widgetGalleryScroll);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        var gallery = new LinearLayout(this);
        gallery.setOrientation(LinearLayout.VERTICAL);
        gallery.setGravity(Gravity.CENTER_HORIZONTAL);
        gallery.setPadding(dp(18), dp(8), dp(18), dp(18));
        scroll.addView(gallery);
        setContentView(root);

        boolean picking = getIntent().getBooleanExtra(PICK, false);
        String current = getIntent().getStringExtra(DESIGN);
        int widthDp = Math.min(420, Math.max(120,
            getResources().getConfiguration().screenWidthDp - 40));
        var defaults = WeatherWidget.readAppearance(WeatherWidget.prefs(this),
            AppWidgetManager.INVALID_APPWIDGET_ID);
        String[] names = getResources().getStringArray(R.array.widget_studio_designs);
        for (int index = 0; index < WidgetStudio.DESIGNS.length; index++) {
            String design = WidgetStudio.DESIGNS[index];
            int size = WidgetStudio.recommendedSize(design);
            var appearance = WidgetStudio.withDesign(defaults, design);
            int width = WidgetStudio.previewWidth(size);
            int height = WidgetStudio.previewHeight(size, appearance);
            float scale = Math.min(1f, (widthDp - 20) / (float) width);
            boolean selected = design.equals(current);

            var card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setGravity(Gravity.CENTER_HORIZONTAL);
            card.setPadding(dp(10), dp(10), dp(10), dp(10));
            card.setBackgroundResource(R.drawable.widget_settings_card);
            card.setForeground(getDrawable(android.R.drawable.list_selector_background));
            var params = new LinearLayout.LayoutParams(dp(size == 0 ? Math.min(widthDp, 212) : widthDp), -2);
            params.bottomMargin = dp(12);
            gallery.addView(card, params);

            var surface = new FrameLayout(this);
            surface.setClipChildren(false);
            surface.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            card.addView(surface, new LinearLayout.LayoutParams(-1, Math.round(dp(height) * scale)));
            var sample = WeatherWidget.widgetSurface(this, width, height, appearance)
                .apply(getApplicationContext(), surface);
            sample.setScaleX(scale);
            sample.setScaleY(scale);
            surface.addView(sample, new FrameLayout.LayoutParams(dp(width), dp(height), Gravity.CENTER));

            String sizeLabel = getString(switch (size) {
                case 0 -> R.string.widget_preview_compact;
                case 2 -> R.string.widget_preview_detailed;
                default -> R.string.widget_preview_wide;
            });
            var name = label((selected ? "✓  " : "") + names[index], 16, 0xFF142D40);
            name.setGravity(Gravity.CENTER);
            name.setPadding(0, dp(8), 0, 0);
            name.setTypeface(null, android.graphics.Typeface.BOLD);
            card.addView(name);
            String cells = switch (size) {
                case 0 -> "2 × 2";
                case 2 -> "4 × 3";
                default -> "4 × 1";
            };
            var dimensions = label(sizeLabel + " · " + cells, 13, 0xFF405B70);
            dimensions.setGravity(Gravity.CENTER);
            card.addView(dimensions);
            card.setFocusable(true);
            card.setSelected(selected);
            card.setOnClickListener(view -> {
                if (picking) {
                    setResult(RESULT_OK, new Intent().putExtra(DESIGN, design));
                    finish();
                } else {
                    startActivity(new Intent(this, WidgetSettingsActivity.class).putExtra(DESIGN, design));
                }
            });
        }
    }

    private TextView label(String text, int size, int color) {
        var label = new TextView(this);
        label.setText(text);
        label.setTextSize(size);
        label.setTextColor(color);
        return label;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
