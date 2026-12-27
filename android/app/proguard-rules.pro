# LIBER · reguli R8
# Metodele expuse către JavaScript prin addJavascriptInterface trebuie să-și păstreze numele.
-keepclassmembers class ro.chiuta.liber.LiberNative {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
# Păstrează numele claselor în stack trace-uri (APK-ul rămâne mic; nu avem biblioteci).
-keepattributes SourceFile,LineNumberTable
