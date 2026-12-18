#!/usr/bin/env bash
set -euo pipefail

output=/tmp/myweather-widget-audit
mkdir -p "$output/classes" "$output/dex"
sdk="${ANDROID_HOME:?}"
android="$sdk/platforms/android-36/android.jar"
tools="$sdk/build-tools/36.0.0"
cat > "$output/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="net.nabdhserv.widgetaudit">
    <uses-sdk android:minSdkVersion="35" android:targetSdkVersion="36" />
    <queries>
        <package android:name="net.nabdhserv.myweather" />
    </queries>
    <application android:label="Widget audit" android:theme="@android:style/Theme.Material.Light.NoActionBar">
        <activity android:name=".WidgetHostActivity" android:exported="true" />
    </application>
</manifest>
XML
javac --release 11 -classpath "$android" -d "$output/classes" project/scripts/WidgetHostActivity.java
"$tools/d8" --min-api 35 --lib "$android" --output "$output/dex" "$output"/classes/net/nabdhserv/widgetaudit/*.class
"$tools/aapt" package -f -M "$output/AndroidManifest.xml" -I "$android" -F "$output/unsigned.apk"
(cd "$output/dex" && zip -q ../unsigned.apk classes.dex)
"$tools/zipalign" -f 4 "$output/unsigned.apk" "$output/aligned.apk"
keytool -genkeypair -keystore "$output/host.jks" -storepass android -keypass android \
    -alias fixture -keyalg RSA -validity 30 -dname 'CN=Widget audit fixture'
"$tools/apksigner" sign --ks "$output/host.jks" --ks-pass pass:android \
    --out "$output/host.apk" "$output/aligned.apk"
