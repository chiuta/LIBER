# LIBER — arhitectura

*[English version: ARCHITECTURE.md](ARCHITECTURE.md)*

Versiunea 1.0.0 · 27 decembrie 2026

## 1. Ideea într-o frază

Nimeni nu are senzori în fiecare bordură din București, dar în fiecare clipă
cineva tocmai a parcat și cineva tocmai pleacă. LIBER transformă aceste două
gesturi — plus mișcarea telefonului, dacă utilizatorul o permite — într-o hartă
cu celule colorate care se stinge singură în câteva minute și care își amintește,
săptămână de săptămână, cum arăta la aceeași oră.

## 2. Componentele

```
┌────────────────────────────────────────────────────────────────────────────┐
│  TELEFON / BROWSER                        public/index.html (PWA, 1 fișier) │
│                                                                            │
│   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌────────────┐  │
│   │ Hartă Leaflet│   │ 3 butoane    │   │ Detector     │   │ Istoric    │  │
│   │ + grilă de   │   │ Plec acum    │   │ pasiv        │   │ local      │  │
│   │ celule       │   │ Loc liber    │   │ (opt-in,     │   │ (fără      │  │
│   │              │   │ Am parcat    │   │ watchPosition│   │ server)    │  │
│   └──────┬───────┘   └──────┬───────┘   └──────┬───────┘   └─────┬──────┘  │
│          │  GET /api/cells  │ POST /api/report │ POST (auto:true)│          │
│          │  EventSource     │                  │                 │          │
└──────────┼──────────────────┼──────────────────┼─────────────────┼──────────┘
           │                  │                  │                 │ localStorage
           ▼                  ▼                  ▼                 ▼
┌────────────────────────────────────────────────────────────────────────────┐
│  SERVER                                server/server.js (Node ≥ 24, 0 deps) │
│                                                                            │
│   rate-limit/IP ─► validare ─► cellId(lat,lon) ─► applyReport()            │
│                                      │                 │                    │
│                       coordonatele   │                 ├─► cells[id].events │
│                       sunt aruncate  │                 ├─► cells[id].hist   │
│                                      │                 ├─► devices[hash].rep│
│                                      │                 └─► broadcast(SSE)   │
│                                      ▼                                     │
│   ┌──────────────────────────────────────────────────────────────────────┐ │
│   │ Map<cellId, { events[≤200], hist Uint16Array(336), last }>           │ │
│   │ Map<devHash, { rep ∈ [0.2,3], n, last }>                             │ │
│   │ Set<clientSSE { res, bbox }>                                         │ │
│   └──────────────────────────────────────────────────────────────────────┘ │
│            │ la 15 s, dacă s-a schimbat ceva, și la SIGTERM                │
│            ▼                                                               │
│   data/liber-data.json  (scriere atomică: .tmp + rename)                   │
└────────────────────────────────────────────────────────────────────────────┘
           ▲
           │ opțional: nginx (TLS, proxy_buffering off pentru /api/stream)
           │ opțional: Docker / systemd / YunoHost
```

Cele două componente sunt independente:

- aplicația merge **fără server** (raportările și istoricul rămân în
  `localStorage`, scorul se calculează în browser cu aceeași formulă);
- serverul merge **fără aplicația noastră** (orice client HTTP poate raporta și
  asculta; API-ul este deschis, CORS `*`).

## 3. Fluxul unei raportări, pas cu pas

```
 utilizator apasă „Loc liber aici”
        │
        ▼
 browser: navigator.geolocation → lat, lon (precizie ±5–30 m)
        │
        ▼
 POST /api/report { lat, lon, type:"free", device:"<id aleatoriu local>" }
        │
        ▼
 server: rateOk(ip)?            ──nu──► 429
        │ da
        ▼
 server: type ∈ WEIGHTS?        ──nu──► 400
        │ da
        ▼
 server: id = cellId(lat, lon)  (lat/lon NU se mai folosesc după acest pas)
        │
        ▼
 server: dev = sha256(device)[0:16]
        │
        ▼
 applyReport():
   • duplicat (același dev, celulă, tip, < 20 s)?  ──da──► 202 duplicate
   • w = WEIGHTS[type] × (auto ? 0.6 : 1) × devices[dev].rep
   • cells[id].events.push({ t, type, w, dev })          (max 200)
   • cells[id].hist[bucket(t)] += 1   (partea „liber” sau „ocupat”)
   • dacă type ∈ {confirm, deny}: ajustează rep-ul autorului ultimului
     free/leaving din celulă (+0.10 / −0.15, limitat la [0.2, 3])
   • dirty = true
        │
        ▼
 summarize(id) → { score, n, last, pred, predN }
        │
        ├──► răspuns 200 { ok:true, cell:{…} }
        │
        └──► broadcast SSE către clienții al căror bbox conține celula
                   │
                   ▼
            fiecare browser abonat: actualizează culoarea celulei
            și pornește animația de stingere locală (exp(−Δt/τ))
```

## 4. Modelul de date

### 4.1 Celula

- **Dimensiune**: `CELL_DEG = 0.0005°`. La latitudinea Bucureștiului (~44,4°):
  `0.0005° × 111,32 km ≈ 55,7 m` pe N–S și
  `0.0005° × 111,32 km × cos(44,4°) ≈ 39,8 m` pe E–V. În practică: o latură
  scurtă de stradă, 8–10 locuri paralele.
- **Identificator**: `floor(lat/CELL_DEG) + "_" + floor(lon/CELL_DEG)`.
  Este singurul lucru legat de poziție pe care serverul îl păstrează.
- **De ce o grilă și nu segmente de stradă?** Grila nu are nevoie de date
  cartografice (fără import OSM, fără geocodare), funcționează identic în orice
  oraș și se calculează în O(1). Agregarea pe segmente de stradă este în foaia de
  parcurs, ca strat de prezentare peste aceleași celule.

### 4.2 Scorul live (decădere exponențială)

```
score(t) = Σᵢ wᵢ · e^(−(t − tᵢ)/τ),   τ = 300 s,  limitat la [−3, 3]
```

| după  | un raport „liber” mai valorează |
|-------|--------------------------------:|
| 0 s   | 100 %                           |
| 1 min | 82 %                            |
| 5 min | 37 %                            |
| 10 min| 14 %                            |
| 23 min| < 1 % (ignorat: prag 0,01)      |

De ce exponențială și nu „valabil 5 minute, apoi dispare”? Pentru că adevărul
despre un loc de parcare se degradează continuu, nu brusc; un loc liber raportat
acum 4 minute în centru are, realist, șanse mici să mai fie liber, iar culoarea
trebuie să spună asta. În plus, suma ponderată face ca două raportări
contradictorii să se anuleze natural, iar confirmările să întărească.

### 4.3 Istoricul (ora săptămânii)

- 168 de găleți × 2 (liber / ocupat) = `Uint16Array(336)` per celulă, 672 de
  octeți.
- Găleata = `ziuaSăptămânii × 24 + ora`, calculată în `Europe/Bucharest`
  (corect inclusiv la trecerea la ora de vară/iarnă, pentru că folosim
  `Intl.DateTimeFormat`, nu offset-uri fixe).
- Predicția = estimare Laplace `(liber + 1) / (liber + ocupat + 2)`: cu zero
  date dă 0,5 (necunoscut), cu o singură raportare „liber” dă 0,67, nu 1,0 —
  evită supraîncrederea în celule cu puține date.
- Istoricul **nu decade** în versiunea 1.0. O variantă cu uitare lentă (de ex.
  înjumătățire la 6 luni) este în discuție, ca să se adapteze la schimbări de
  regulament.

### 4.4 Reputația dispozitivelor

- Fiecare dispozitiv pornește cu `rep = 1`.
- Un `confirm` de la *alt* dispozitiv pe ultimul `free`/`leaving` din celulă:
  `rep += 0.10`; un `deny`: `rep −= 0.15`. Limite `[0.2, 3]`.
- Raportările pasive (`auto: true`) se înmulțesc suplimentar cu 0,6, pentru că
  detecția din senzori are mai multe fals-pozitive decât un om care apasă un
  buton.
- Nu există listă de blocare manuală în 1.0; un spammer ajunge rapid la 0,2 și
  devine practic invizibil. Rate-limit-ul pe IP (30/min) limitează și volumul.

### 4.5 Ce NU se stochează

| informație                      | unde ajunge                                   |
|---------------------------------|-----------------------------------------------|
| lat/lon exacte                  | aruncate după `cellId()`, niciodată pe disc   |
| id-ul de dispozitiv             | doar hash SHA-256 trunchiat la 16 hex         |
| adresa IP                       | doar în memorie, pentru rate-limit            |
| nume, e-mail, telefon, cont     | nu există                                     |
| poziția „unde am parcat”        | doar `localStorage` în browser                |
| traseele din detecția pasivă    | nu părăsesc telefonul; se trimite doar celula |

## 5. Transportul în timp real: de ce SSE și nu WebSocket

- Serverul nu are dependențe; SSE este HTTP simplu, implementabil în 20 de
  linii cu `http` din Node, fără handshake binar.
- Fluxul este **unidirecțional** (server → client); raportările merg prin
  `POST` obișnuit. Nu avem nevoie de duplex.
- `EventSource` are reconectare automată în browser (`retry: 5000`).
- Trece prin orice proxy HTTP/1.1 cu `proxy_buffering off`; nu are nevoie de
  `Upgrade`.
- Comentariul `: ping` la 25 s ține conexiunea vie prin NAT-uri și
  load-balancere.
- Filtrarea pe `bbox` se face pe server, deci un telefon nu primește evenimente
  din tot orașul, doar din zona vizibilă.

## 6. Detecția pasivă (în browser)

Rulează exclusiv pe telefon, doar dacă utilizatorul o activează:

```
watchPosition (high accuracy)
      │
      ▼
 viteză (m/s, din GPS sau din Δpoziție/Δt)
      │
      ├─ > 4 m/s timp de ≥ 20 s                → stare: CONDUC
      ├─ < 0,5 m/s timp de ≥ 90 s după CONDUC  → eveniment: AM PARCAT
      │                                            (POST taken, auto:true; salvează poziția local)
      ├─ 0,8–2,5 m/s timp de ≥ 30 s după PARCAT,
      │  la > 40 m de poziția salvată          → stare: PE JOS (nimic trimis)
      └─ CONDUC din nou, pornind de la < 30 m
         de poziția parcată                    → eveniment: AM PLECAT
                                                 (POST leaving, auto:true)
```

Pragurile sunt conservatoare: preferăm să ratăm evenimente decât să trimitem
fals-pozitive (de aceea și factorul 0,6). Nimic din acest traseu nu se trimite;
pleacă doar id-ul celulei și tipul.

## 7. Persistența

- Un singur fișier JSON, rescris atomic la 15 s **dacă** `dirty`.
- La `SIGINT`/`SIGTERM` se salvează sincron înainte de ieșire (de aceea
  Dockerfile-ul pornește `node` direct, nu prin `npm`, ca semnalul să ajungă la
  proces).
- Curățare: evenimentele > 1 h și dispozitivele nevăzute 90 de zile nu se mai
  scriu; celulele fără evenimente și fără istoric sunt șterse din memorie la
  fiecare tick de 25 s.
- Dimensiune estimată: ~1 KB per celulă activă (istoric + câteva evenimente).
  Tot centrul Bucureștiului (~20 000 de celule cu date) ≈ 20 MB — încape lejer în
  memorie și pe disc; nu avem nevoie de bază de date în 1.0.

## 8. Mod offline (fără server)

Aplicația conține aceeași logică de scor și istoric în JavaScript:

- raportările proprii se adaugă într-un `Map` local cu aceleași greutăți;
- istoricul pe ora săptămânii se ține în `localStorage` (`Uint16Array`
  serializat per celulă);
- când utilizatorul configurează un server, raportările făcute offline se trimit
  la reconectare (coadă în `localStorage`), iar harta se completează cu datele
  serverului.

Evident, fără server vezi doar ce ai raportat tu — util ca „memorie” personală a
străzilor pe care parchezi des, nu ca hartă comunitară.

## 9. Securitate și abuz

| risc                                   | măsură                                                     |
|----------------------------------------|------------------------------------------------------------|
| inundare cu raportări                  | 30/min/IP la nivel Node; 60/min/IP opțional în nginx       |
| raportări false repetate               | reputația scade la 0,2 după ~6 `deny`; duplicatele în 20 s sunt ignorate |
| corp de cerere uriaș                   | limită 16 KB, conexiunea e tăiată                          |
| `bbox` pe tot globul                   | limită 0,25 deg²                                           |
| path traversal pe fișierele statice    | `path.normalize` + verificare prefix → 403                 |
| expunere de date personale             | nu există date personale (vezi §4.5)                       |
| SSE ținut deschis la infinit           | ping la 25 s; nginx `proxy_read_timeout 1h` reconectează   |

Nu există autentificare: LIBER presupune că o hartă comunitară de parcări nu e o
țintă suficient de valoroasă pentru atacuri sofisticate, iar formula de scor
(decădere + reputație + confirmări) e proiectată să fie *rezilientă la zgomot*,
nu *impenetrabilă*. Dacă un server devine ținta unui abuz susținut, operatorul
poate pune în față un WAF sau poate cere `device` semnat — subiect pentru 2.0.

## 10. Scalare

Un singur proces Node ține confortabil:

- zeci de mii de celule în memorie;
- câteva mii de conexiuni SSE simultane (fiecare e un socket inactiv + ~1 KB);
- sute de raportări pe secundă (fiecare e O(evenimente din celulă) ≤ 200).

Pentru mai mult: mai multe procese în spatele nginx cu `ip_hash` (SSE trebuie să
rămână pe același proces) și un canal de republicare între ele — sau federarea
din foaia de parcurs, care rezolvă aceeași problemă la nivel de oraș.

## 11. Federare (foaie de parcurs)

Ideea: fiecare server publică `/api/export` (deja există) și un flux SSE global.
Un server „agregator” se abonează la mai multe servere și re-emite rezumatele de
celule clienților săi, cu un prefix de sursă. Aplicația primește o listă de
servere și unește celulele (scorul maxim în modul, istoricul însumat). Nu e
nevoie de protocol nou — doar de același API citit în sens invers.

## 12. Convenții de cod

- Un singur fișier pe componentă; fără build, fără transpilare, fără
  dependențe. `node server/server.js` și `index.html` sunt tot ce trebuie.
- Comentarii în română în server (publicul principal), API și identificatori în
  engleză (interoperabilitate).
- Licență Apache-2.0, antet de licență în fiecare fișier sursă.
