[English](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [**Deutsch**](README.de.md) · [Magyar](README.hu.md)

# LIBER — wo ist *jetzt gerade* ein freier Parkplatz?

**Version: 1.0.0 · Letzte Aktualisierung: 29. Dezember 2026**

LIBER ist eine gemeinschaftliche Parkkarte mit einer experimentellen Möglichkeit, anderen Fahrern zu melden, wo *wahrscheinlich* ein Platz frei ist. Sie deckt **Rumänien, die übrigen Länder des Europäischen Wirtschaftsraums und die Schweiz** ab.

- Die Parkplatzstandorte stammen aus **OpenStreetMap**. Außerhalb Rumäniens sind es etwa **2,56 Millionen**, wöchentlich aktualisiert (Stand 29. Dezember 2026).
- Im EWR und in der Schweiz kann man auch Städte suchen (GeoNames, CC BY 4.0), die von über 120 Gemeinden veröffentlichten Parkzonen sehen und an einigen Orten freie Plätze in Echtzeit mit Messzeit.
- Bei den meisten (**etwa 72 %** außerhalb Rumäniens) ist der **Tarif unbekannt**. Die Daten sind unvollständig und inoffiziell: Schilder beachten.
- **Freie Plätze in Echtzeit hängen ganz von den Meldungen der Nutzer ab.** Wo niemand meldet, gibt es nichts Aktuelles zu sehen.
- **Nur für Rumänien:** Daten nach Kreisen, gebührenpflichtige Straßenabschnitte, Regeln der Bukarester Sektoren und örtliche Zahlungsinformationen.
- Nordirland ist enthalten (über den Irland-Auszug); die französischen Überseegebiete nicht.

Die veröffentlichte Seite nimmt Netzmeldungen nur innerhalb der Kartenzone an (ein Rechteck von 27° bis 81° N und 32° W bis 35° O); ein eigener Server nimmt sie überall an.

Sie besteht aus zwei Teilen, die auch unabhängig voneinander funktionieren:

- **`public/index.html`** — eine Progressive Web App (PWA) in einer einzigen
  Datei: eine Karte, drei große Schaltflächen, ein optionaler passiver Detektor,
  acht Sprachen, ein Barrierefreiheits-Panel, automatische Aktualisierung. Sie
  läuft offline und ganz ohne Server (nur lokaler Verlauf) oder verbindet sich
  mit einem LIBER-Server Ihrer Wahl.
- **`server/server.js`** — ein Node.js-Server (≥ 24) **ohne jede Abhängigkeit**,
  der anonyme Meldungen sammelt, jede Kartenzelle bewertet, Live-Updates per
  Server-Sent Events verteilt und einen Wochenverlauf für Vorhersagen führt.

Lizenz: **Apache-2.0**. Autor: **Alexio**. Trade-free: keine Werbung, keine
Konten, kein Tracking, keine Daten zum Verkauf.

---

## Das Problem

Bukarest hat weit über eine Million Autos und viel weniger Parkplätze.
Park-Apps dienen vor allem zum **Bezahlen**. Manche Städte zeigen freie Plätze
auf selbst verwalteten Parkplätzen (etwa mit Schranke); für die Straße fehlt die
Information meist.

LIBER ist zuerst eine **freie Parkkarte für Rumänien, den EWR und die Schweiz**, mit kostenlos und
gebührenpflichtig, soweit bekannt. Meldungen freier Plätze zwischen Fahrern sind
ein **Experiment**: Sie funktionieren nur, wo genug Fahrer melden, und eine
einzelne anonyme Meldung gilt als „unbestätigt“.

Die veröffentlichte Seite hat keinen eigenen Server: kein Bestätigen, Widersprechen oder Ansehen (unten nur für den eigenen Server beschrieben); eine Zelle wird erst ab zwei Netzmeldungen gefärbt. Das erschwert Fälschungen, verhindert sie nicht.

## So funktioniert es

1. **Zellen.** Die Karte wird in ein Raster aus Zellen von `0,0005°` zerlegt —
   in Bukarest etwa **55 m Nord–Süd × 37 m Ost–West**, also eine kurze
   Blockseite oder 8–10 Längsparkplätze. LIBER speichert nie exakte
   Koordinaten, nur die Zellen-ID (`<latIndex>_<lonIndex>`).
2. **Aktive Meldungen.** Drei Schaltflächen:
   - **Ich fahre gleich** (`leaving`) — Sie gehen zum Auto; der Platz wird in
     ein, zwei Minuten frei.
   - **Freier Platz hier** (`free`) — Sie sehen eine Lücke.
   - **Ich habe geparkt** (`taken`) — der Platz ist jetzt belegt; die App merkt
     sich auch, wo Sie das Auto abgestellt haben („Wo habe ich geparkt?“).
   Wer in der Nähe ist, kann eine Meldung **bestätigen** oder **widerlegen**,
   was in die Reputation des Melders einfließt.
3. **Passive Erkennung (Opt-in).** Wenn Sie es erlauben, beobachtet die App die
   Bewegung des Telefons: Fahren, dann längerer Stillstand → *geparkt*; längerer
   Stillstand, dann Entfernen im Gehtempo → *Platz frei geworden*. Passive
   Meldungen werden mit `auto: true` gesendet und zählen 60 % einer manuellen.
   Nichts verlässt das Telefon, solange Sie die Option nicht einschalten.
4. **Exponentieller Zerfall.** Jede Meldung hat ein Gewicht (`free` +1,
   `leaving` +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), multipliziert mit
   der Reputation des Melders, und verblasst mit `e^(−Δt/τ)` bei **τ = 5
   Minuten**. Der *Live-Score* einer Zelle ist die Summe ihrer verblassenden
   Meldungen: Grün = wahrscheinlich frei, Rot = wahrscheinlich belegt, Grau =
   keine frischen Daten. Ereignisse, die älter als eine Stunde sind, werden
   vergessen.
5. **Wochenverlauf.** Jede Meldung erhöht außerdem einen von 168
   „Wochenstunden“-Zählern (frei oder belegt) der Zelle, in der Zeitzone
   `Europe/Bucharest`. Wo keine Live-Daten vorliegen, zeigt die Karte die
   historische Wahrscheinlichkeit für *diese Stunde an diesem Wochentag*
   (Laplace-Schätzung), abgeschwächt dargestellt, damit klar ist: Vorhersage,
   nicht Beobachtung.
6. **Live-Push.** Clients abonnieren `/api/stream` (SSE) für den sichtbaren
   Kartenausschnitt und erhalten jede neue Meldung innerhalb weniger hundert
   Millisekunden.

## Datenschutz

- **Keine Konten, kein Login, keine E-Mail, keine Telefonnummer.**
- **Es werden keine exakten Koordinaten gespeichert.** Der Server empfängt
  `lat/lon`, wandelt sie in eine Zellen-ID um und verwirft die Koordinaten.
- Der Client erzeugt eine zufällige Geräte-ID, die nur auf dem Telefon liegt;
  der Server behält einen **gekürzten SHA-256-Hash** davon, ausschließlich für
  Reputation und Duplikatunterdrückung. IPs dienen der Ratenbegrenzung im
  Arbeitsspeicher und werden nie auf die Festplatte geschrieben.
- Geräte-Hashes, die 90 Tage nicht gesehen wurden, werden gelöscht.
  Live-Ereignisse werden nach einer Stunde gelöscht. Was bleibt, ist ein
  Wochenhistogramm pro Zelle — genau das ist der Zweck, und es enthält keine
  Person.
- Die passive Erkennung ist **standardmäßig aus** und läuft vollständig auf dem
  Telefon.
- Die Position „Wo habe ich geparkt?“ liegt nur im lokalen Speicher des
  Browsers und wird nie gesendet.

## Schnellstart

### Server starten

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

Das ist alles. Es gibt kein `npm install`, weil es keine Abhängigkeiten gibt.
Benötigt **Node.js 24 oder neuer** (`node --version`).

### Demo-Modus (simulierte Daten)

```bash
npm run demo             # LIBER_DEMO=1 — fiktive Meldungen rund um Piața Universității
```

Öffnen Sie <http://localhost:8787>, zoomen Sie ins Zentrum von Bukarest und
sehen Sie zu, wie die Zellen alle paar Sekunden die Farbe wechseln. Verwenden
Sie den Demo-Modus nie in Produktion.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# oder
docker compose up -d
```

### systemd (eigener Server)

Siehe die Kommentare am Anfang von [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) sowie den
nginx-Reverse-Proxy mit SSE-Unterstützung in [`deploy/nginx.conf`](deploy/nginx.conf).
Auf YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md) (auf Rumänisch).

### Nur die App, ohne Server

Öffnen Sie `public/index.html` direkt oder installieren Sie sie von
<https://liber.fediverse.ro>. Ohne Server funktioniert sie trotzdem: Meldungen
bleiben lokal, der Wochenverlauf wird im Browser aufgebaut, und Sie können sie
später im Einstellungs-Panel auf einen beliebigen Server zeigen lassen.

## Umgebungsvariablen

| Variable          | Standard           | Bedeutung                                                         |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | TCP-Port                                                          |
| `HOST`            | `0.0.0.0`          | Bind-Adresse (`127.0.0.1` hinter einem Reverse-Proxy)             |
| `LIBER_DATA`      | `<repo>/data`      | Verzeichnis für `liber-data.json`                                 |
| `LIBER_PUBLIC`    | `<repo>/public`    | Verzeichnis der statischen App                                    |
| `LIBER_CELL_DEG`  | `0.0005`           | Zellengröße in Grad                                               |
| `LIBER_TAU`       | `300`              | Zerfallskonstante τ in Sekunden                                   |
| `LIBER_MAX_AGE`   | `3600`             | Sekunden, nach denen ein Live-Ereignis vergessen wird             |
| `LIBER_DEMO`      | nicht gesetzt      | `1` = simulierte Meldungen rund um Piața Universității erzeugen   |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Alle Antworten sind JSON mit `Access-Control-Allow-Origin: *`. Vollständige
Referenz mit `curl`-Beispielen: [`docs/API.md`](docs/API.md).

| Methode | Pfad                     | Zweck                                                                   |
|---------|--------------------------|-------------------------------------------------------------------------|
| GET     | `/`                      | Die App (`public/index.html`)                                           |
| GET     | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET     | `/api/cells?bbox=s,w,n,e`| Zellen im Rechteck mit `score`, `n`, `last`, `pred`, `predN`            |
| GET     | `/api/cell/:id`          | Eine Zelle: Zusammenfassung, Grenzen, letzte 30 Ereignisse, 336er-Verlauf|
| POST    | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET     | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, dann ein `report` pro neuer Meldung        |
| GET     | `/api/stats`             | Öffentliche Zähler                                                      |
| GET     | `/api/export`            | Anonymer Schnappschuss aller Zellen mit Verlauf (Open Data)             |
| GET     | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Grenzen: 30 Meldungen pro IP und Minute (HTTP 429), Request-Body 16 KB,
bbox-Fläche ≤ 0,25 Grad², eine identische Meldung desselben Geräts in derselben
Zelle innerhalb von 20 s wird ignoriert (HTTP 202, `reason: "duplicate"`).

## PWA / offline

`public/` enthält das Web-Manifest und einen Service Worker, sodass sich die
App auf dem Startbildschirm installieren lässt (Android, iOS, Desktop) und ohne
Netz öffnet. Kartenkacheln brauchen eine Verbindung; alles andere — Verlauf,
Position Ihres Autos, Oberfläche — ist lokal. Beim Start prüft die App
`version.json` auf ihrem Origin und lädt sich neu, sobald eine neuere Version
veröffentlicht ist (automatische Aktualisierung).

## Projektstruktur

```
LIBER/
├── server/server.js          # der ganze Server, null Abhängigkeiten
├── public/index.html         # die ganze App, eine Datei
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, YunoHost-Notizen
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: Tests, Smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 Sprachen), LICENSE, NOTICE, CHANGELOG.md
```

## Roadmap

- **Kommunale Sensoren und Kameras.** Ein Importer für Belegungsdaten der
  Schrankenparkplätze von Stadt und Sektoren und, wo vorhanden, von
  Bordsteinsensoren — dasselbe `/api/report` mit einem vertrauenswürdigen
  `device`.
- **Open-Data-Import.** Die offizielle Liste der gebührenpflichtigen
  öffentlichen Parkzonen (blaue Linien, Tarife, Sektor-Apps) als Referenzebene
  laden, damit man nach dem Parken weiß, *wie* man bezahlt.
- **Föderation.** Mehrere LIBER-Server (einer pro Stadt, einer pro Community),
  die Zellen-Zusammenfassungen austauschen, sodass eine einzige App alle
  anzeigen kann.
- **Native Widgets.** Android- und iOS-Startbildschirm-Widgets mit den nächsten
  wahrscheinlich freien Zellen, gespeist aus derselben API.
- **Aggregation nach Straßenabschnitt.** Zellen entlang einer Straße
  zusammenfassen, für eine übersichtlichere Darstellung beim Herauszoomen.

Ideen und Pull Requests sind willkommen.

## Lizenz

Apache License 2.0 — siehe [`LICENSE`](LICENSE) und [`NOTICE`](NOTICE).
Karte: © OpenStreetMap-Mitwirkende (ODbL). Kartenbibliothek: Leaflet (BSD-2-Clause).

## Autor

**Alexio** — Teil der *fără frontiere*- / Trade-free-Sammlung von
Einzeldatei-Apps auf <https://chiuta.ro>.

Wenn LIBER Ihnen eine Runde um den Block erspart hat: <https://buymeacoffee.com/echo.of.the.strings>
