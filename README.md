[**English**](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — where is a free parking spot *right now*?

**Version: 1.0.0 · Last updated: 29 December 2026**

LIBER is a community parking map with an experimental way to tell other drivers where a spot is *probably* free. It covers **Romania, the other countries of the European Economic Area and Switzerland**.

- Parking locations come from **OpenStreetMap**. Outside Romania there are about **2.56 million** of them, refreshed weekly (figures of 29 December 2026).
- In the EEA and Switzerland you can also search for towns (GeoNames, CC BY 4.0), see parking zones published by 120+ towns and, in a few places, live free spaces with the time of measurement.
- For most of them (**about 72%** outside Romania) the **tariff is unknown**. The data is incomplete and unofficial: check the signs.
- **Live free spots depend entirely on users reporting them.** Where nobody reports, there is nothing live to show.
- **Romania only:** county data, paid street sections, Bucharest sector rules and local payment information.
- Northern Ireland is included (through the Ireland extract); French overseas territories are not.

The published site accepts network reports only inside the map zone (a rectangle from 27° to 81° N and 32° W to 35° E); your own server accepts them anywhere.

It is made of two parts that also work on their own:

- **`public/index.html`** — a single-file progressive web app (PWA): a map, three
  big buttons, an optional passive detector, eight languages, an accessibility
  panel, auto-update. It runs offline and without any server (local history
  only), or connects to a LIBER server of your choice.
- **`server/server.js`** — a Node.js ≥ 24 server with **zero dependencies** that
  collects anonymous reports, scores every map cell, pushes live updates over
  Server-Sent Events and keeps a weekly history for predictions.

Licence: **Apache-2.0**. Author: **Alexio**. Trade-free: no ads, no accounts, no
tracking, no data for sale.

---

## The problem

Bucharest has well over a million cars and far fewer parking spots. Parking
apps are mostly built for **paying**. Some cities show free spaces in the car
parks they manage (for example barrier car parks); for the street the
information is usually missing.

LIBER is first of all a **free and open parking map of Romania, the EEA and Switzerland**, showing free
and paid where known. Driver-to-driver reporting of free spots is an
**experiment**: it only works where enough drivers report, and a single
anonymous report is shown as “not confirmed”.

The published site has no server of its own, so it has no confirm, deny or reputation (described below for self-hosted servers only); a cell is coloured only from two network reports on. This makes faking harder, it cannot stop it.

## How it works

1. **Cells.** The map is cut into a grid of cells of `0.0005°` — about
   **55 m north–south × 37 m east–west** in Bucharest, roughly one short block
   face or 8–10 parallel spots. LIBER never stores exact coordinates, only the
   cell id (`<latIndex>_<lonIndex>`).
2. **Active reports.** Three buttons:
   - **I'm leaving** (`leaving`) — you are walking to the car; the spot opens in a
     minute or two.
   - **Free spot here** (`free`) — you see an empty spot.
   - **I parked** (`taken`) — the spot is now occupied; the app also remembers
     where you left the car ("Where did I park?").
   Anyone nearby can **confirm** or **deny** a report, which feeds the reporter's
   reputation.
3. **Passive detection (opt-in).** If you allow it, the app watches the phone's
   own motion: driving, then standing still for a while → *parked*; standing
   still for a while, then moving away at walking pace → *spot freed*. Passive
   reports are sent with `auto: true` and count 60 % of a manual one. Nothing
   leaves the phone unless you turn this on.
4. **Exponential decay.** Every report has a weight (`free` +1, `leaving` +0.7,
   `taken` −1, `confirm` +0.5, `deny` −0.5), multiplied by the reporter's
   reputation, and fades as `e^(−Δt/τ)` with **τ = 5 minutes**. A cell's *live
   score* is the sum of its fading reports: green means probably free, red
   probably taken, grey no fresh data. Events older than an hour are forgotten.
5. **Weekly history.** Each report also increments one of 168 hour-of-week
   buckets (free or taken) for that cell, in the `Europe/Bucharest` time zone.
   Where there is no live data, the map shows the historical probability for
   *this hour of this weekday* (Laplace estimate), faded to indicate it is a
   prediction, not an observation.
6. **Live push.** Clients subscribe to `/api/stream` (SSE) for the visible map
   area and receive every new report within a few hundred milliseconds.

## Privacy

- **No accounts, no logins, no e-mail, no phone number.**
- **No exact coordinates are stored.** The server receives `lat/lon`, converts
  them to a cell id and throws the coordinates away.
- The client generates a random device id, stored only on the phone; the server
  keeps a **truncated SHA-256 hash** of it, used only for reputation and
  duplicate suppression. IPs are used for rate limiting in memory and never
  written to disk.
- Device hashes not seen for 90 days are dropped. Live events are dropped after
  one hour. What remains is a per-cell weekly histogram — which is the whole
  point, and contains no person.
- Passive detection is **off by default** and runs entirely on the phone.
- The "Where did I park?" position is stored only in the browser's local
  storage. It is sent only if you ask for a route back to it (see below).
- **In-app routes are opt-in.** After a one-time consent (changeable in
  Settings), your current position and the destination are sent to the
  [FOSSGIS](https://routing.openstreetmap.de/about.html) Valhalla server
  (`valhalla1.openstreetmap.de`, max. 1 request/s, server-side logs apply;
  map data © OpenStreetMap, [fix the map](https://www.openstreetmap.org/fixthemap)).
  Responses are not cached. Without consent only external map links are offered.

## Quick start

### Run the server

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

That is all. There is no `npm install` because there are no dependencies.
Requires **Node.js 24 or newer** (`node --version`).

### Demo mode (simulated data)

```bash
npm run demo             # LIBER_DEMO=1 — fake reports around Piața Universității
```

Open <http://localhost:8787>, zoom to the centre of Bucharest and watch cells
change colour every few seconds. Never use demo mode in production.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# or
docker compose up -d
```

### systemd (bare server)

See the comments at the top of [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) and the nginx reverse
proxy with SSE support in [`deploy/nginx.conf`](deploy/nginx.conf).
Running on YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md).

### Only the app, no server

Open `public/index.html` directly, or install it from <https://liber.fediverse.ro>.
Without a server it still works: reports are kept locally, the weekly history is
built in the browser, and you can point it to any server later from the settings
panel.

## Environment variables

| Variable          | Default            | Meaning                                                           |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | TCP port                                                          |
| `HOST`            | `0.0.0.0`          | Bind address (`127.0.0.1` behind a reverse proxy)                 |
| `LIBER_DATA`      | `<repo>/data`      | Directory for `liber-data.json`                                   |
| `LIBER_PUBLIC`    | `<repo>/public`    | Directory with the static app                                     |
| `LIBER_CELL_DEG`  | `0.0005`           | Cell size in degrees                                              |
| `LIBER_TAU`       | `300`              | Decay constant τ, seconds                                         |
| `LIBER_MAX_AGE`   | `3600`             | Seconds after which a live event is forgotten                     |
| `LIBER_DEMO`      | unset              | `1` = generate simulated reports around Piața Universității       |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

All responses are JSON with `Access-Control-Allow-Origin: *`. Full reference
with `curl` examples: [`docs/API.md`](docs/API.md).

| Method | Path                     | Purpose                                                                 |
|--------|--------------------------|-------------------------------------------------------------------------|
| GET    | `/`                      | The app (`public/index.html`)                                           |
| GET    | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET    | `/api/cells?bbox=s,w,n,e`| Cells in the box with live `score`, `n`, `last`, `pred`, `predN`        |
| GET    | `/api/cell/:id`          | One cell: summary, bounds, last 30 events, 336-bucket history           |
| POST   | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET    | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, then one `report` per new report           |
| GET    | `/api/stats`             | Public counters                                                         |
| GET    | `/api/export`            | Anonymous snapshot of all cells with history (open data)                |
| GET    | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Limits: 30 reports per IP per minute (HTTP 429), 16 KB request body, bbox area
≤ 0.25 deg², identical report from the same device in the same cell within 20 s
is ignored (HTTP 202, `reason: "duplicate"`).

## PWA / offline

`public/` contains the web manifest and a service worker, so the app can be
installed on the home screen (Android, iOS, desktop) and opens with no network.
Map tiles need a connection; everything else — history, your parked position,
the interface — is local. On start the app checks `version.json` on its origin
and reloads itself when a newer version is published (auto-update).

## Project layout

```
LIBER/
├── server/server.js          # the whole server, zero dependencies
├── public/index.html         # the whole app, single file
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, YunoHost notes
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: tests, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 languages), LICENSE, NOTICE, CHANGELOG.md
```

## Roadmap

- **Municipal sensors and cameras.** An importer for occupancy feeds from the
  city's and the sectors' barrier car parks and, where they exist, kerbside
  sensors — the same `/api/report` with a trusted `device`.
- **Open data import.** Load the official list of paid public parking areas
  (blue-line zones, tariffs, sector apps) as a reference layer, so you know
  *how* to pay once you have parked.
- **Federation.** Several LIBER servers (one per city, one per community)
  exchanging cell summaries, so a single app can show them all.
- **Native widgets.** Android and iOS home-screen widgets showing the nearest
  likely-free cells, fed from the same API.
- **Street-segment aggregation.** Group cells along a street for a cleaner
  overview when zoomed out.

Ideas and pull requests are welcome.

## Licence

Apache License 2.0 — see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE).
Map: © OpenStreetMap contributors (ODbL). Map library: Leaflet (BSD-2-Clause).

## Author

**Alexio** — part of the *fără frontiere* / trade-free collection of single-file
apps at <https://chiuta.ro>.

If LIBER saved you a lap around the block: <https://buymeacoffee.com/echo.of.the.strings>
