# Dakbaksho Native Android App (Kotlin + Jetpack Compose)

Modern native Android shell (`org.dakbaksho.app`) built with **Kotlin**, **Jetpack Compose**, **Material 3**, **AndroidX SplashScreen**, **Edge-to-Edge**, and **Chrome Custom Tabs**, wrapping `https://dakbaksho.org` with native bridges (`DakbakshoNative`).

## Features
- **Full-bleed Adaptive Icons** (Circle, Squircle, Rounded Square, Teardrop, Android 13+ Monochrome themed icon) using the halo-free Bangladeshi red pillar postbox.
- **Native Splash Screen** (`Theme.SplashScreen`) synced with Daylight (`#F5EEDD`) and Gaslamp Night Mode (`#17110E`).
- **Edge-to-Edge fullscreen WebView** with dynamic status/navigation bar color syncing, HTTPS-only security config, file picker, scoped geolocation, and Compose offline retry screen.
- **Predictive Back Gesture** (`BackHandler`) — closes modals/history before exiting.
- **Native JavaScript Bridge (`window.DakbakshoNative`)**:
  - `isNativeApp()`, `getAppVersion()`
  - `setTheme(isGaslamp)` — updates Android system bar colors
  - `haptic(kind)` — native haptic feedback
  - `share(title, text, url)` & `shareImageBase64(dataUrl, filename, title)` — native Android Share Sheet via `FileProvider`
  - `saveBase64File(dataUrl, filename, mimeType)` — saves 2K Postcard/Letter PNGs directly to `Downloads/Dakbaksho/`
  - `isNotificationsEnabled()`, `requestNotificationPermission()`, `showNotification(title, body, kind, url)` — Android 13+ `POST_NOTIFICATIONS` & channels

## Build Commands (Requires Java 21 & Android SDK 36)

### 1. Direct-install APK (Debug / Testing)
```bash
./gradlew assembleDebug
```
Output: `app/build/outputs/apk/debug/app-debug.apk`

### 2. Signed Play Store Bundle (`.aab`) or Release APK
Create `android/keystore.properties` (gitignored — **never commit keystores**):
```properties
storeFile=release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=dakbaksho
keyPassword=YOUR_KEY_PASSWORD
```
Then build:
```bash
./gradlew bundleRelease    # Play Store .aab
./gradlew assembleRelease  # Direct-install signed .apk
```

### 3. Direct Web Download
Copy the built APK to `../public/downloads/dakbaksho.apk` so Android users can download and install directly from `https://dakbaksho.org/downloads/dakbaksho.apk`.

### 4. Optional Native FCM Push
Drop `google-services.json` from Firebase Console into `android/app/` and add the `com.google.gms.google-services` + `firebase-messaging` dependencies.
