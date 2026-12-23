import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const widgetLayouts = [
 "widget_2x1.xml", "widget_2x2.xml", "widget_2x2_clock.xml",
 "widget_4x1.xml", "widget_4x1_clock.xml",
 "widget_4x2.xml", "widget_4x2_clock.xml",
];
const read = (path) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("all widget variants allow wallpaper through the generated glass bitmap", () => {
 for (const name of widgetLayouts) {
  const xml=read("project/android/app/src/main/res/layout/"+name);
  assert.ok(xml.includes('android:background="@android:color/transparent"'), name);
  assert.ok(!xml.includes('android:background="@drawable/widget_glass_bg"'), name);
  assert.match(xml, /android:id="@\+id\/bg"/, name);
 }
});
test("color selection is independent from background alpha and exposed in configuration", () => {
 const java=read("project/android/app/src/main/java/net/nabdhserv/myweather/WeatherWidget.java");
 const config=read("project/android/app/src/main/java/net/nabdhserv/myweather/WidgetSettingsActivity.java");
 const xml=read("project/android/app/src/main/res/layout/activity_widget_settings.xml");
 assert.ok(java.includes('case "blue"'));
 assert.ok(java.includes('KEY_TONE'));
 assert.ok(java.includes('KEY_STRENGTH'));
 assert.ok(!java.includes('Math.max(a, 188)'));
 assert.ok(config.includes('tone = initial.tone()'));
 assert.ok(config.includes('strength = initial.strength()'));
 for(const id of ["tintBlue","tone","strength","widgetPreview"]) assert.ok(xml.includes('@+id/'+id), id);
});
test("mobile map no longer expands raster to 257px or adds bleed class", () => {
 const css=read("project/src/styles.css");
 const map=read("project/src/components/weather/MapScreen.tsx");
 assert.doesNotMatch(css, /width:\s*257px\s*!important/);
 assert.ok(!map.includes('el.classList.add("wx-android-raster-bleed")'));
});

test("widget offers automatic OS palette and readable monochrome glass presets", () => {
 const java = read("project/android/app/src/main/java/net/nabdhserv/myweather/WeatherWidget.java");
 const config = read("project/android/app/src/main/java/net/nabdhserv/myweather/WidgetSettingsActivity.java");
 const xml = read("project/android/app/src/main/res/layout/activity_widget_settings.xml");
 const manifest = read("project/android/app/src/main/AndroidManifest.xml");
 assert.ok(java.includes('"white".equals(choice)'), "white preset");
 assert.ok(java.includes('"black".equals(choice)'), "black preset");
 assert.ok(java.includes('system_neutral1_'), "wallpaper-adaptive TEXT palette");
 assert.ok(java.includes('widgetTextColor(context, tint, dark)'));
 assert.match(java, /if \(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.S\) return ocean;/);
 assert.ok(java.includes("android.R.color.system_accent1_"), "adaptive glass follows the OS accent");
 const glyph = read("project/android/app/src/main/java/net/nabdhserv/myweather/WeatherGlyphs.java");
 assert.ok(glyph.includes('"#2799E0"'), "weather icons remain colored by conditions");
 assert.ok(java.includes('Intent.ACTION_WALLPAPER_CHANGED'), "update when wallpaper changes");
 assert.ok(manifest.includes('android.intent.action.WALLPAPER_CHANGED'));
 for (const id of ["tintAdaptive", "tintWhite", "tintBlack"]) {
   assert.ok(xml.includes("@+id/" + id), id);
   assert.ok(config.includes("R.id." + id), id);
 }
});
test("public map omits the information icon but preserves hidden diagnostics", () => {
 const map = read("project/src/components/weather/MapScreen.tsx");
 assert.ok(!map.includes('className="text-lg font-semibold">ⓘ'), "no visible diagnostic icon");
 assert.ok(map.includes('rainTapRef.current'), "keep private triple-tap diagnostics");
});


test("widget settings previews render actual widget variants without exposing update time", () => {
 const base = "project/android/app/src/main/java/net/nabdhserv/myweather/";
 const config = read(base + "WidgetSettingsActivity.java");
 const widget = read(base + "WeatherWidget.java");
 assert.match(config, /WeatherWidget\.widgetSurface\(this, width, height, appearance\)/);
 assert.match(config, /\.apply\(getApplicationContext\(\), preview\)/);
 for (const size of ["Compact", "Wide", "Detailed"]) assert.ok(config.includes("R.id.preview" + size));
 assert.match(widget, /setTextViewText\(R.id.city, name\)/);
 assert.doesNotMatch(widget, /WidgetTemperatureJob\.timeLabel\(/);
});

test("pinning snapshots the draft into the new launcher widget only", () => {
 const base = "project/android/app/src/main/java/net/nabdhserv/myweather/";
 const config = read(base + "WidgetSettingsActivity.java");
 const widget = read(base + "WeatherWidget.java");
 const pin = read(base + "WidgetPinReceiver.java");
 assert.match(config, /requestPinAppWidget\(provider, extras, callback\)/);
 assert.match(config, /providerForPreview\(previewSize\)/);
 assert.match(pin, /EXTRA_APPWIDGET_ID/);
 assert.match(pin, /saveAppearance\(context, id, appearance\)/);
 assert.match(widget, /readAppearance\(prefs\(context\), id\)/);
 for (const size of ["compact", "wide", "detailed"]) {
  assert.match(read("project/android/app/src/main/res/xml/weather_widget_" + size + ".xml"), /targetCellWidth/);
 }
 const panel = read("project/android/app/src/main/res/layout/activity_widget_settings.xml");
 for (const slider of ["alpha", "tone", "strength", "font"]) {
  assert.ok(panel.includes("@+id/" + slider + "Plus"));
  assert.ok(panel.includes("@+id/" + slider + "Minus"));
 }
});

test("studio designs share the pinned renderer and carry separate profile choices", () => {
 const base = "project/android/app/src/main/java/net/nabdhserv/myweather/";
 const widget = read(base + "WeatherWidget.java");
 const studio = read(base + "WidgetStudio.java");
 const config = read(base + "WidgetSettingsActivity.java");
 assert.match(widget, /WidgetStudio\.render\(context, w, h, appearance\)/);
 for (const key of ["design", "secondCity", "metric"]) {
  assert.ok(widget.includes('.put("' + key + '"'));
  assert.ok(widget.includes('json.optString("' + key + '"'));
 }
 for (const design of ["horizon", "timeline", "ring", "weekly", "detail", "mini", "dual",
  "week_ranges", "calendar", "detail_ranges"]) assert.ok(studio.includes('case "' + design + '"'));
 assert.match(config, /while \(preview\.getChildCount\(\) > 1\) preview\.removeViewAt\(0\)/);
 assert.match(widget, /if \(a == 0\) return bmp/);
});
