-keepattributes JavascriptInterface
-keepclassmembers class org.dakbaksho.app.DakbakshoBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class org.dakbaksho.app.DakbakshoMessagingService { *; }
-keep class com.google.firebase.messaging.** { *; }
-dontwarn com.google.firebase.messaging.**
-keep class org.dakbaksho.app.core.model.** { *; }
-keep class org.dakbaksho.app.navigation.** { *; }
