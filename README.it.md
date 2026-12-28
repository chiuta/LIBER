[English](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [**Italiano**](README.it.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — dov'è un parcheggio libero *adesso*?

**Versione: 1.0.0 · Ultimo aggiornamento: 29 dicembre 2026**

LIBER è una mappa comunitaria dei parcheggi, con un modo sperimentale per dire agli altri automobilisti dove un posto è *probabilmente* libero. Copre **la Romania, gli altri paesi dello Spazio economico europeo e la Svizzera**.

- Le posizioni dei parcheggi vengono da **OpenStreetMap**. Fuori dalla Romania sono circa **2,56 milioni**, aggiornate ogni settimana (dati del 29 dicembre 2026).
- Nel SEE e in Svizzera puoi anche cercare le città (GeoNames, CC BY 4.0), vedere le zone di sosta pubblicate da oltre 120 comuni e, in alcuni luoghi, i posti liberi in tempo reale con l'ora della misura.
- Per la maggior parte (**circa il 72%** fuori dalla Romania) la **tariffa è sconosciuta**. I dati sono parziali e non ufficiali: controlla i cartelli.
- **I posti liberi in tempo reale dipendono interamente dalle segnalazioni degli utenti.** Dove nessuno segnala, non c’è nulla in diretta.
- **Solo per la Romania:** dati per distretto, tratti di strada a pagamento, regole dei settori di Bucarest e informazioni locali sul pagamento.
- L’Irlanda del Nord è inclusa (tramite l’estratto dell’Irlanda); i territori francesi d’oltremare no.

Il sito pubblicato accetta segnalazioni di rete solo nella zona della mappa (un rettangolo da 27° a 81° N e da 32° O a 35° E); un server proprio le accetta ovunque.

È composta da due parti che funzionano anche da sole:

- **`public/index.html`** — una progressive web app (PWA) in un solo file: una
  mappa, tre grandi pulsanti, un rilevatore passivo opzionale, otto lingue, un
  pannello di accessibilità, aggiornamento automatico. Funziona offline e senza
  alcun server (solo cronologia locale), oppure si collega a un server LIBER a
  scelta.
- **`server/server.js`** — un server Node.js ≥ 24 **senza dipendenze** che
  raccoglie segnalazioni anonime, assegna un punteggio a ogni cella della mappa,
  invia aggiornamenti in diretta tramite Server-Sent Events e conserva una
  cronologia settimanale per le previsioni.

Licenza: **Apache-2.0**. Autore: **Alexio**. Trade-free: niente pubblicità,
niente account, niente tracciamento, niente dati in vendita.

---

## Il problema

Bucarest ha ben oltre un milione di auto e molti meno posti. Le app di
parcheggio servono soprattutto a **pagare**. Alcune città mostrano i posti
liberi nei parcheggi che gestiscono (per esempio a sbarra); per la strada
l’informazione di solito manca.

LIBER è prima di tutto una **mappa libera dei parcheggi in Romania, nel SEE e in Svizzera**, con
gratis e a pagamento dove noto. Le segnalazioni di posti liberi tra
automobilisti sono un **esperimento**: funzionano solo dove segnalano in
abbastanza, e una singola segnalazione anonima è “non confermata”.

Il sito pubblicato non ha un server: niente conferma, smentita o reputazione (descritte sotto solo per il server proprio); una cella si colora solo da due segnalazioni di rete. Rende i falsi più difficili, non li impedisce.

## Come funziona

1. **Celle.** La mappa è suddivisa in una griglia di celle di `0,0005°` — circa
   **55 m nord–sud × 37 m est–ovest** a Bucarest, cioè un lato corto di isolato
   o 8–10 posti paralleli. LIBER non memorizza mai coordinate esatte, solo l'id
   della cella (`<indiceLat>_<indiceLon>`).
2. **Segnalazioni attive.** Tre pulsanti:
   - **Sto partendo** (`leaving`) — stai andando verso l'auto; il posto si libera
     tra un minuto o due.
   - **Posto libero qui** (`free`) — vedi un posto vuoto.
   - **Ho parcheggiato** (`taken`) — il posto è ora occupato; l'app ricorda anche
     dove hai lasciato l'auto («Dove ho parcheggiato?»).
   Chiunque nelle vicinanze può **confermare** o **smentire** una segnalazione,
   alimentando la reputazione di chi l'ha inviata.
3. **Rilevamento passivo (opt-in).** Se lo consenti, l'app osserva il movimento
   del telefono: guida, poi sosta prolungata → *parcheggiato*; sosta
   prolungata, poi allontanamento a passo d'uomo → *posto liberato*. Le
   segnalazioni passive sono inviate con `auto: true` e valgono il 60 % di una
   manuale. Nulla esce dal telefono finché non attivi l'opzione.
4. **Decadimento esponenziale.** Ogni segnalazione ha un peso (`free` +1,
   `leaving` +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), moltiplicato per la
   reputazione dell'autore, e svanisce come `e^(−Δt/τ)` con **τ = 5 minuti**. Il
   *punteggio live* di una cella è la somma delle sue segnalazioni in
   dissolvenza: verde = probabilmente libera, rosso = probabilmente occupata,
   grigio = nessun dato recente. Gli eventi più vecchi di un'ora vengono
   dimenticati.
5. **Cronologia settimanale.** Ogni segnalazione incrementa anche uno dei 168
   contenitori «ora della settimana» (libero o occupato) della cella, nel fuso
   `Europe/Bucharest`. Dove non ci sono dati live, la mappa mostra la
   probabilità storica per *quest'ora di questo giorno della settimana* (stima
   di Laplace), attenuata per indicare che è una previsione, non
   un'osservazione.
6. **Push live.** I client si iscrivono a `/api/stream` (SSE) per l'area
   visibile della mappa e ricevono ogni nuova segnalazione entro poche centinaia
   di millisecondi.

## Privacy

- **Niente account, niente login, niente e-mail, niente numero di telefono.**
- **Nessuna coordinata esatta viene memorizzata.** Il server riceve `lat/lon`,
  le converte in id di cella e scarta le coordinate.
- Il client genera un id dispositivo casuale, conservato solo sul telefono; il
  server ne tiene un **hash SHA-256 troncato**, usato solo per reputazione ed
  eliminazione dei duplicati. Gli IP servono al rate limiting, in memoria, e non
  vengono mai scritti su disco.
- Gli hash dei dispositivi non visti da 90 giorni vengono eliminati. Gli eventi
  live vengono eliminati dopo un'ora. Ciò che resta è un istogramma settimanale
  per cella — che è lo scopo, e non contiene alcuna persona.
- Il rilevamento passivo è **disattivato per impostazione predefinita** e gira
  interamente sul telefono.
- La posizione «Dove ho parcheggiato?» è salvata solo nella memoria locale del
  browser e non viene mai inviata.

## Avvio rapido

### Avviare il server

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

Tutto qui. Non c'è `npm install` perché non ci sono dipendenze. Richiede
**Node.js 24 o più recente** (`node --version`).

### Modalità demo (dati simulati)

```bash
npm run demo             # LIBER_DEMO=1 — segnalazioni finte intorno a Piața Universității
```

Apri <http://localhost:8787>, ingrandisci sul centro di Bucarest e guarda le
celle cambiare colore ogni pochi secondi. Non usare mai la modalità demo in
produzione.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# oppure
docker compose up -d
```

### systemd (server dedicato)

Vedi i commenti in cima a [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) e il reverse proxy nginx
con supporto SSE in [`deploy/nginx.conf`](deploy/nginx.conf).
Su YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md) (in rumeno).

### Solo l'app, senza server

Apri direttamente `public/index.html` o installala da <https://liber.fediverse.ro>.
Senza server funziona comunque: le segnalazioni restano locali, la cronologia
settimanale si costruisce nel browser e più tardi puoi puntarla a qualsiasi
server dal pannello impostazioni.

## Variabili d'ambiente

| Variabile         | Predefinito        | Significato                                                       |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | Porta TCP                                                         |
| `HOST`            | `0.0.0.0`          | Indirizzo di ascolto (`127.0.0.1` dietro un reverse proxy)        |
| `LIBER_DATA`      | `<repo>/data`      | Cartella di `liber-data.json`                                     |
| `LIBER_PUBLIC`    | `<repo>/public`    | Cartella dell'app statica                                         |
| `LIBER_CELL_DEG`  | `0.0005`           | Dimensione della cella in gradi                                   |
| `LIBER_TAU`       | `300`              | Costante di decadimento τ, in secondi                             |
| `LIBER_MAX_AGE`   | `3600`             | Secondi dopo i quali un evento live viene dimenticato             |
| `LIBER_DEMO`      | non impostata      | `1` = genera segnalazioni simulate intorno a Piața Universității  |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Tutte le risposte sono JSON con `Access-Control-Allow-Origin: *`. Riferimento
completo con esempi `curl`: [`docs/API.md`](docs/API.md).

| Metodo | Percorso                 | Scopo                                                                   |
|--------|--------------------------|-------------------------------------------------------------------------|
| GET    | `/`                      | L'app (`public/index.html`)                                             |
| GET    | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET    | `/api/cells?bbox=s,w,n,e`| Celle nel rettangolo con `score`, `n`, `last`, `pred`, `predN`          |
| GET    | `/api/cell/:id`          | Una cella: riepilogo, confini, ultimi 30 eventi, cronologia 336         |
| POST   | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET    | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, poi un `report` per ogni nuova segnalazione|
| GET    | `/api/stats`             | Contatori pubblici                                                      |
| GET    | `/api/export`            | Istantanea anonima di tutte le celle con cronologia (open data)         |
| GET    | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Limiti: 30 segnalazioni per IP al minuto (HTTP 429), corpo della richiesta di
16 KB, area del bbox ≤ 0,25 gradi², una segnalazione identica dallo stesso
dispositivo nella stessa cella entro 20 s viene ignorata (HTTP 202, `reason:
"duplicate"`).

## PWA / offline

`public/` contiene il manifest web e un service worker: l'app si installa nella
schermata iniziale (Android, iOS, desktop) e si apre senza rete. Le tessere della
mappa hanno bisogno di connessione; tutto il resto — cronologia, posizione
dell'auto, interfaccia — è locale. All'avvio l'app controlla `version.json`
sulla propria origine e si ricarica quando viene pubblicata una versione più
recente (aggiornamento automatico).

## Struttura del progetto

```
LIBER/
├── server/server.js          # tutto il server, zero dipendenze
├── public/index.html         # tutta l'app, un solo file
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, note YunoHost
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: test, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 lingue), LICENSE, NOTICE, CHANGELOG.md
```

## Roadmap

- **Sensori e telecamere comunali.** Un importatore per i flussi di occupazione
  dei parcheggi a sbarra del comune e dei settori e, dove esistono, dei sensori a
  bordo strada — lo stesso `/api/report` con un `device` fidato.
- **Import di dati aperti.** Caricare l'elenco ufficiale delle aree di sosta
  pubbliche a pagamento (zone a linee blu, tariffe, app dei settori) come livello
  di riferimento, per sapere *come* pagare una volta parcheggiato.
- **Federazione.** Più server LIBER (uno per città, uno per comunità) che si
  scambiano riepiloghi di celle, così che una sola app possa mostrarli tutti.
- **Widget nativi.** Widget per la schermata iniziale di Android e iOS con le
  celle probabilmente libere più vicine, alimentati dalla stessa API.
- **Aggregazione per tratto di strada.** Raggruppare le celle lungo una strada
  per una panoramica più pulita quando si riduce lo zoom.

Idee e pull request sono benvenute.

## Licenza

Apache License 2.0 — vedi [`LICENSE`](LICENSE) e [`NOTICE`](NOTICE).
Mappa: © contributori OpenStreetMap (ODbL). Libreria mappe: Leaflet (BSD-2-Clause).

## Autore

**Alexio** — parte della collezione *fără frontiere* / trade-free di app in un
solo file su <https://chiuta.ro>.

Se LIBER ti ha risparmiato un giro dell'isolato: <https://buymeacoffee.com/echo.of.the.strings>
