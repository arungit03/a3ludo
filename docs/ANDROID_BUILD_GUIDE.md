# LUDO ARENA — Android APK, Google Play AAB & Live OTA Update Guide

LUDO ARENA uses **Capacitor 8** (`com.ludoarena.app`) to package the React + TypeScript + Firebase web bundle into a native Android app, paired with `@capgo/capacitor-updater` so website updates can be delivered directly to installed mobile apps without rebuilding the APK.

---

## 1. Prerequisites

- **JDK 17** (`JAVA_HOME` pointing to OpenJDK 17 — e.g., `C:\Program Files\Microsoft\jdk-17.0.18.8-hotspot\`).
  > Note: `scripts/build-android.mjs` automatically prepends `$JAVA_HOME/bin` to `PATH` so Gradle uses JDK 17 even if another Java version is on the system `PATH`.
- **Android SDK** (`ANDROID_HOME` configured with Platform SDK 36 and Build-Tools 35.0.0+).
- **Android Studio** (optional, for graphical signing wizard or emulator/device debugging).

---

## 2. Sync Latest Web Build into Android

Whenever you update `src/` or `.env`:

```bash
npm run cap:sync
```

This builds `dist/` (`tsc -b && vite build`, emitting `dist/version.json`) and runs `npx cap sync android`.

---

## 3. Build a Debug APK (For Testing & Sideloading)

Run the automated build script:

```bash
npm run android:debug
```

Output APK location:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install onto a connected Android device over USB (`adb`):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 4. Build a Signed Release APK & Signed AAB (Google Play)

### Step A: Generate an Upload Keystore (once)

```bash
keytool -genkey -v -keystore android/ludoarena-release.keystore -alias ludoarena -keyalg RSA -keysize 2048 -validity 10000
```

Keep `android/ludoarena-release.keystore` and its passwords **strictly private** (already ignored by `.gitignore`).

### Step B: Configure Signing in `android/app/build.gradle`

Add `signingConfigs.release` reading credentials from environment variables or `android/keystore.properties` (never hardcode secrets in git!):

```groovy
android {
    signingConfigs {
        release {
            storeFile file("../ludoarena-release.keystore")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias "ludoarena"
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
```

### Step C: Compile Release AAB & Release APK

```bash
npm run android:release
```

Output Google Play App Bundle:
`android/app/build/outputs/bundle/release/app-release.aab`

For a signed standalone release APK instead of AAB, run `gradlew.bat assembleRelease` inside `android/`.

---

## 5. Deep Links & Live Website-to-Mobile OTA Updates

- **Custom Scheme Deep Links:** `AndroidManifest.xml` registers both `ludoarena://room/<CODE>` and `ludoarena://auth/...`, routed inside the app by `src/services/nativeBridge.ts` and `AuthCallbackPage`.
- **Over-The-Air (OTA) App Updates:**
  1. Every `npm run build` outputs `dist/version.json` with `{ version, buildId, builtAt }`.
  2. `npm run ota:bundle` packages `dist/` into `dist/ota/bundle.zip`.
  3. On launch or when tapping **Check Updates** in Settings, `src/services/appUpdater.ts` checks Firestore `platformSettings/appUpdate` and `/version.json`.
  4. When a newer web bundle is detected:
     - **Android native app**: downloads `otaBundleUrl` via `@capgo/capacitor-updater`, applies it cleanly (or prompts if optional), and reloads the updated UI immediately — falling back to an APK download prompt only when `nativeMinimumVersion` increases.
     - **PWA / Web**: prompts the user via `AppUpdateModal` and reloads the updated Workbox Service Worker.
