[English](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [**Magyar**](README.hu.md)

# LIBER — hol van *most* egy szabad parkolóhely?

**Verzió: 1.0.0 · Utolsó frissítés: 2026. december 29.**

A LIBER közösségi parkolótérkép, kísérleti lehetőséggel arra, hogy jelezze a többi sofőrnek, hol van *valószínűleg* szabad hely. **Romániát, az Európai Gazdasági Térség többi országát és Svájcot** fedi le.

- A parkolók helye az **OpenStreetMapből** származik. Románián kívül körülbelül **2,56 millió** van, hetente frissítve (2026. december 29-i adatok).
- Az EGT-ben és Svájcban városokat is kereshetsz (GeoNames, CC BY 4.0), láthatod több mint 120 település parkolási zónáit, és néhány helyen a szabad helyeket valós időben, a mérés idejével.
- A legtöbbnél (Románián kívül **kb. 72%-nál**) a **díjszabás ismeretlen**. Az adatok hiányosak és nem hivatalosak: nézze meg a táblákat.
- **Az élő szabad helyek teljes egészében a felhasználók jelzéseitől függenek.** Ahol senki sem jelez, nincs mit élőben mutatni.
- **Csak Romániára:** megyénkénti adatok, fizetős utcaszakaszok, a bukaresti kerületek szabályai és helyi fizetési információk.
- Észak-Írország benne van (az írországi kivonat révén); a francia tengerentúli területek nincsenek.

A közzétett oldal csak a térképzónán belül fogad el hálózati jelzéseket (a 27° és 81° É, illetve 32° Ny és 35° K közötti téglalapban); a saját szerver bárhol elfogadja őket.

Két részből áll, amelyek külön-külön is működnek:

- **`public/index.html`** — egyetlen fájlból álló progresszív webalkalmazás
  (PWA): térkép, három nagy gomb, opcionális passzív érzékelő, nyolc nyelv,
  akadálymentesítési panel, automatikus frissítés. Offline és bármilyen
  szerver nélkül is fut (csak helyi előzményekkel), vagy a választott
  LIBER-szerverhez kapcsolódik.
- **`server/server.js`** — Node.js ≥ 24 szerver **függőségek nélkül**, amely
  névtelen bejelentéseket gyűjt, pontozza a térkép minden celláját, Server-Sent
  Events útján élő frissítéseket küld, és heti előzményeket tárol az
  előrejelzésekhez.

Licenc: **Apache-2.0**. Szerző: **Alexio**. Trade-free: nincs reklám, nincs
fiók, nincs követés, nincs eladó adat.

---

## A probléma

Bukarestben jóval több mint egymillió autó van, és sokkal kevesebb parkolóhely.
A parkolóalkalmazások főként **fizetésre** szolgálnak. Egyes városok mutatják a
szabad helyeket az általuk kezelt (például sorompós) parkolókban; az utcára
vonatkozó információ többnyire hiányzik.

A LIBER elsősorban **Románia, az EGT és Svájc szabad parkolótérképe**, az ingyenes és fizetős
jelzéssel, ahol ismert. A sofőrök közötti szabadhely-jelzés **kísérlet**: csak
ott működik, ahol elegen jeleznek, és egyetlen névtelen jelzés „nem
megerősített”.

A közzétett oldalnak nincs saját szervere: nincs megerősítés, cáfolat és hírnév (lent csak a saját szerverre vonatkoznak); egy cella csak két hálózati jelzéstől kap színt. Ez nehezíti a hamisítást, de nem akadályozza meg.

## Hogyan működik

1. **Cellák.** A térképet `0,0005°`-os cellák rácsára osztja — Bukarestben kb.
   **55 m észak–dél × 37 m kelet–nyugat**, vagyis egy rövid háztömboldal vagy
   8–10 egymás mögötti hely. A LIBER soha nem tárol pontos koordinátákat, csak
   a cella azonosítóját (`<latIndex>_<lonIndex>`).
2. **Aktív bejelentések.** Három gomb:
   - **Indulok** (`leaving`) — az autó felé sétál; a hely egy-két percen belül
     felszabadul.
   - **Szabad hely itt** (`free`) — üres helyet lát.
   - **Leparkoltam** (`taken`) — a hely most foglalt; az alkalmazás azt is
     megjegyzi, hol hagyta az autót („Hol parkoltam?”).
   A közelben bárki **megerősítheti** vagy **cáfolhatja** a bejelentést, ami a
   bejelentő hírnevét alakítja.
3. **Passzív érzékelés (opt-in).** Ha engedélyezi, az alkalmazás a telefon
   mozgását figyeli: vezetés, majd hosszabb megállás → *leparkolt*; hosszabb
   megállás, majd gyalogos tempójú távolodás → *hely felszabadult*. A passzív
   bejelentések `auto: true` jelöléssel mennek, és egy kézi bejelentés 60 %-át
   érik. Semmi sem hagyja el a telefont, amíg be nem kapcsolja az opciót.
4. **Exponenciális lecsengés.** Minden bejelentésnek súlya van (`free` +1,
   `leaving` +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), megszorozva a
   bejelentő hírnevével, és `e^(−Δt/τ)` szerint halványul, ahol **τ = 5 perc**.
   A cella *élő pontszáma* a halványuló bejelentéseinek összege: zöld =
   valószínűleg szabad, piros = valószínűleg foglalt, szürke = nincs friss adat.
   Az egy óránál régebbi események feledésbe merülnek.
5. **Heti előzmények.** Minden bejelentés a cella 168 „hét órája” rekeszének
   egyikét is növeli (szabad vagy foglalt), az `Europe/Bucharest` időzónában.
   Ahol nincs élő adat, a térkép *ennek a napnak ennek az órájára* vonatkozó
   történeti valószínűséget mutat (Laplace-becslés), halványítva, jelezve, hogy
   ez előrejelzés, nem megfigyelés.
6. **Élő push.** A kliensek a térkép látható területére feliratkoznak az
   `/api/stream` (SSE) végpontra, és néhány száz ezredmásodpercen belül megkapnak
   minden új bejelentést.

## Adatvédelem

- **Nincs fiók, nincs bejelentkezés, nincs e-mail, nincs telefonszám.**
- **Pontos koordináták nem kerülnek tárolásra.** A szerver megkapja a
  `lat/lon` értékeket, cellaazonosítóvá alakítja, és eldobja a koordinátákat.
- A kliens véletlenszerű eszközazonosítót generál, amely csak a telefonon
  marad; a szerver ennek **csonkolt SHA-256 hash-ét** őrzi, kizárólag a
  hírnévhez és a duplikátumok kiszűréséhez. Az IP-címek a memóriában,
  sebességkorlátozásra szolgálnak, és soha nem kerülnek lemezre.
- A 90 napja nem látott eszköz-hash-ek törlődnek. Az élő események egy óra
  után törlődnek. Ami marad, az cellánként egy heti hisztogram — ez a cél, és
  nem tartalmaz személyt.
- A passzív érzékelés **alapértelmezésben ki van kapcsolva**, és teljes
  egészében a telefonon fut.
- A „Hol parkoltam?” pozíció csak a böngésző helyi tárolójában marad, és soha
  nem kerül elküldésre.

## Gyors kezdés

### A szerver indítása

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

Ennyi. Nincs `npm install`, mert nincsenek függőségek. **Node.js 24 vagy
újabb** szükséges (`node --version`).

### Demó mód (szimulált adatok)

```bash
npm run demo             # LIBER_DEMO=1 — hamis bejelentések a Piața Universității körül
```

Nyissa meg a <http://localhost:8787> címet, nagyítson Bukarest központjára, és
nézze, ahogy a cellák néhány másodpercenként színt váltanak. A demó módot soha
ne használja éles környezetben.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# vagy
docker compose up -d
```

### systemd (saját szerver)

Lásd a megjegyzéseket a [`deploy/liber.service`](deploy/liber.service), a
[`deploy/liber.env.example`](deploy/liber.env.example) elején, valamint az
SSE-támogatású nginx reverse proxyt a [`deploy/nginx.conf`](deploy/nginx.conf)
fájlban. YunoHoston: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md)
(románul).

### Csak az alkalmazás, szerver nélkül

Nyissa meg közvetlenül a `public/index.html` fájlt, vagy telepítse a
<https://liber.fediverse.ro> címről. Szerver nélkül is működik: a bejelentések
helyben maradnak, a heti előzmények a böngészőben épülnek, és később a
beállítások panelről bármelyik szerverre átirányíthatja.

## Környezeti változók

| Változó           | Alapértelmezés     | Jelentés                                                          |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | TCP-port                                                          |
| `HOST`            | `0.0.0.0`          | Figyelt cím (`127.0.0.1` reverse proxy mögött)                    |
| `LIBER_DATA`      | `<repo>/data`      | A `liber-data.json` könyvtára                                     |
| `LIBER_PUBLIC`    | `<repo>/public`    | A statikus alkalmazás könyvtára                                   |
| `LIBER_CELL_DEG`  | `0.0005`           | Cellaméret fokban                                                 |
| `LIBER_TAU`       | `300`              | τ lecsengési állandó, másodpercben                                |
| `LIBER_MAX_AGE`   | `3600`             | Ennyi másodperc után felejtődik el egy élő esemény                |
| `LIBER_DEMO`      | nincs beállítva    | `1` = szimulált bejelentések a Piața Universității körül          |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Minden válasz JSON, `Access-Control-Allow-Origin: *` fejléccel. Teljes
referencia `curl` példákkal: [`docs/API.md`](docs/API.md).

| Metódus | Útvonal                  | Cél                                                                     |
|---------|--------------------------|-------------------------------------------------------------------------|
| GET     | `/`                      | Az alkalmazás (`public/index.html`)                                     |
| GET     | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET     | `/api/cells?bbox=s,w,n,e`| A téglalapba eső cellák `score`, `n`, `last`, `pred`, `predN` értékekkel|
| GET     | `/api/cell/:id`          | Egy cella: összegzés, határok, utolsó 30 esemény, 336 rekeszes előzmény |
| POST    | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET     | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, majd minden új bejelentésre egy `report`   |
| GET     | `/api/stats`             | Nyilvános számlálók                                                     |
| GET     | `/api/export`            | Névtelen pillanatkép minden celláról előzményekkel (nyílt adat)         |
| GET     | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Korlátok: 30 bejelentés IP-nként percenként (HTTP 429), 16 KB-os kérés-törzs,
bbox terület ≤ 0,25 fok², ugyanattól az eszköztől ugyanabban a cellában 20
másodpercen belül érkező azonos bejelentés figyelmen kívül marad (HTTP 202,
`reason: "duplicate"`).

## PWA / offline

A `public/` tartalmazza a webmanifesztet és egy service workert, így az
alkalmazás a kezdőképernyőre telepíthető (Android, iOS, asztali), és hálózat
nélkül is megnyílik. A térképcsempékhez kapcsolat kell; minden más — az
előzmények, az autó pozíciója, a felület — helyi. Indításkor az alkalmazás
ellenőrzi a saját origin `version.json` fájlját, és újratölti magát, ha újabb
verzió jelent meg (automatikus frissítés).

## A projekt felépítése

```
LIBER/
├── server/server.js          # a teljes szerver, nulla függőség
├── public/index.html         # a teljes alkalmazás, egyetlen fájl
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, YunoHost-jegyzetek
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: tesztek, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 nyelv), LICENSE, NOTICE, CHANGELOG.md
```

## Ütemterv

- **Önkormányzati érzékelők és kamerák.** Importáló a város és a kerületek
  sorompós parkolóinak foglaltsági adataihoz és — ahol vannak — a
  járdaszegély-érzékelőkhöz; ugyanaz az `/api/report`, megbízható `device`
  értékkel.
- **Nyílt adatok importálása.** A fizetős közterületi parkolózónák hivatalos
  listájának (kék vonalas zónák, díjak, kerületi alkalmazások) betöltése
  referenciarétegként, hogy parkolás után tudja, *hogyan* fizessen.
- **Föderáció.** Több LIBER-szerver (városonként, közösségenként egy)
  cellaösszegzéseket cserél, hogy egyetlen alkalmazás mindet megjeleníthesse.
- **Natív widgetek.** Android és iOS kezdőképernyő-widgetek a legközelebbi,
  valószínűleg szabad cellákkal, ugyanabból az API-ból táplálva.
- **Utcaszakaszonkénti összevonás.** A cellák összevonása egy utca mentén,
  tisztább áttekintésért kicsinyítéskor.

Ötletek és pull requestek szívesen látottak.

## Licenc

Apache License 2.0 — lásd [`LICENSE`](LICENSE) és [`NOTICE`](NOTICE).
Térkép: © OpenStreetMap-közreműködők (ODbL). Térképkönyvtár: Leaflet (BSD-2-Clause).

## Szerző

**Alexio** — a *fără frontiere* / trade-free egyfájlos alkalmazásgyűjtemény
része: <https://chiuta.ro>.

Ha a LIBER megspórolt egy kört a háztömb körül: <https://buymeacoffee.com/echo.of.the.strings>
