-keepattributes JavascriptInterface
-keepclassmembers class org.dakbaksho.app.DakbakshoBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class org.dakbaksho.app.DakbakshoMessagingService { *; }
-keep class com.google.firebase.messaging.** { *; }
-dontwarn com.google.firebase.messaging.**
-keep class org.dakbaksho.app.core.model.** { *; }
-keep class org.dakbaksho.app.navigation.** { *; }

# Keep kotlinx.serialization DTOs & generated serializers across repository/remote layers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class org.dakbaksho.app.data.repository.**$$serializer { *; }
-keep,includedescriptorclasses class org.dakbaksho.app.data.remote.**$$serializer { *; }
-keepclassmembers class * {
    @kotlinx.serialization.Serializable <fields>;
}
-keep @kotlinx.serialization.Serializable class org.dakbaksho.app.** { *; }
