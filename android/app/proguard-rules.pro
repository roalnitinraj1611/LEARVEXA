# ProGuard rules for FOCUS STUDY Release APK
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Preserve Room entities and DAOs
-keep class com.focusstudy.core.database.** { *; }
-keepclassmembers class * extends androidx.room.RoomDatabase {
    <init>();
}

# Preserve Kotlin coroutines & serialization
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}

# Preserve pdfbox-android & Job Utility native helpers in minified release APKs
-keep class com.tom_roush.pdfbox.** { *; }
-dontwarn com.tom_roush.pdfbox.**
-keep class com.focusstudy.feature.jobutility.** { *; }

