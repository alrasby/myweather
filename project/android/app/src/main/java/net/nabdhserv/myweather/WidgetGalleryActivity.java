package net.nabdhserv.myweather;

import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageButton;
import android.widget.ImageView;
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

    @Override
    protected void attachBaseContext(android.content.Context base) {
        super.attachBaseContext(WidgetSettingsActivity.localizedContext(base));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        var root = new LinearLayout(this);
        root.setLayoutDirection(getResources().getConfiguration().getLayoutDirection());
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
        var back = new ImageButton(this);
        back.setBackgroundResource(R.drawable.widget_done);
        back.setImageResource(R.drawable.ic_widget_back);
        back.setScaleType(ImageView.ScaleType.CENTER);
        back.setContentDescription(getString(R.string.widget_studio_back));
        back.setOnClickListener(view -> finish());
        header.addView(back, new LinearLayout.LayoutParams(dp(48), dp(48)));
        var title = label(getString(R.string.widget_studio_gallery), 24, 0xFFF1F8FD);
        ViewCompat.setAccessibilityHeading(title, true);
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        title.setPaddingRelative(dp(12), 0, 0, 0);
        header.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        root.addView(header);

        var scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setId(R.id.widgetGalleryScroll);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        var gallery = new LinearLayout(this);
        gallery.setOrientation(LinearLayout.VERTICAL);
        gallery.setGravity(Gravity.CENTER_HORIZONTAL);
        gallery.setPadding(dp(18), dp(8), dp(18), dp(18));
        scroll.addView(gallery);
        setContentView(root);

        int widthDp = Math.min(420, Math.max(120,
            getResources().getConfiguration().screenWidthDp - 40));
        int previewInset = 8;
        int previewWidth = widthDp - 20 - 2 * previewInset;
        var defaults = WeatherWidget.readAppearance(WeatherWidget.prefs(this),
            AppWidgetManager.INVALID_APPWIDGET_ID);
        for (String design : WidgetStudio.GALLERY_DESIGNS) {
            int size = WidgetStudio.recommendedSize(design);
            var appearance = WidgetStudio.withDesign(defaults, design);
            int width = WidgetStudio.previewWidth(size);
            int height = WidgetStudio.previewHeight(size, appearance);
            float scale = Math.min(1f, previewWidth / (float) width);

            var card = galleryCard(gallery, widthDp);
            String cells = "dual".equals(design) ? "1 × 1 – 1 × 4" : switch (size) {
                case 0 -> "2 × 2";
                case 2 -> "4 × 3";
                default -> "4 × 1";
            };
            addCardHeading(card, WidgetStudio.designTitle(this, design), cells);

            var surface = new FrameLayout(this);
            surface.setClipChildren(false);
            showPreviewBackdrop(surface, appearance);
            surface.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            card.addView(surface, new LinearLayout.LayoutParams(-1, Math.round(dp(height) * scale) + dp(2 * previewInset)));
            var sample = WeatherWidget.widgetSurface(this, width, height, appearance)
                .apply(getApplicationContext(), surface);
            sample.setScaleX(scale);
            sample.setScaleY(scale);
            surface.addView(sample, new FrameLayout.LayoutParams(dp(width), dp(height), Gravity.CENTER));

            card.setFocusable(true);
            card.setOnClickListener(view -> startActivity(
                new Intent(this, WidgetSettingsActivity.class).putExtra(DESIGN, design)));
        }
        int compassSize = Math.min(188, previewWidth);
        var compass = galleryCard(gallery, widthDp);
        addCardHeading(compass, getString(R.string.widget_qibla_title), "2 × 2");
        var qiblaPreview = new FrameLayout(this);
        qiblaPreview.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        var qiblaOptions = QiblaWidget.options(this, AppWidgetManager.INVALID_APPWIDGET_ID);
        showPreviewBackdrop(qiblaPreview, qiblaOptions.glassAppearance());
        compass.addView(qiblaPreview,
            new LinearLayout.LayoutParams(-1, dp(compassSize + 2 * previewInset)));
        qiblaPreview.addView(QiblaWidget.surface(this, AppWidgetManager.INVALID_APPWIDGET_ID, compassSize, compassSize, qiblaOptions)
            .apply(getApplicationContext(), qiblaPreview),
            new FrameLayout.LayoutParams(dp(compassSize), dp(compassSize), Gravity.CENTER));
        compass.setFocusable(true);
        compass.setOnClickListener(view -> startActivity(new Intent(this, QiblaWidgetSettingsActivity.class)));
        int index = 0;
        for (int id : QiblaWidget.ids(this)) {
            var edit = label(getString(R.string.widget_qibla_edit_installed, ++index), 14, 0xFFF1F8FD);
            edit.setGravity(Gravity.CENTER);
            edit.setMinHeight(dp(48));
            edit.setFocusable(true);
            edit.setBackgroundResource(R.drawable.widget_done);
            edit.setForeground(getDrawable(R.drawable.widget_gallery_press));
            var actionParams = new LinearLayout.LayoutParams(-1, -2);
            actionParams.topMargin = dp(8);
            compass.addView(edit, actionParams);
            edit.setOnClickListener(view -> startActivity(new Intent(this, QiblaWidgetSettingsActivity.class)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)));
        }
    }

    private LinearLayout galleryCard(LinearLayout gallery, int widthDp) {
        var card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(10), dp(10), dp(10), dp(10));
        card.setBackgroundResource(R.drawable.widget_gallery_card);
        card.setForeground(getDrawable(R.drawable.widget_gallery_press));
        var params = new LinearLayout.LayoutParams(dp(widthDp), -2);
        params.bottomMargin = dp(12);
        gallery.addView(card, params);
        return card;
    }

    private void addCardHeading(LinearLayout card, String title, String cells) {
        var heading = new LinearLayout(this);
        heading.setGravity(Gravity.CENTER_VERTICAL);
        heading.setPaddingRelative(dp(4), dp(2), dp(4), dp(10));
        var name = label(title, 17, 0xFFF1F8FD);
        name.setTypeface(null, android.graphics.Typeface.BOLD);
        heading.addView(name, new LinearLayout.LayoutParams(0, -2, 1f));
        var dimensions = label(cells, 12, 0xFFBDD3E3);
        dimensions.setTextDirection(View.TEXT_DIRECTION_LTR);
        dimensions.setPaddingRelative(dp(8), 0, 0, 0);
        heading.addView(dimensions);
        card.addView(heading, new LinearLayout.LayoutParams(-1, -2));
    }

    static void showPreviewBackdrop(View view, WeatherWidget.WidgetAppearance appearance) {
        var context = view.getContext();
        String tint = WidgetStudio.effectiveTint(context, appearance);
        boolean dark = WeatherWidget.isDarkGlass(context, tint, appearance.dark());
        view.setBackgroundResource(dark ? R.drawable.widget_preview_night : R.drawable.widget_preview_day);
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
