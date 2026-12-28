[English](README.md) · [**Română**](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — unde e un loc de parcare liber *acum*?

**Versiune: 1.0.0 · Ultima actualizare: 29 decembrie 2026**

LIBER este o hartă comunitară a parcărilor, cu o modalitate experimentală de a le spune altor șoferi unde e *probabil* un loc liber. Acoperă **România, celelalte țări din Spațiul Economic European și Elveția**.

- Locațiile parcărilor vin din **OpenStreetMap**. În afara României sunt circa **2,56 milioane**, actualizate săptămânal (cifre din 29 decembrie 2026).
- În SEE și Elveția poți căuta orașe (GeoNames, CC BY 4.0), vezi zonele de parcare publicate de peste 120 de localități și, în câteva locuri, locurile libere în timp real, cu ora măsurătorii.
- Pentru cele mai multe (**circa 72%** în afara României) **tariful este necunoscut**. Datele sunt parțiale și neoficiale: verifică panourile.
- **Locurile libere în timp real depind în întregime de raportările utilizatorilor.** Unde nu raportează nimeni, nu există nimic live de arătat.
- **Doar pentru România:** datele pe județe, porțiunile de stradă cu plată, regulile pe sectoare din București și informațiile locale de plată.
- Irlanda de Nord este inclusă (prin extrasul pentru Irlanda); teritoriile franceze de peste mări nu sunt.

Site-ul publicat acceptă rapoarte din rețea doar în zona hărții (un dreptunghi între 27° și 81° N și între 32° V și 35° E); un server propriu le acceptă oriunde.

Este alcătuită din două părți care merg și separat:

- **`public/index.html`** — o aplicație web progresivă (PWA) într-un singur
  fișier: o hartă, trei butoane mari, un detector pasiv opțional, opt limbi, un
  panou de accesibilitate, auto-update. Rulează offline și fără niciun server
  (doar cu istoric local) sau se conectează la un server LIBER la alegere.
- **`server/server.js`** — un server Node.js ≥ 24 **fără nicio dependență**, care
  adună raportări anonime, calculează scorul fiecărei celule de pe hartă, trimite
  actualizări live prin Server-Sent Events și păstrează un istoric săptămânal
  pentru predicții.

Licență: **Apache-2.0**. Autor: **Alexio**. Trade-free: fără reclame, fără
conturi, fără urmărire, fără date de vânzare.

---

## Problema

Bucureștiul are cu mult peste un milion de mașini și mult mai puține locuri de
parcare. Aplicațiile de parcare sunt făcute mai ales pentru **plată**. Unele
orașe arată locurile libere din parcările pe care le administrează (de exemplu
cu barieră), iar pe stradă informația lipsește de cele mai multe ori.

LIBER este în primul rând o **hartă liberă a parcărilor din România, SEE și Elveția**, cu
gratuit și plătit acolo unde se știe. Raportarea locurilor libere între șoferi
este un **experiment**: funcționează doar unde sunt destui șoferi care
raportează, iar un singur raport anonim apare ca „neconfirmat”.

Pe site-ul publicat, fără server propriu, nu există confirmare, infirmare sau reputație (acestea apar mai jos doar pentru serverul propriu); o celulă se colorează abia de la două rapoarte primite din rețea. Pragul îngreunează falsurile, dar nu le poate opri.

## Cum funcționează

1. **Celule.** Harta este tăiată într-o grilă de celule de `0.0005°` — cam
   **55 m nord–sud × 37 m est–vest** la București, adică o latură scurtă de
   stradă sau 8–10 locuri paralele. LIBER nu stochează niciodată coordonate
   exacte, doar id-ul celulei (`<indiceLat>_<indiceLon>`).
2. **Raportări active.** Trei butoane:
   - **Plec acum** (`leaving`) — mergi spre mașină; locul se eliberează într-un
     minut sau două.
   - **Loc liber aici** (`free`) — vezi un loc gol.
   - **Am parcat** (`taken`) — locul e acum ocupat; aplicația reține și unde ai
     lăsat mașina („Unde am parcat?”).
   Oricine din apropiere poate **confirma** sau **infirma** o raportare, ceea ce
   alimentează reputația celui care a raportat.
3. **Detecție pasivă (opt-in).** Dacă permiți, aplicația urmărește mișcarea
   telefonului: mers cu mașina, apoi oprire mai lungă → *parcat*; oprire mai
   lungă, apoi îndepărtare în ritm de mers pe jos → *loc eliberat*. Raportările
   pasive se trimit cu `auto: true` și contează 60 % dintr-una manuală. Nimic
   nu pleacă din telefon dacă nu activezi opțiunea.
4. **Decădere exponențială.** Fiecare raportare are o greutate (`free` +1,
   `leaving` +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), înmulțită cu
   reputația celui care raportează, și se stinge după `e^(−Δt/τ)` cu
   **τ = 5 minute**. *Scorul live* al unei celule este suma raportărilor ei în
   curs de stingere: verde = probabil liber, roșu = probabil ocupat, gri = fără
   date proaspete. Evenimentele mai vechi de o oră sunt uitate.
5. **Istoric săptămânal.** Fiecare raportare incrementează și una din cele 168
   de găleți „ora săptămânii” (liber sau ocupat) ale celulei, în fusul orar
   `Europe/Bucharest`. Unde nu există date live, harta arată probabilitatea
   istorică pentru *această oră din această zi a săptămânii* (estimare Laplace),
   estompată ca să se vadă că e o predicție, nu o observație.
6. **Push live.** Clienții se abonează la `/api/stream` (SSE) pentru zona
   vizibilă a hărții și primesc fiecare raportare nouă în câteva sute de
   milisecunde.

## Confidențialitate

- **Fără conturi, fără autentificare, fără e-mail, fără număr de telefon.**
- **Nu se stochează coordonate exacte.** Serverul primește `lat/lon`, le
  transformă în id de celulă și aruncă coordonatele.
- Clientul generează un id de dispozitiv aleatoriu, păstrat doar în telefon;
  serverul reține un **hash SHA-256 trunchiat** al lui, folosit numai pentru
  reputație și eliminarea duplicatelor. IP-urile servesc la limitarea de rată, în
  memorie, și nu se scriu niciodată pe disc.
- Hash-urile de dispozitiv nevăzute 90 de zile sunt șterse. Evenimentele live
  sunt șterse după o oră. Ce rămâne este o histogramă săptămânală pe celulă —
  care e și scopul, și nu conține nicio persoană.
- Detecția pasivă este **oprită implicit** și rulează integral în telefon.
- Poziția „Unde am parcat?” se păstrează doar în stocarea locală a browserului
  și nu se trimite nicăieri.

## Pornire rapidă

### Rulează serverul

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

Atât. Nu există `npm install` pentru că nu există dependențe. Necesită
**Node.js 24 sau mai nou** (`node --version`).

### Mod demo (date simulate)

```bash
npm run demo             # LIBER_DEMO=1 — raportări false în jurul Pieței Universității
```

Deschide <http://localhost:8787>, apropie harta pe centrul Bucureștiului și
urmărește cum celulele își schimbă culoarea la câteva secunde. Nu folosi modul
demo în producție.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# sau
docker compose up -d
```

### systemd (server propriu)

Vezi comentariile de la începutul fișierelor [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) și reverse proxy-ul nginx
cu suport SSE din [`deploy/nginx.conf`](deploy/nginx.conf).
Pe YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md).

### Doar aplicația, fără server

Deschide direct `public/index.html` sau instaleaz-o de la <https://liber.fediverse.ro>.
Fără server funcționează oricum: raportările rămân local, istoricul săptămânal
se construiește în browser, iar mai târziu o poți îndrepta spre orice server din
panoul de setări.

## Variabile de mediu

| Variabilă         | Implicit           | Semnificație                                                      |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | Portul TCP                                                        |
| `HOST`            | `0.0.0.0`          | Adresa pe care ascultă (`127.0.0.1` în spatele unui reverse proxy)|
| `LIBER_DATA`      | `<repo>/data`      | Directorul pentru `liber-data.json`                               |
| `LIBER_PUBLIC`    | `<repo>/public`    | Directorul cu aplicația statică                                   |
| `LIBER_CELL_DEG`  | `0.0005`           | Dimensiunea celulei, în grade                                     |
| `LIBER_TAU`       | `300`              | Constanta de decădere τ, în secunde                               |
| `LIBER_MAX_AGE`   | `3600`             | După câte secunde un eveniment live este uitat                    |
| `LIBER_DEMO`      | nesetată           | `1` = generează raportări simulate în jurul Pieței Universității  |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Toate răspunsurile sunt JSON cu `Access-Control-Allow-Origin: *`. Referința
completă cu exemple `curl`: [`docs/API.md`](docs/API.md).

| Metodă | Cale                     | Rol                                                                     |
|--------|--------------------------|-------------------------------------------------------------------------|
| GET    | `/`                      | Aplicația (`public/index.html`)                                         |
| GET    | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET    | `/api/cells?bbox=s,w,n,e`| Celulele din dreptunghi cu `score`, `n`, `last`, `pred`, `predN`        |
| GET    | `/api/cell/:id`          | O celulă: rezumat, limite, ultimele 30 de evenimente, istoric 336 găleți|
| POST   | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET    | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, apoi câte un `report` pentru fiecare raportare nouă |
| GET    | `/api/stats`             | Contoare publice                                                        |
| GET    | `/api/export`            | Instantaneu anonim al tuturor celulelor cu istoric (date deschise)      |
| GET    | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Limite: 30 de raportări pe IP pe minut (HTTP 429), corp de cerere de 16 KB,
suprafața bbox ≤ 0,25 grade², o raportare identică de la același dispozitiv în
aceeași celulă în 20 s este ignorată (HTTP 202, `reason: "duplicate"`).

## PWA / offline

`public/` conține manifestul web și un service worker, așa că aplicația se poate
instala pe ecranul principal (Android, iOS, desktop) și se deschide fără rețea.
Dalele de hartă au nevoie de conexiune; tot restul — istoricul, poziția mașinii
parcate, interfața — este local. La pornire aplicația verifică `version.json` de
pe originea ei și se reîncarcă singură când este publicată o versiune mai nouă
(auto-update).

## Structura proiectului

```
LIBER/
├── server/server.js          # tot serverul, zero dependențe
├── public/index.html         # toată aplicația, un singur fișier
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, note YunoHost
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: teste, fum, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 limbi), LICENSE, NOTICE, CHANGELOG.md
```

## Foaie de parcurs

- **Senzori și camere ale primăriilor.** Un importator pentru fluxurile de
  ocupare din parcările cu barieră ale Primăriei Capitalei și ale sectoarelor
  și, unde există, din senzorii de bordură — același `/api/report`, cu un
  `device` de încredere.
- **Import de date deschise.** Încărcarea listei oficiale a parcărilor publice
  cu plată (zonele cu linii albastre, tarife, aplicațiile de sector) ca strat de
  referință, ca să știi *cum* plătești după ce ai parcat.
- **Federare.** Mai multe servere LIBER (unul pe oraș, unul pe comunitate) care
  schimbă între ele rezumate de celule, astfel încât o singură aplicație să le
  arate pe toate.
- **Widgeturi native.** Widgeturi Android și iOS pe ecranul principal cu cele
  mai apropiate celule probabil libere, alimentate din același API.
- **Agregare pe segmente de stradă.** Gruparea celulelor de-a lungul unei străzi
  pentru o privire de ansamblu mai curată când harta e depărtată.

Ideile și pull request-urile sunt binevenite.

## Licență

Apache License 2.0 — vezi [`LICENSE`](LICENSE) și [`NOTICE`](NOTICE).
Hartă: © contributorii OpenStreetMap (ODbL). Bibliotecă de hartă: Leaflet (BSD-2-Clause).

## Autor

**Alexio** — parte din colecția *fără frontiere* / trade-free de aplicații
într-un singur fișier de la <https://chiuta.ro>.

Dacă LIBER ți-a scutit o tură în jurul blocului: <https://buymeacoffee.com/echo.of.the.strings>
