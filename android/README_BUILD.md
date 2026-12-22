# FOCUS STUDY — Native Android APK Build Guide

This directory contains the native Android **Kotlin + Jetpack Compose + Material 3** multi-module Gradle project for **FOCUS STUDY** (`com.focusstudy.app`, `versionName = "1.0"`, `versionCode = 1`, `minSdk = 26`, `targetSdk = 35`).

> **Environment Note:** The AI Studio cloud sandbox runs Node.js/Vite and does not ship with JDK, Android SDK, or Gradle, so `.apk` binaries cannot be compiled inside the sandbox. Build the `.apk` locally using Android Studio or Gradle CLI.

## Requirements
- **Android Studio** Ladybug (2024.2) or newer
- **JDK 17**
- **Android SDK 35** (minSdk 26 / Android 8.0+)

## Generate Debug APK
Open the `android/` folder in Android Studio (Build -> Build Bundle(s) / APK(s) -> Build APK(s)), or bootstrap the wrapper once and run via CLI:
```bash
cd android
gradle wrapper --gradle-version 8.10.2
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

## Generate Release APK
1. Create a release keystore:
   ```bash
   keytool -genkey -v -keystore focus-study-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias focusstudy
   ```
2. Create `android/keystore.properties` (never commit this file):
   ```properties
   storeFile=focus-study-release.jks
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=focusstudy
   keyPassword=YOUR_KEY_PASSWORD
   ```
3. Build the minified & shrunk Release APK:
   ```bash
   cd android
   ./gradlew assembleRelease
   # Output: android/app/build/outputs/apk/release/app-release.apk
   ```
