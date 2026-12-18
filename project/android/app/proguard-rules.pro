# WebView calls these methods by their Java names.
-keepclassmembers class net.nabdhserv.myweather.MainActivity$CompassBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class net.nabdhserv.myweather.WeatherWidget$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes SourceFile,LineNumberTable
