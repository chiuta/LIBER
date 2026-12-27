# LIBER · iOS

[Română](#română) · [English](#english)

---

## Română

Înveliș nativ iOS (SwiftUI + WKWebView) pentru aplicația LIBER — încarcă `public/liber.html` din bundle și adaugă ce nu poate face un browser: **detecție pasivă în fundal**, notificări locale cu acțiuni, share nativ, navigație către loc, vibrații.

### Structură

```
ios/
├─ project.yml                  # spec XcodeGen (nu există .pbxproj în repo)
├─ Scripts/copy-web.sh          # Run Script: copiază ../public → LIBER.app/www/
└─ LIBER/
   ├─ App/        LIBERApp.swift, ContentView.swift
   ├─ Web/        LiberWebView.swift (WKWebView), NativeBridge.swift (handler „LiberNative”)
   ├─ Location/   ParkingDetector.swift (CLLocationManager + euristică + notificări)
   ├─ Net/        Reporter.swift (POST /api/report, coadă de reîncercare)
   ├─ Resources/  Assets.xcassets, <limbă>.lproj/InfoPlist.strings + Localizable.strings (8 limbi)
   └─ Info.plist
```

### Build local

```sh
brew install xcodegen
cd ios && xcodegen generate && open LIBER.xcodeproj
```

În Xcode alege echipa ta la *Signing & Capabilities* (în `project.yml` semnarea e dezactivată, ca să poată construi CI-ul fără certificat). Bundle id: `ro.chiuta.liber`. Țintă minimă: iOS 16.

### CI

`.github/workflows/ios.yml` rulează pe `macos-latest`: instalează XcodeGen, generează proiectul, construiește fără semnare și publică artefactul **LIBER-unsigned.ipa**. Un `.ipa` nesemnat nu se instalează direct — îl semnezi cu certificatul tău (Xcode, Sideloadly, AltStore) sau îl folosești ca verificare că proiectul compilează.

### Detecția pasivă (aceeași euristică precum în aplicația web)

| Pas | Condiție | Efect |
|---|---|---|
| mers | viteză > 3 m/s cel puțin 60 s | stare `driving` |
| oprire | < 0,5 m/s (sau nicio mișcare) cel puțin 90 s | notificare „Ai parcat aici?” cu **Da, am parcat / Nu** |
| confirmare | utilizatorul apasă „Da” | `POST {type: "taken", auto: false}` |
| plecare | mișcare din nou / > 60 m de loc | `POST {type: "leaving"}` — doar dacă a fost confirmat sau oprirea a durat ≥ 10 min |

Oprit implicit. Se pornește din pagină (`LiberNative.setPassive(true)`), cere notificări și „Always” pentru fundal; cu „When In Use” funcționează doar cât aplicația e deschisă. Coordonatele exacte rămân pe telefon; serverul primește celula.

### Puntea JS ⇄ nativ

Injectat la pornire: `window.LIBER_NATIVE = { platform: 'ios', version }` și `window.LiberNative`:

```js
LiberNative.isNative();                    // → eveniment 'native'
LiberNative.share(text, url);
LiberNative.openNavigation(lat, lon, label, app /* '', 'waze', 'google' */);
LiberNative.vibrate('light|medium|heavy|success|warning|error|select');
LiberNative.setServer('https://serverul-tau');
LiberNative.setPassive(true|false);
LiberNative.startLocation(); LiberNative.stopLocation();   // → evenimente 'location'
LiberNative.getState();                    // → eveniment 'state'
LiberNative.report('free'|'taken'|'leaving'|'confirm'|'deny', lat, lon, auto);

window.addEventListener('liber-native', e => {
  // e.detail.event: native | state | location | parked | parkedConfirmed | parkedRejected | left | error
});
```

---

## English

Native iOS shell (SwiftUI + WKWebView) for LIBER — loads `public/liber.html` from the bundle and adds what a browser cannot: **background passive detection**, actionable local notifications, native share, hand-off to navigation apps, haptics.

### Build locally

```sh
brew install xcodegen
cd ios && xcodegen generate && open LIBER.xcodeproj
```

Pick your team under *Signing & Capabilities* (signing is disabled in `project.yml` so CI can build without a certificate). Bundle id `ro.chiuta.liber`, iOS 16+.

### CI

`.github/workflows/ios.yml` runs on `macos-latest`: installs XcodeGen, generates the project, builds unsigned and uploads **LIBER-unsigned.ipa**. An unsigned `.ipa` does not install as-is — sign it with your own certificate (Xcode, Sideloadly, AltStore) or treat it as a compile check.

### Passive detection (same heuristic as the web app)

driving = speed > 3 m/s for ≥ 60 s → stopped = < 0.5 m/s (or no movement) for ≥ 90 s → notification “Did you just park here?” with **Yes / No** → *Yes* posts `taken`; moving again (or > 60 m away) posts `leaving`, but only if the stop was confirmed or lasted ≥ 10 minutes. Off by default; enabled from the page via `LiberNative.setPassive(true)`, which asks for notifications and “Always” location. Exact coordinates stay on the phone; the server gets the cell.

### Bridge

See the Romanian section above — the API is identical (`window.LiberNative.*` → native, `liber-native` CustomEvents ← native).

---

Apache-2.0 · Alexio · part of the chiuta.ro family of apps
