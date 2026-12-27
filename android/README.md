# LIBER · Android

Înveliș nativ Kotlin pentru aplicația web **LIBER** (`../public/liber.html`): WebView + detecție pasivă a parcării (serviciu foreground, doar GPS din platformă — fără Google Play Services) + widget Home Screen. Zero biblioteci; Apache-2.0.

Native Kotlin wrapper for the **LIBER** web app (`../public/liber.html`): WebView + opt-in passive parking detection (foreground service, platform GPS only — no Google Play Services) + Home Screen widget. Zero dependencies; Apache-2.0.

| | |
|---|---|
| applicationId | `ro.chiuta.liber` |
| minSdk / targetSdk / compileSdk | 26 / 35 / 36 |
| AGP / Gradle / JDK | 9.5.0 (Kotlin built-in) / 9.6.0 / 17+ (CI: 21) |
| Limbi / Languages | en · ro · fr · it · es · pt · de · hu |

## Cum funcționează / How it works

- **WebView** încarcă `assets/liber.html` sub originea sigură `https://app.liber.local/` (interceptare locală), deci geolocația, `localStorage` și service worker-ul merg ca pe web. `liber.html` **nu se copiază manual**: task-ul Gradle `copyLiberWeb<Variant>` îl ia din `../public/` la fiecare build și oprește build-ul cu un mesaj clar dacă lipsește.
- **`window.LiberNative`** (JavascriptInterface): `isNative()`, `getServerUrl()` / `setServerUrl(url)`, `vibrate(ms)`, `share(text)`, `openNavigation(lat, lon)`, plus `startDetection()` / `stopDetection()` / `isDetectionRunning()`, `getParkedPosition()`, `getDeviceId()`, `getAppVersion()`, `setLastPosition(lat, lon)`.
- **Detecție pasivă** (`DetectionService`, opt-in, aceeași euristică precum în HTML): mers > 3 m/s ≥ 60 s → oprire < 0,5 m/s ≥ 90 s → notificare „Ai parcat aici?” (Da/Nu; fără răspuns, la 30 s → `POST /api/report {type:"taken", auto:true}`) → pornire > 3 m/s ≥ 30 s → `POST {type:"leaving", auto:true}` pentru locul parcat. Semnal GPS pierdut > 3 min în mers → întrebare fără raportare automată (garaj). Serverul primește doar celula (~50 m) și un hash al unui UUID generat o singură dată.
- **Widget**: numărul de celule cu scor > 0,5 pe 500 m în jurul ultimei poziții cunoscute (`GET /api/cells?bbox=…`), reîmprospătat la ~15 min (AlarmManager inexact) și la 30 min (sistem).
- **Server implicit**: `https://liber.fediverse.ro` — se schimbă din aplicație (`setServerUrl`) sau la build: `-PliberServer=http://192.168.1.10:8787` (traficul `http` e permis pentru servere locale).

## Build local / Local build

```bash
cd android
gradle wrapper --gradle-version 9.6.0     # o singură dată (generează ./gradlew); sau folosește direct `gradle`
./gradlew assembleDebug                   # → app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease                 # semnat cu debug key dacă nu există keystore în mediu
```

Cerințe: JDK 17+, Android SDK cu `platforms;android-36` și `build-tools;36.0.0` (`ANDROID_HOME` sau `local.properties`). Android Studio deschide direct directorul `android/`.

Release semnat / signed release:

```bash
export LIBER_KEYSTORE=/cale/liber.jks LIBER_KEYSTORE_PASSWORD=… LIBER_KEY_ALIAS=… LIBER_KEY_PASSWORD=…
./gradlew assembleRelease -PliberVersionName=1.1.0 -PliberVersionCode=11
```

## GitHub Actions

Workflow: `.github/workflows/android.yml` — rulează pe `ubuntu-26.04` cu JDK 21 și Gradle 9.6.0, la push pe `android/**` sau `public/liber.html`, și manual (`workflow_dispatch`, opțional `version_name`). `versionCode` = numărul rulării.

- **Fără secrets** → `assembleDebug`, artefact `LIBER-apk-<run>` cu `app-debug.apk`.
- **Cu secrets** → `assembleRelease` semnat. Secrets necesare:

| Secret | Conținut |
|---|---|
| `LIBER_KEYSTORE_BASE64` | `base64 -w0 liber.jks` |
| `LIBER_KEYSTORE_PASSWORD` | parola keystore-ului |
| `LIBER_KEY_ALIAS` | alias-ul cheii |
| `LIBER_KEY_PASSWORD` | parola cheii |

Generare keystore / keystore generation:

```bash
keytool -genkeypair -v -keystore liber.jks -alias liber -keyalg RSA -keysize 4096 -validity 10000
```

Dacă runner-ul `ubuntu-26.04` nu e încă disponibil în contul tău, schimbă `runs-on` în `ubuntu-latest`.

## Verificat / Verified

Proiectul a fost construit cu succes cu AGP 9.5.0 + Gradle 9.6.0 + SDK 36 (`assembleDebug`, `assembleRelease` cu R8, `lintDebug` → 0 erori); metodele `@JavascriptInterface` rămân nemodificate de R8. Lipsa `public/liber.html` oprește build-ul cu mesajul din `copyLiberWeb<Variant>`.

## Permisiuni / Permissions

`ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION` (celula în care ești), `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_LOCATION` (detecția pasivă rulează vizibil, cu notificare și buton Stop), `POST_NOTIFICATIONS` (întrebarea „Ai parcat?”), `INTERNET`, `VIBRATE`. Fără locație în fundal: serviciul pornește doar din aplicație, la cererea ta.

## Structură / Layout

```
android/
├─ build.gradle.kts, settings.gradle.kts, gradle.properties
├─ gradle/wrapper/gradle-wrapper.properties
└─ app/
   ├─ build.gradle.kts        # task copyLiberWeb*, semnare din env, BuildConfig.DEFAULT_SERVER
   ├─ proguard-rules.pro
   └─ src/main/
      ├─ AndroidManifest.xml
      ├─ java/ro/chiuta/liber/ MainActivity · LiberNative · DetectionService · LiberWidget · Api · Prefs
      └─ res/ layout · xml (widget) · drawable (icon, notificare) · mipmap-anydpi-v26 · values(-ro,-fr,-it,-es,-pt,-de,-hu)
```
