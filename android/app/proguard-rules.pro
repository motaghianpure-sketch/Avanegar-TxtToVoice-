# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Cafe Bazaar Poolakey In-App Billing SDK
-keep class ir.cafebazaar.poolakey.** { *; }
-keep interface ir.cafebazaar.poolakey.** { *; }
-keep class com.farsitel.bazaar.** { *; }
-keep class ir.avanegar.studio.BazaarBillingPlugin { *; }
-keep class ir.avanegar.studio.OfflineVoicesPlugin { *; }

# Sherpa-ONNX Offline TTS JNI Engine
-keep class com.k2fsa.sherpa.onnx.** { *; }

