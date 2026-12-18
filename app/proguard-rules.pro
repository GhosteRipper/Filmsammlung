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

-keep class com.example.AndroidDownloadBridge {
    public *;
}

-keepclassmembers class com.example.AndroidDownloadBridge {
    public *;
}

-keep class com.example.AndroidPrintBridge {
    public *;
}

-keepclassmembers class com.example.AndroidPrintBridge {
    public *;
}

# Preserve line numbers and obfuscated source filename for release stack traces
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
