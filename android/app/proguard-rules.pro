# CAM ProGuard Rules
-keepattributes Signature
-keepattributes *Annotation*

# Keep data classes for Gson
-keep class com.cam.app.domain.model.** { *; }
-keep class com.cam.app.data.local.** { *; }
-keep class com.cam.app.data.remote.dto.** { *; }

# Retrofit
-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class retrofit2.Response

# OkHttp
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
