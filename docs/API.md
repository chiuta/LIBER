# LIBER — API reference

Version 1.0.0 · Server: `server/server.js` (Node.js ≥ 24, no dependencies)

All endpoints are unauthenticated. Every JSON response carries
`Access-Control-Allow-Origin: *` and `Cache-Control: no-store`, so any web page
or app can talk to any LIBER server. Preflight `OPTIONS` requests are answered
with `204` for `GET` and `POST` with a `Content-Type` header.

Base URL in the examples: `http://localhost:8787` (replace with your server).

---

## Concepts

### Cell id

A cell is a square of the lat/lon grid with side `cellDeg` (default `0.0005°`).
Its id is

```
<floor(lat / cellDeg)>_<floor(lon / cellDeg)>
```

For Piața Universității (`44.4361, 26.1027`) with `cellDeg = 0.0005`:

```
floor(44.4361 / 0.0005) = 88872
floor(26.1027 / 0.0005) = 52205
id = "88872_52205"
```

The cell's bounds are `[a·cellDeg, (a+1)·cellDeg)` × `[b·cellDeg, (b+1)·cellDeg)`.
Ids match the regular expression `^-?\d+_-?\d+$`.

### Report types and weights

| `type`     | weight | meaning                                              |
|------------|-------:|------------------------------------------------------|
| `free`     | +1.0   | an empty spot is visible here                        |
| `leaving`  | +0.7   | the reporter is about to vacate a spot here          |
| `taken`    | −1.0   | the reporter just occupied a spot here               |
| `confirm`  | +0.5   | someone else's `free`/`leaving` report was accurate  |
| `deny`     | −0.5   | someone else's `free`/`leaving` report was wrong     |

The effective weight stored is `weight × (auto ? 0.6 : 1) × reputation`, where
`reputation ∈ [0.2, 3]` is the reporter's device reputation (starts at 1).

### Live score

```
score(cell, now) = Σ  w_i · exp(−(now − t_i) / τ)       for events with exp(…) > 0.01
```

clamped to `[−3, 3]`. `τ` is `LIBER_TAU` (default 300 s). Events older than
`LIBER_MAX_AGE` (default 3600 s) are pruned; a cell keeps at most 200 events.

Reading the score: `> 0` probably free, `< 0` probably taken, `≈ 0` or `n = 0`
no live signal. The magnitude is confidence, not a count of spots.

### Hour-of-week history

Each cell keeps 336 unsigned 16-bit counters: indices `0..167` count *free*
signals (`free`, `leaving`, `confirm`) and `168..335` count *taken* signals
(`taken`, `deny`) per hour of the week. Bucket index:

```
bucket = weekday × 24 + hour          weekday: Mon = 0 … Sun = 6
```

evaluated in the `Europe/Bucharest` time zone. The prediction for a bucket is a
Laplace estimate of the free ratio:

```
pred = (free + 1) / (free + taken + 2)        predN = free + taken
```

`pred` is `null` when `predN = 0`.

### Device hash

Clients may send a `device` string (a random id they generated once and stored
locally). The server stores only the first 16 hex characters of its SHA-256.
Without `device`, the client IP is hashed instead (less precise behind NAT).

---

## Endpoints

### `GET /health`

Liveness probe. Also used by Docker's `HEALTHCHECK` and the CI smoke test.

```bash
curl -s http://localhost:8787/health
```

```json
{ "ok": true, "cells": 412, "clients": 3, "uptime": 86402.5 }
```

### `GET /api/version`

```bash
curl -s http://localhost:8787/api/version
```

```json
{ "app": "LIBER", "version": "1.0.0", "cellDeg": 0.0005, "tau": 300, "demo": false }
```

Clients use `cellDeg` to draw the grid and `tau` to animate the fade locally
between SSE updates.

### `GET /api/cells?bbox=s,w,n,e`

Cells inside a bounding box that have either live events or history.

| query  | required | format                                       |
|--------|----------|----------------------------------------------|
| `bbox` | yes      | `south,west,north,east` in decimal degrees   |

Limits: `(n − s) × (e − w) ≤ 0.25` deg² (about 50 × 40 km at Bucharest);
larger boxes get `400 { "error": "bbox too large" }`.

```bash
curl -s "http://localhost:8787/api/cells?bbox=44.43,26.09,44.44,26.11"
```

```json
{
  "now": 1798713600000,
  "bucket": 157,
  "cellDeg": 0.0005,
  "cells": [
    { "id": "88872_52205", "score": 1.42,  "n": 3, "last": 1798713540000, "pred": 0.714, "predN": 12 },
    { "id": "88873_52205", "score": -0.87, "n": 2, "last": 1798713500000, "pred": null,  "predN": 0 },
    { "id": "88870_52210", "score": 0,     "n": 0, "last": 1798620000000, "pred": 0.25,  "predN": 6 }
  ]
}
```

| field   | meaning                                                              |
|---------|----------------------------------------------------------------------|
| `now`   | server time (ms since epoch) at which `score` was computed           |
| `bucket`| current hour-of-week bucket (0–167), the one used for `pred`         |
| `score` | live score, see above (3 decimals)                                   |
| `n`     | number of live events still contributing (`exp(…) > 0.01`)           |
| `last`  | timestamp of the most recent event in the cell (ms)                  |
| `pred`  | historical free probability for `bucket`, or `null`                  |
| `predN` | number of historical reports behind `pred`                           |

### `GET /api/cell/:id`

Everything about one cell.

```bash
curl -s http://localhost:8787/api/cell/88872_52205
```

```json
{
  "id": "88872_52205",
  "score": 1.42, "n": 3, "last": 1798713540000, "pred": 0.714, "predN": 12,
  "bounds": { "s": 44.436, "w": 26.1025, "n": 44.4365, "e": 26.103 },
  "events": [
    { "t": 1798713400000, "type": "taken",   "w": -1 },
    { "t": 1798713500000, "type": "free",    "w": 1 },
    { "t": 1798713540000, "type": "confirm", "w": 0.55 }
  ],
  "hist": [0, 0, 0, 1, 2, 0, …]
}
```

`events` is capped at the last 30 and never includes device hashes. `hist` has
exactly 336 integers (see *Hour-of-week history*). Unknown cell → `404`.

### `POST /api/report`

Submit one observation. Body: JSON, at most 16 KB.

| field    | type    | required | notes                                                        |
|----------|---------|----------|--------------------------------------------------------------|
| `type`   | string  | yes      | `free` · `taken` · `leaving` · `confirm` · `deny`            |
| `cell`   | string  | one of   | cell id, `^-?\d+_-?\d+$`                                     |
| `lat`, `lon` | number | one of | decimal degrees; converted to a cell id and discarded        |
| `device` | string  | no       | client-generated random id; hashed server-side               |
| `auto`   | boolean | no       | `true` for passive-detection reports (weight × 0.6)          |

By coordinates:

```bash
curl -s -X POST http://localhost:8787/api/report \
  -H 'Content-Type: application/json' \
  -d '{"lat":44.4361,"lon":26.1027,"type":"free","device":"c0ffee-1234"}'
```

By cell id, from passive detection:

```bash
curl -s -X POST http://localhost:8787/api/report \
  -H 'Content-Type: application/json' \
  -d '{"cell":"88872_52205","type":"leaving","device":"c0ffee-1234","auto":true}'
```

Responses:

| status | body                                              | when                                                       |
|-------:|---------------------------------------------------|------------------------------------------------------------|
| 200    | `{ "ok": true, "cell": { …summary… } }`           | accepted; `cell` is the updated summary (as in `/api/cells`)|
| 202    | `{ "ok": false, "reason": "duplicate" }`          | same device, same cell, same type within 20 s              |
| 400    | `{ "error": "bad json" }`                         | body is not JSON                                           |
| 400    | `{ "error": "type must be free\|taken\|leaving\|confirm\|deny" }` | unknown `type`                             |
| 400    | `{ "error": "cell or lat/lon required" }`         | neither a valid `cell` nor finite `lat`/`lon`              |
| 429    | `{ "error": "rate limit" }`                       | more than 30 reports from this IP in the last 60 s         |

Side effects of an accepted report:

1. the event is appended to the cell (weighted by reputation and `auto`);
2. the hour-of-week counter is incremented (free side or taken side);
3. for `confirm`/`deny`, the reputation of the device behind the most recent
   `free`/`leaving` event by *another* device in that cell is adjusted by
   +0.10 / −0.15 (clamped to `[0.2, 3]`);
4. a `report` message is pushed to every SSE subscriber whose `bbox` contains
   the cell (or who subscribed without a `bbox`).

### `GET /api/stream?bbox=s,w,n,e`

Server-Sent Events. `bbox` is optional; without it you receive every report on
the server.

```bash
curl -N "http://localhost:8787/api/stream?bbox=44.43,26.09,44.44,26.11"
```

```
retry: 5000

data: {"ev":"hello","clients":4,"now":1798713600000}

data: {"ev":"report","cell":"88872_52205","type":"free","auto":false,"id":"88872_52205","score":1.42,"n":3,"last":1798713540000,"pred":0.714,"predN":12}

: ping 1798713625000
```

| message       | fields                                                              |
|---------------|---------------------------------------------------------------------|
| `hello`       | `clients` (subscribers right now), `now`                            |
| `report`      | `cell`, `type`, `auto`, plus the full cell summary (`id`, `score`, `n`, `last`, `pred`, `predN`) |
| `: ping …`    | SSE comment every 25 s to keep proxies and browsers from timing out |

Browser usage:

```js
const es = new EventSource(`${server}/api/stream?bbox=${s},${w},${n},${e}`);
es.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.ev === 'report') updateCell(m);      // m.id, m.score, m.pred …
};
```

Re-subscribe (close and open a new `EventSource`) when the map viewport moves
outside the subscribed box. Behind nginx, `/api/stream` needs
`proxy_buffering off` and a long `proxy_read_timeout` (see `deploy/nginx.conf`).

### `GET /api/stats`

Public counters, safe to show on a status page.

```bash
curl -s http://localhost:8787/api/stats
```

```json
{ "cells": 412, "cellsLive": 37, "events": 141, "histReports": 9830,
  "devices": 256, "clients": 4, "version": "1.0.0" }
```

### `GET /api/export`

Full anonymous snapshot: every cell with its summary and 336-bucket history.
No events, no device hashes. Intended for open-data reuse, backups and
federation experiments.

```bash
curl -s http://localhost:8787/api/export -o liber-export.json
```

```json
{
  "exportedAt": 1798713600000,
  "cellDeg": 0.0005,
  "cells": {
    "88872_52205": { "id": "88872_52205", "score": 1.42, "n": 3, "last": …, "pred": 0.714, "predN": 12, "hist": [ … 336 … ] },
    …
  }
}
```

### `GET /` and static files

Anything that is not an API path is served from `LIBER_PUBLIC` (default
`public/`). `/` maps to `liber.html` with `Cache-Control: no-cache`; other
files get `public, max-age=3600`. Path traversal outside the public directory is
refused with `403`.

---

## Errors

Errors are JSON `{ "error": "<message>" }` with the HTTP status noted above.
Unhandled exceptions produce `500 { "error": "internal" }` and are logged to
stderr with the `[liber]` prefix.

## Rate limiting

- 30 `POST /api/report` per IP per rolling 60 s window (`429`).
- `X-Forwarded-For` is used only with `LIBER_TRUST_PROXY=1` (last entry, added by your reverse proxy); otherwise the socket address counts.
- Counters live in memory only.

## Persistence

State is written to `LIBER_DATA/liber-data.json` every 15 s when something
changed, and on `SIGINT`/`SIGTERM`. Writes are atomic (`.tmp` + rename).
Devices not seen for 90 days are not persisted. The file is plain JSON:

```json
{ "savedAt": …, "cells": { "<id>": { "events": [...], "hist": [...336...], "last": … } }, "devices": { "<hash>": { "rep": 1.1, "n": 42, "last": … } } }
```

## Environment variables

See the README table. The ones that change API semantics are `LIBER_CELL_DEG`
(cell size → cell ids), `LIBER_TAU` (score decay) and `LIBER_MAX_AGE` (event
retention). Changing `LIBER_CELL_DEG` on a server with existing data makes the
stored cell ids meaningless — export, wipe, and let the history rebuild.

## Demo mode

With `LIBER_DEMO=1` the server seeds ~240 fake reports around Piața
Universității at start and adds 6 more every 4 s from 40 fake devices.
`/api/version` reports `"demo": true` so clients can show a banner.

## Trusted feeds (roadmap)

Municipal sensors or barrier car-park counters can be fed through the same
`POST /api/report`, using a fixed `device` string per feed. Their reputation
grows automatically as other users confirm them. A future version will allow an
operator to pin a reputation for specific device hashes via configuration.
