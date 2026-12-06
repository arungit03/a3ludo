# LUDO ARENA — Android APK & Google Play AAB Build Guide

LUDO ARENA uses **Capacitor 8** (`com.ludoarena.app`) to package the exact same React + TypeScript + Supabase web bundle into a native Android app.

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

This builds `dist/` (`tsc -b && vite build`) and runs `npx cap sync android`.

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
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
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

## 5. Deep Links & Push Notifications

- **Custom Scheme Deep Links:** `AndroidManifest.xml` already registers `ludoarena://room/<CODE>`, routing directly to `/room/<CODE>` via `src/services/nativeBridge.ts`.
- **Firebase Cloud Messaging (Optional Push):** Place your Firebase `google-services.json` into `android/app/google-services.json` and sync; `android/app/build.gradle` automatically enables the `com.google.gms.google-services` plugin when present.

---

## 6. Google Play Console Checklist

1. Create app **LUDO ARENA** in Google Play Console.
2. Upload `app-release.aab` to **Internal Testing** track first.
3. Complete **Data Safety** (Auth email, profile display name, gameplay telemetry; zero real-money gambling).
4. Add Privacy Policy & Terms URLs matching `/legal/privacy` and `/legal/terms`.
5. Promote to Production after testing on physical Android devices across small (`360dp`) and tablet screens.
