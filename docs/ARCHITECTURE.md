# LIBER — architecture

*[Versiunea în română: ARHITECTURA.md](ARHITECTURA.md)*

Version 1.0.0 · 27 December 2026

## 1. The idea in one sentence

Nobody has sensors in every kerb of Bucharest, but at any moment somebody has
just parked and somebody is just leaving. LIBER turns those two gestures — plus
the phone's own motion, if the user allows it — into a map of coloured cells that
fades by itself within minutes and remembers, week after week, what it looked
like at the same hour.

## 2. Components

```
┌────────────────────────────────────────────────────────────────────────────┐
│  PHONE / BROWSER                          public/index.html (PWA, 1 file)   │
│                                                                            │
│   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌────────────┐  │
│   │ Leaflet map  │   │ 3 buttons    │   │ Passive      │   │ Local      │  │
│   │ + cell grid  │   │ I'm leaving  │   │ detector     │   │ history    │  │
│   │              │   │ Free spot    │   │ (opt-in,     │   │ (no server │  │
│   │              │   │ I parked     │   │ watchPosition│   │ needed)    │  │
│   └──────┬───────┘   └──────┬───────┘   └──────┬───────┘   └─────┬──────┘  │
│          │  GET /api/cells  │ POST /api/report │ POST (auto:true)│          │
│          │  EventSource     │                  │                 │          │
└──────────┼──────────────────┼──────────────────┼─────────────────┼──────────┘
           │                  │                  │                 │ localStorage
           ▼                  ▼                  ▼                 ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  SERVER                                server/server.js (Node ≥ 24, 0 deps) │
│                                                                            │
│   rate-limit/IP ─► validate ─► cellId(lat,lon) ─► applyReport()            │
│                                      │                 │                    │
│                       coordinates    │                 ├─► cells[id].events │
│                       are discarded  │                 ├─► cells[id].hist   │
│                                      │                 ├─► devices[hash].rep│
│                                      │                 └─► broadcast(SSE)   │
│                                      ▼                                     │
│   ┌──────────────────────────────────────────────────────────────────────┐ │
│   │ Map<cellId, { events[≤200], hist Uint16Array(336), last }>           │ │
│   │ Map<devHash, { rep ∈ [0.2,3], n, last }>                             │ │
│   │ Set<sseClient { res, bbox }>                                         │ │
│   └──────────────────────────────────────────────────────────────────────┘ │
│            │ every 15 s if anything changed, and on SIGTERM                │
│            ▼                                                               │
│   data/liber-data.json  (atomic write: .tmp + rename)                      │
└────────────────────────────────────────────────────────────────────────────┘
           ▲
           │ optional: nginx (TLS, proxy_buffering off for /api/stream)
           │ optional: Docker / systemd / YunoHost
```

The two components are independent:

- the app works **without a server** (reports and history stay in
  `localStorage`; the score is computed in the browser with the same formula);
- the server works **without our app** (any HTTP client can report and listen;
  the API is open, CORS `*`).

## 3. One report, step by step

```
 user taps "Free spot here"
        │
        ▼
 browser: navigator.geolocation → lat, lon (±5–30 m)
        │
        ▼
 POST /api/report { lat, lon, type:"free", device:"<random local id>" }
        │
        ▼
 server: rateOk(ip)?            ──no──► 429
        │ yes
        ▼
 server: type ∈ WEIGHTS?        ──no──► 400
        │ yes
        ▼
 server: id = cellId(lat, lon)  (lat/lon are never used again after this step)
        │
        ▼
 server: dev = sha256(device)[0:16]
        │
        ▼
 applyReport():
   • duplicate (same dev, cell, type, < 20 s)?       ──yes──► 202 duplicate
   • w = WEIGHTS[type] × (auto ? 0.6 : 1) × devices[dev].rep
   • cells[id].events.push({ t, type, w, dev })          (max 200)
   • cells[id].hist[bucket(t)] += 1   ("free" side or "taken" side)
   • if type ∈ {confirm, deny}: adjust the reputation of the author of the
     latest free/leaving in this cell (+0.10 / −0.15, clamped to [0.2, 3])
   • dirty = true
        │
        ▼
 summarize(id) → { score, n, last, pred, predN }
        │
        ├──► response 200 { ok:true, cell:{…} }
        │
        └──► SSE broadcast to clients whose bbox contains the cell
                   │
                   ▼
            each subscribed browser: recolours the cell and starts the
            local fade animation (exp(−Δt/τ))
```

## 4. Data model

### 4.1 The cell

- **Size**: `CELL_DEG = 0.0005°`. At Bucharest's latitude (~44.4°):
  `0.0005° × 111.32 km ≈ 55.7 m` north–south and
  `0.0005° × 111.32 km × cos(44.4°) ≈ 39.8 m` east–west. In practice: one short
  block face, 8–10 parallel spots.
- **Identifier**: `floor(lat/CELL_DEG) + "_" + floor(lon/CELL_DEG)`. It is the
  only position-related thing the server keeps.
- **Why a grid and not street segments?** A grid needs no map data (no OSM
  import, no geocoding), behaves identically in any city and is computed in
  O(1). Street-segment aggregation is on the roadmap as a presentation layer on
  top of the same cells.

### 4.2 Live score (exponential decay)

```
score(t) = Σᵢ wᵢ · e^(−(t − tᵢ)/τ),   τ = 300 s,  clamped to [−3, 3]
```

| after  | a "free" report is still worth |
|--------|-------------------------------:|
| 0 s    | 100 %                          |
| 1 min  | 82 %                           |
| 5 min  | 37 %                           |
| 10 min | 14 %                           |
| 23 min | < 1 % (ignored: 0.01 threshold)|

Why exponential rather than "valid for 5 minutes, then gone"? Because the truth
about a parking spot degrades continuously, not suddenly; a spot reported free
four minutes ago in the city centre realistically has little chance of still
being free, and the colour should say so. The weighted sum also lets two
contradictory reports cancel out naturally, and confirmations reinforce.

### 4.3 History (hour of week)

- 168 buckets × 2 (free / taken) = `Uint16Array(336)` per cell, 672 bytes.
- Bucket = `weekday × 24 + hour`, computed in `Europe/Bucharest` (correct across
  DST changes because we use `Intl.DateTimeFormat`, not fixed offsets).
- Prediction = Laplace estimate `(free + 1) / (free + taken + 2)`: with zero
  data it yields 0.5 (unknown), with a single "free" report 0.67, not 1.0 —
  avoiding overconfidence in cells with little data.
- History **does not decay** in 1.0. A slow-forgetting variant (e.g. halving
  every 6 months) is under discussion so it can adapt to regulation changes.

### 4.4 Device reputation

- Every device starts with `rep = 1`.
- A `confirm` from *another* device on the latest `free`/`leaving` in the cell:
  `rep += 0.10`; a `deny`: `rep −= 0.15`. Bounds `[0.2, 3]`.
- Passive reports (`auto: true`) are additionally multiplied by 0.6, because
  sensor-based detection has more false positives than a human pressing a
  button.
- There is no manual block list in 1.0; a spammer quickly hits 0.2 and becomes
  practically invisible. The per-IP rate limit (30/min) also caps volume.

### 4.5 What is NOT stored

| information                     | where it ends up                              |
|---------------------------------|-----------------------------------------------|
| exact lat/lon                   | discarded after `cellId()`, never on disk     |
| the device id                   | only a SHA-256 hash truncated to 16 hex chars |
| the IP address                  | memory only, for rate limiting                |
| name, e-mail, phone, account    | do not exist                                  |
| the "where did I park" position | only `localStorage` in the browser            |
| passive-detection tracks        | never leave the phone; only the cell is sent  |

## 5. Real-time transport: why SSE and not WebSocket

- The server has no dependencies; SSE is plain HTTP, implementable in 20 lines
  with Node's `http`, no binary handshake.
- The stream is **one-way** (server → client); reports go through ordinary
  `POST`. We do not need duplex.
- `EventSource` reconnects automatically in the browser (`retry: 5000`).
- It passes through any HTTP/1.1 proxy with `proxy_buffering off`; no
  `Upgrade` needed.
- The `: ping` comment every 25 s keeps the connection alive through NATs and
  load balancers.
- `bbox` filtering happens server-side, so a phone receives events only for the
  visible area, not the whole city.

## 6. Passive detection (in the browser)

Runs exclusively on the phone, only if the user turns it on:

```
watchPosition (high accuracy)
      │
      ▼
 speed (m/s, from GPS or Δposition/Δt)
      │
      ├─ > 4 m/s for ≥ 20 s                     → state: DRIVING
      ├─ < 0.5 m/s for ≥ 90 s after DRIVING     → event: PARKED
      │                                            (POST taken, auto:true; save position locally)
      ├─ 0.8–2.5 m/s for ≥ 30 s after PARKED,
      │  > 40 m from the saved position         → state: WALKING (nothing sent)
      └─ DRIVING again, starting < 30 m from
         the parked position                    → event: LEFT
                                                  (POST leaving, auto:true)
```

Thresholds are conservative: we would rather miss events than send false
positives (hence the 0.6 factor). None of this track is sent; only the cell id
and the type leave the phone.

## 7. Persistence

- A single JSON file, rewritten atomically every 15 s **if** `dirty`.
- On `SIGINT`/`SIGTERM` it saves before exiting (which is why the Dockerfile
  starts `node` directly rather than through `npm`, so the signal reaches the
  process).
- Clean-up: events > 1 h and devices unseen for 90 days are not written; cells
  with neither events nor history are dropped from memory on every 25 s tick.
- Estimated size: ~1 KB per active cell (history + a few events). All of
  central Bucharest (~20,000 cells with data) ≈ 20 MB — fits comfortably in
  memory and on disk; no database needed in 1.0.

## 8. Offline mode (no server)

The app embeds the same score and history logic in JavaScript:

- own reports are added to a local `Map` with the same weights;
- hour-of-week history is kept in `localStorage` (a serialised `Uint16Array`
  per cell);
- when the user configures a server, reports made offline are sent on
  reconnection (a queue in `localStorage`) and the map is completed with the
  server's data.

Obviously, without a server you only see what you reported yourself — useful
as a personal "memory" of the streets you park on often, not as a community map.

## 9. Security and abuse

| risk                                   | measure                                                    |
|----------------------------------------|------------------------------------------------------------|
| report flooding                        | 30/min/IP in Node; optional 60/min/IP in nginx             |
| repeated false reports                 | reputation drops to 0.2 after ~6 `deny`; duplicates within 20 s ignored |
| huge request body                      | 16 KB limit, connection destroyed                          |
| `bbox` covering the globe              | 0.25 deg² limit                                            |
| path traversal on static files         | `path.normalize` + prefix check → 403                      |
| personal-data exposure                 | there is no personal data (see §4.5)                       |
| SSE held open forever                  | ping every 25 s; nginx `proxy_read_timeout 1h` reconnects  |

There is no authentication: LIBER assumes a community parking map is not a
valuable enough target for sophisticated attacks, and the scoring formula
(decay + reputation + confirmations) is designed to be *noise-resilient*, not
*impenetrable*. If a server becomes the target of sustained abuse, the operator
can put a WAF in front or require signed `device` values — a topic for 2.0.

## 10. Scaling

A single Node process comfortably handles:

- tens of thousands of cells in memory;
- a few thousand simultaneous SSE connections (each an idle socket + ~1 KB);
- hundreds of reports per second (each is O(events in cell) ≤ 200).

For more: several processes behind nginx with `ip_hash` (SSE must stay on the
same process) and a republishing channel between them — or the federation on
the roadmap, which solves the same problem at city level.

## 11. Federation (roadmap)

The idea: every server exposes `/api/export` (already there) and a global SSE
stream. An "aggregator" server subscribes to several servers and re-emits cell
summaries to its clients with a source prefix. The app receives a list of
servers and merges the cells (max score by modulus, histories summed). No new
protocol is needed — just the same API read in the other direction.

## 12. Code conventions

- One file per component; no build, no transpilation, no dependencies.
  `node server/server.js` and `index.html` are all it takes.
- Comments in Romanian in the server (primary audience), API and identifiers
  in English (interoperability).
- Apache-2.0 licence, licence header in every source file.
