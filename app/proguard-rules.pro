# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve JavaScript interface annotations and attributes for WebView bridges
-keepattributes JavascriptInterface,RuntimeVisibleAnnotations,Signature,InnerClasses,EnclosingMethod

# Keep all WebView @JavascriptInterface classes and methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep @androidx.annotation.Keep class * { *; }
-keepclassmembers class * {
    @androidx.annotation.Keep *;
}

-keep class com.filmsammlung.chvklm.AndroidDownloadBridge {
    public *;
}

-keepclassmembers class com.filmsammlung.chvklm.AndroidDownloadBridge {
    public *;
}

-keep class com.filmsammlung.chvklm.AndroidPrintBridge {
    public *;
}

-keepclassmembers class com.filmsammlung.chvklm.AndroidPrintBridge {
    public *;
}

-keep class com.filmsammlung.chvklm.AndroidWidgetBridge {
    public *;
}

-keepclassmembers class com.filmsammlung.chvklm.AndroidWidgetBridge {
    public *;
}

-keep class com.filmsammlung.chvklm.AndroidBarcodeBridge {
    public *;
}

-keepclassmembers class com.filmsammlung.chvklm.AndroidBarcodeBridge {
    public *;
}

# Preserve line numbers and obfuscated source filename for release stack traces
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
