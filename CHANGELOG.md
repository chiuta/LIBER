# Changelog — LIBER

Toate modificările notabile ale proiectului sunt consemnate aici.
Formatul urmează [Keep a Changelog](https://keepachangelog.com/ro/1.1.0/),
iar versiunile respectă [Semantic Versioning](https://semver.org/lang/ro/).

## 2026-12-29 — Toată lumea

- 5,39 milioane de parcări OpenStreetMap în afara României; actualizare lunară.
- Căutare de orașe și rapoarte de oriunde din lume.
- Animația urcă deasupra textului pe pagina de prezentare.

## 2026-12-29 — Europa: căutare, zone cu plată, locuri libere

- Căutare de orașe din SEE și Elveția (GeoNames, CC BY 4.0).
- Zone de parcare din date publice (Berlin, Wien, København, Karlsruhe, München, Grenoble, Helsinki, Țările de Jos).
- Locuri libere din surse publice (Finlanda, Germania, Gdańsk, Málaga, Tirolul de Sud, Cork), cu ora măsurătorii; valorile vechi sunt ascunse.
- Texte actualizate pe pagina de prezentare și în README.

## 2026-12-29 — Spațiul Economic European și Elveția

- Parcările din OpenStreetMap, pe plăci de 1°, actualizate săptămânal.
- Rapoartele sunt acceptate în toată zona, nu doar în România.

## 2026-12-28 — contur corect după confirmare

- Celula confirmată nu mai rămâne cu contur punctat.

## 2026-12-28 — protecție contra rapoartelor false, texte corectate

- O celulă se colorează abia de la două rapoarte din rețea; unul singur apare „neconfirmat”.
- Cel mult 3 rapoarte de același tip pe celulă în 5 minute.
- Dovada de lucru urcă de la 12 la 14 biți (16 dura prea mult: circa 1,7 s și pe un calculator) (rapoartele versiunilor vechi nu mai sunt acceptate).
- README (8 limbi) și pagina de prezentare: hartă liberă a parcărilor; timpul real este un experiment.

## Intimitate: relee doar cu acord (2026-12-28)

- Nicio conexiune la releele Nostr înainte de acordul explicit; buton „Pornește rapoartele live”; oprirea din Setări închide conexiunile.

## Toată țara pe hartă (2026-12-28)

- Harta pornește cu toată România; parcările sunt grupate în funcție de zoom (inel colorat după tarif), apoi apar individual de la zoom 14.
- Surse noi: parcările cu barieră din Cluj-Napoca (Primăria Cluj-Napoca) și străzile cu plată din Arad (Recons, prin arad-parking-data).

## Contribuții de la utilizatori (2026-12-28)

- Buton „Știu cum se parchează aici”: localitate, informație și fotografia panoului, trimise prin aplicația de e-mail sau mesaje a utilizatorului (fără server).

## [Nepublicat]

- Informații de parcare adăugate pentru localități rămase fără date, din TPARK, lista Digi și site-urile primăriilor (28.12.2026).

- Străzi din Sectoarele 1 și 5 care trec la parcare de reședință, marcate separat; panou „Reguli pe sectoare” cu surse (verificat 28.12.2026).

- Parcările din OpenStreetMap sunt colorate după tarif (gratuit, plată la sector, plată la Primăria Capitalei, cu plată, necunoscut); în București apar toate parcările publice, plus străzile cu plată anunțate de Sectorul 6.

### Adăugat
- Traseu în aplicație spre locul ales (FOSSGIS / Valhalla, cu acord o singură dată): distanță, timp, pași în limba interfeței, recalculare, anunț la sosire; linkuri Google Maps, Waze, Apple Maps.
- Buton de localizare cu urmărire a poziției și mesaje pentru localizare refuzată sau indisponibilă.
- Rapoarte între șoferi fără server propriu, prin relee publice Nostr (cu acord la primul raport; cheie nouă la fiecare raport, dovadă de lucru, expirare 6 h).
- Acoperire națională: parcările publice din OpenStreetMap pe județe, căutare după oraș cu informații orientative despre plată.
- „Plec în 5 minute” și răspunsul „Vin”.
- „Memoria colectivă”: GitHub Actions adună orar rapoartele în `history.json`; sunt publicate doar celulele cu cel puțin 5 rapoarte din 3 zile diferite.

## [1.0.0] — 2026-12-27

### Adăugat
- **Server Node.js fără dependențe** (`server/server.js`, Node ≥ 24):
  - grilă de celule de `0.0005°` (~55 m N‑S × ~37 m E‑V la București);
  - scor live cu decădere exponențială (τ = 300 s) din raportări `free`, `leaving`,
    `taken`, `confirm`, `deny`;
  - istoric pe ora săptămânii (168 găleți liber + 168 găleți ocupat, fus orar
    `Europe/Bucharest`) cu estimare Laplace pentru predicție;
  - reputație simplă per dispozitiv (hash SHA‑256 trunchiat, fără conturi);
  - anti‑duplicat (același dispozitiv / celulă / tip în 20 s) și rate‑limit
    (30 rapoarte / IP / minut);
  - flux **SSE** (`/api/stream`) cu filtrare opțională pe `bbox`;
  - persistență în `data/liber-data.json` (scriere atomică la 15 s și la oprire);
  - endpoint‑uri `/api/version`, `/api/cells`, `/api/cell/:id`, `/api/report`,
    `/api/stream`, `/api/stats`, `/api/export`, `/health`;
  - **mod demo** (`LIBER_DEMO=1`) cu date simulate în jurul Pieței Universității;
  - servire statică a aplicației din `public/`.
- **Aplicație PWA single‑file** (`public/index.html`): hartă Leaflet/OSM, raportări
  active („Plec acum”, „Loc liber aici”, „Am parcat”), detecție pasivă opt‑in din
  senzorii telefonului, „Unde am parcat”, funcționare fără server (istoric local),
  8 limbi, panou de accesibilitate, auto‑update.
- Documentație în 8 limbi (EN, RO, FR, IT, ES, PT, DE, HU), `docs/API.md`,
  `docs/ARHITECTURA.md` / `docs/ARCHITECTURE.md`.
- Ambalare: `Dockerfile`, `docker-compose.yml`, unitate systemd, configurare nginx
  cu suport SSE, note de instalare pe YunoHost, CI GitHub Actions
  (Ubuntu 26.04, Node 24) cu test de fum și publicare pe GitHub Pages.

### Licență
- Apache‑2.0 de la prima versiune.

[1.0.0]: https://github.com/chiuta/LIBER/releases/tag/v1.0.0
