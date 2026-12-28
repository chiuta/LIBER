[English](README.md) · [Română](README.ro.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [**Español**](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Magyar](README.hu.md)

# LIBER — ¿dónde hay un sitio para aparcar *ahora mismo*?

**Versión: 1.0.0 · Última actualización: 29 de diciembre de 2026**

LIBER es un mapa comunitario de aparcamientos, con una forma experimental de avisar a otros conductores de dónde hay *probablemente* un sitio libre. Cubre **Rumanía, los demás países del Espacio Económico Europeo y Suiza**.

- Las ubicaciones de los aparcamientos vienen de **OpenStreetMap**. Fuera de Rumanía hay unos **2,56 millones**, actualizados cada semana (cifras del 29 de diciembre de 2026).
- En el EEE y Suiza también puedes buscar ciudades (GeoNames, CC BY 4.0), ver las zonas de aparcamiento publicadas por más de 120 municipios y, en algunos lugares, las plazas libres en tiempo real con la hora de medición.
- En la mayoría (**alrededor del 72 %** fuera de Rumanía) la **tarifa es desconocida**. Los datos son parciales y no oficiales: mira las señales.
- **Los sitios libres en tiempo real dependen por completo de los avisos de los usuarios.** Donde nadie avisa, no hay nada en directo.
- **Solo para Rumanía:** datos por distrito, tramos de calle de pago, normas de los sectores de Bucarest e información local de pago.
- Irlanda del Norte está incluida (mediante el extracto de Irlanda); los territorios franceses de ultramar no.

El sitio publicado solo acepta avisos de la red dentro de la zona del mapa (un rectángulo de 27° a 81° N y de 32° O a 35° E); un servidor propio los acepta en cualquier lugar.

Consta de dos partes que también funcionan por separado:

- **`public/index.html`** — una aplicación web progresiva (PWA) en un solo
  archivo: un mapa, tres botones grandes, un detector pasivo opcional, ocho
  idiomas, un panel de accesibilidad, actualización automática. Funciona sin
  conexión y sin ningún servidor (solo historial local), o se conecta al
  servidor LIBER que elijas.
- **`server/server.js`** — un servidor Node.js ≥ 24 **sin dependencias** que
  recoge avisos anónimos, puntúa cada celda del mapa, envía actualizaciones en
  directo mediante Server-Sent Events y guarda un historial semanal para las
  predicciones.

Licencia: **Apache-2.0**. Autor: **Alexio**. Trade-free: sin anuncios, sin
cuentas, sin rastreo, sin datos en venta.

---

## El problema

Bucarest tiene bastante más de un millón de coches y muchas menos plazas. Las
aplicaciones de aparcamiento sirven sobre todo para **pagar**. Algunas ciudades
muestran las plazas libres de los aparcamientos que gestionan (por ejemplo, con
barrera); en la calle la información suele faltar.

LIBER es ante todo un **mapa libre del aparcamiento en Rumanía, el EEE y Suiza**, con gratuito y
de pago donde se sabe. Los avisos de sitios libres entre conductores son un
**experimento**: solo funcionan donde avisan suficientes personas, y un aviso
anónimo aislado aparece «sin confirmar».

El sitio publicado no tiene servidor: no hay confirmación, desmentido ni reputación (descritos abajo solo para el servidor propio); una celda se colorea a partir de dos avisos de la red. Dificulta los falsos, no los impide.

## Cómo funciona

1. **Celdas.** El mapa se divide en una cuadrícula de celdas de `0,0005°` —
   unos **55 m norte–sur × 37 m este–oeste** en Bucarest, es decir, un lado
   corto de manzana u 8–10 plazas en línea. LIBER nunca guarda coordenadas
   exactas, solo el id de la celda (`<índiceLat>_<índiceLon>`).
2. **Avisos activos.** Tres botones:
   - **Me voy** (`leaving`) — vas andando hacia el coche; la plaza se libera en
     uno o dos minutos.
   - **Sitio libre aquí** (`free`) — ves una plaza vacía.
   - **He aparcado** (`taken`) — la plaza está ahora ocupada; la app también
     recuerda dónde dejaste el coche («¿Dónde aparqué?»).
   Cualquiera que esté cerca puede **confirmar** o **desmentir** un aviso, lo
   que alimenta la reputación de quien lo envió.
3. **Detección pasiva (opcional).** Si lo permites, la app observa el movimiento
   del teléfono: conducir y luego parada prolongada → *aparcado*; parada
   prolongada y luego alejarse a paso de peatón → *plaza liberada*. Los avisos
   pasivos se envían con `auto: true` y cuentan el 60 % de uno manual. Nada sale
   del teléfono hasta que actives la opción.
4. **Decaimiento exponencial.** Cada aviso tiene un peso (`free` +1, `leaving`
   +0,7, `taken` −1, `confirm` +0,5, `deny` −0,5), multiplicado por la
   reputación del autor, y se desvanece según `e^(−Δt/τ)` con **τ = 5
   minutos**. La *puntuación en directo* de una celda es la suma de sus avisos
   desvaneciéndose: verde = probablemente libre, rojo = probablemente ocupada,
   gris = sin datos recientes. Los eventos de más de una hora se olvidan.
5. **Historial semanal.** Cada aviso también incrementa uno de los 168 cubos
   «hora de la semana» (libre u ocupada) de la celda, en la zona horaria
   `Europe/Bucharest`. Donde no hay datos en directo, el mapa muestra la
   probabilidad histórica para *esta hora de este día de la semana* (estimación
   de Laplace), atenuada para indicar que es una predicción, no una
   observación.
6. **Push en directo.** Los clientes se suscriben a `/api/stream` (SSE) para la
   zona visible del mapa y reciben cada aviso nuevo en unos cientos de
   milisegundos.

## Privacidad

- **Sin cuentas, sin inicio de sesión, sin correo, sin número de teléfono.**
- **No se guardan coordenadas exactas.** El servidor recibe `lat/lon`, las
  convierte en un id de celda y descarta las coordenadas.
- El cliente genera un id de dispositivo aleatorio, guardado solo en el
  teléfono; el servidor conserva un **hash SHA-256 truncado**, usado únicamente
  para la reputación y la supresión de duplicados. Las IP se usan para limitar
  la tasa, en memoria, y nunca se escriben en disco.
- Los hashes de dispositivos no vistos en 90 días se eliminan. Los eventos en
  directo se eliminan al cabo de una hora. Lo que queda es un histograma semanal
  por celda — que es el objetivo, y no contiene a ninguna persona.
- La detección pasiva está **desactivada por defecto** y se ejecuta por
  completo en el teléfono.
- La posición «¿Dónde aparqué?» se guarda solo en el almacenamiento local del
  navegador y nunca se envía.

## Inicio rápido

### Ejecutar el servidor

```bash
git clone https://github.com/chiuta/LIBER.git
cd LIBER
npm start                # http://localhost:8787
```

Eso es todo. No hay `npm install` porque no hay dependencias. Requiere
**Node.js 24 o más reciente** (`node --version`).

### Modo demo (datos simulados)

```bash
npm run demo             # LIBER_DEMO=1 — avisos falsos alrededor de Piața Universității
```

Abre <http://localhost:8787>, acerca el mapa al centro de Bucarest y observa cómo
las celdas cambian de color cada pocos segundos. No uses nunca el modo demo en
producción.

### Docker

```bash
docker build -t liber .
docker run -d --name liber -p 8787:8787 -v liber-data:/app/data liber
# o
docker compose up -d
```

### systemd (servidor propio)

Consulta los comentarios al inicio de [`deploy/liber.service`](deploy/liber.service),
[`deploy/liber.env.example`](deploy/liber.env.example) y el proxy inverso nginx
con soporte SSE en [`deploy/nginx.conf`](deploy/nginx.conf).
En YunoHost: [`deploy/yunohost-notes.md`](deploy/yunohost-notes.md) (en rumano).

### Solo la app, sin servidor

Abre directamente `public/index.html` o instálala desde
<https://liber.fediverse.ro>. Sin servidor funciona igualmente: los avisos se
quedan en local, el historial semanal se construye en el navegador y más tarde
puedes apuntarla a cualquier servidor desde el panel de ajustes.

## Variables de entorno

| Variable          | Por defecto        | Significado                                                       |
|-------------------|--------------------|-------------------------------------------------------------------|
| `PORT`            | `8787`             | Puerto TCP                                                        |
| `HOST`            | `0.0.0.0`          | Dirección de escucha (`127.0.0.1` tras un proxy inverso)          |
| `LIBER_DATA`      | `<repo>/data`      | Carpeta de `liber-data.json`                                      |
| `LIBER_PUBLIC`    | `<repo>/public`    | Carpeta de la app estática                                        |
| `LIBER_CELL_DEG`  | `0.0005`           | Tamaño de celda en grados                                         |
| `LIBER_TAU`       | `300`              | Constante de decaimiento τ, en segundos                           |
| `LIBER_MAX_AGE`   | `3600`             | Segundos tras los cuales un evento en directo se olvida           |
| `LIBER_DEMO`      | sin definir        | `1` = genera avisos simulados alrededor de Piața Universității    |
| `LIBER_TRUST_PROXY` | unset | `1` = `X-Forwarded-For` (reverse proxy) |

## API

Todas las respuestas son JSON con `Access-Control-Allow-Origin: *`. Referencia
completa con ejemplos `curl`: [`docs/API.md`](docs/API.md).

| Método | Ruta                     | Propósito                                                               |
|--------|--------------------------|-------------------------------------------------------------------------|
| GET    | `/`                      | La app (`public/index.html`)                                            |
| GET    | `/api/version`           | `{ app, version, cellDeg, tau, demo }`                                  |
| GET    | `/api/cells?bbox=s,w,n,e`| Celdas del rectángulo con `score`, `n`, `last`, `pred`, `predN`         |
| GET    | `/api/cell/:id`          | Una celda: resumen, límites, últimos 30 eventos, historial de 336 cubos |
| POST   | `/api/report`            | `{ cell \| lat,lon, type, device?, auto? }` — type: `free`, `taken`, `leaving`, `confirm`, `deny` |
| GET    | `/api/stream?bbox=…`     | Server-Sent Events: `hello`, luego un `report` por cada aviso nuevo     |
| GET    | `/api/stats`             | Contadores públicos                                                     |
| GET    | `/api/export`            | Instantánea anónima de todas las celdas con historial (datos abiertos)  |
| GET    | `/health`                | `{ ok, cells, clients, uptime }`                                        |

Límites: 30 avisos por IP y minuto (HTTP 429), cuerpo de petición de 16 KB,
área del bbox ≤ 0,25 grados², un aviso idéntico del mismo dispositivo en la
misma celda en menos de 20 s se ignora (HTTP 202, `reason: "duplicate"`).

## PWA / sin conexión

`public/` contiene el manifiesto web y un service worker, así que la app se
puede instalar en la pantalla de inicio (Android, iOS, escritorio) y se abre sin
red. Las teselas del mapa necesitan conexión; todo lo demás — historial,
posición del coche, interfaz — es local. Al arrancar, la app comprueba
`version.json` en su origen y se recarga cuando se publica una versión más
reciente (actualización automática).

## Estructura del proyecto

```
LIBER/
├── server/server.js          # todo el servidor, cero dependencias
├── public/index.html         # toda la app, un solo archivo
├── public/manifest.webmanifest, sw.js
├── deploy/                   # systemd, nginx, notas YunoHost
├── docs/API.md, ARCHITECTURE.md, ARHITECTURA.md
├── .github/workflows/ci.yml  # Ubuntu 26.04 + Node 24: tests, smoke, Docker, Pages
├── Dockerfile, docker-compose.yml
└── README*.md (8 idiomas), LICENSE, NOTICE, CHANGELOG.md
```

## Hoja de ruta

- **Sensores y cámaras municipales.** Un importador para los flujos de
  ocupación de los aparcamientos con barrera del ayuntamiento y de los sectores
  y, donde existan, de los sensores de bordillo — el mismo `/api/report` con un
  `device` de confianza.
- **Importación de datos abiertos.** Cargar la lista oficial de zonas de
  aparcamiento público de pago (zonas de línea azul, tarifas, apps de sector)
  como capa de referencia, para saber *cómo* pagar una vez aparcado.
- **Federación.** Varios servidores LIBER (uno por ciudad, uno por comunidad)
  intercambiando resúmenes de celdas, para que una sola app los muestre todos.
- **Widgets nativos.** Widgets de pantalla de inicio para Android e iOS con las
  celdas probablemente libres más cercanas, alimentados por la misma API.
- **Agregación por tramo de calle.** Agrupar las celdas a lo largo de una calle
  para una vista general más limpia al alejar el zoom.

Ideas y pull requests bienvenidos.

## Licencia

Apache License 2.0 — véase [`LICENSE`](LICENSE) y [`NOTICE`](NOTICE).
Mapa: © colaboradores de OpenStreetMap (ODbL). Biblioteca de mapas: Leaflet (BSD-2-Clause).

## Autor

**Alexio** — parte de la colección *fără frontiere* / trade-free de aplicaciones
en un solo archivo en <https://chiuta.ro>.

Si LIBER te ahorró una vuelta a la manzana: <https://buymeacoffee.com/echo.of.the.strings>
