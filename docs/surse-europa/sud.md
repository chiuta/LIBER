# Parking open data: Southern Europe (IT, ES, PT, GR, CY, MT, HR, SI)

Researched 2026-12-29 for LIBER, with web search and page fetches only. No endpoint was called from a browser, so **CORS is "not determined" for every source** (test before use, or go through a server proxy). Some fetched pages were stored copies, so dates may lag. "Unclear" = licence not stated on the page read. "n/s" = not stated.

Verification column: **F** = page fetched; **S** = URL seen only in search results (content not checked).

## Spain

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| Madrid, rotational car parks, live occupancy | https://datos.gob.es/eu/catalogo/l01280796-aparcamientos-publicos-rotacionales-datos-de-ocupacion-en-tiempo-real ; API: https://datos.madrid.es/dataset/50027-0-aparcamientosocupacionyservicios/resource/50027-0-aparcamientosocupacionyservicios-api/download/50027-0-aparcamientosocupacionyservicios-api ; SOAP: https://servayto.madrid.es/MTPAR_WSINFO/InfoParking?wsdl | live free spaces | JSON API, XML/WSDL | CC BY 4.0 | n/s | continuous | F |
| Madrid, municipal car parks (spaces, location) | https://datos.madrid.es/dataset/?tags=par | locations, capacity | CSV/XLSX/ZIP + API | unclear | n/s | monthly | F (file links not exposed) |
| Málaga, occupancy | https://datosabiertos.malaga.eu/recursos/aparcamientos/ocupappublicosmun/ocupappublicosmun.csv (CKAN API root https://datosabiertos.malaga.eu/api/action , resource_id 0dcf7abd-26b4-42c8-af19-4992f1ee60c6) | live free spaces | CSV, CKAN API | CC BY 4.0 | none mentioned | n/s (updated 28 Dec 2026) | F |
| Málaga, car park locations | https://datosabiertos.malaga.eu/recursos/aparcamientos/ubappublicosmun/da_aparcamientosPublicosMunicipales-4326.csv | locations | CSV (WGS84) | CC BY 4.0 (page's licence link points to BY-SA) | none mentioned | n/s | F |
| Valencia, car parks | https://geoportal.valencia.es/server/rest/services/OPENDATA/Trafico/MapServer/194/query?where=1=1&outFields=*&f=geojson (listed on https://opendata-valencia.iotplatform.telefonica.com/en/dataset/parkings) ; WFS https://geoportal.valencia.es/server/services/OPENDATA/Trafico/MapServer/WFSServer | locations; data model mentions real-time occupancy | GeoJSON, JSON, WFS, SHP, KMZ | CC BY 4.0 | none mentioned | n/s | F |
| Barcelona, B:SM off-street car parks | https://opendata-ajuntament.barcelona.cat/data/en/dataset/aparcaments-sota-superficie/resource/1f8bbdb6-e9d8-43d8-80df-338bf933d1d2 ; token info https://opendata-ajuntament.barcelona.cat/en/tokens | off-street car parks (live fields not confirmed) | JSON | CC BY 4.0 | **yes** (account token, `Authorization` header) | n/s | F (no download URL shown) |
| Barcelona, car parks in the city | https://opendata-ajuntament.barcelona.cat/data/en/dataset/aparcaments-bcn/resource/8104b9b9-217e-4c7d-b323-c7b4419d2800 | locations | CSV | CC BY 4.0 | n/s | n/s | F (no download URL shown) |
| Barcelona, surface parking tariffs | https://datos.gob.es/en/catalogo/l01080193-informacion-de-las-tarifas-de-los-aparcamientos-en-superficie-en-la-ciudad-de-barcelona | tariffs | n/s | unclear | n/s | n/s | S (fetch returned only the portal home page) |
| National NAP (DGT), town hall car park occupancy | https://nap.dgt.es/en/dataset/estado-de-ocupacion-de-parkings-en-ayuntamientos ; access link: https://github.com/dgt30-esp/Caso-de-uso-11/wiki | live occupancy (per participating council) | DATEX II v3, REST pull | CC BY 4.0 | none mentioned | near real time | F (endpoint itself not seen) |
| Zaragoza, public car parks | https://www.zaragoza.es/sede/servicio/catalogo/55 | unknown | unknown | unclear | unknown | unknown | S (fetch refused by robots rules; not pursued) |

## Italy

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| Florence, free spaces | https://dati.toscana.it/dataset/dati-in-tempo-reale-sui-posti-liberi-nei-parcheggi-di-firenze-posti-liberi ; https://data.comune.fi.it/datastore/download.php?id=6301&type=99&format=url&file_format=geojson&file_id=23101 | live free spaces | GeoJSON | CC BY 4.0 | none mentioned | continuous | F |
| Florence, per car park info (e.g. SMN station) | https://dati.toscana.it/dataset/dati-in-tempo-reale-sui-posti-liberi-nei-parcheggi-di-firenze-stazione-smn ; https://data.comune.fi.it/datastore/download.php?id=6306&type=99&format=url&file_format=geojson&file_id=22765 (similar pages: Careggi, Parterre, Sant'Ambrogio, Binario 16, Porta al Prato) | car park info | GeoJSON | CC BY 4.0 | none mentioned | n/s | F (SMN) |
| Bologna, parking availability | https://opendata.comune.bologna.it/explore/dataset/disponibilita-parcheggi-vigente/ ; API console https://opendata.comune.bologna.it/api-console/ | live free spaces | Opendatasoft (export URLs not shown) | unclear on page; terms: https://opendata.comune.bologna.it/terms/terms-and-conditions/ (not read) | n/s | every 10 min | F |
| Trento, car park registry | https://parcheggi.comune.trento.it/static/services/registry_parks.json | locations, capacity, free slots, hours, paid/free rule; no prices | JSON | unclear | none | n/s (has timestamps) | F |
| South Tyrol, Open Data Hub | https://mobility.api.opendatahub.com , path `/v2/flat/ParkingStation` and `/v2/flat/ParkingStation/*/latest` ; docs https://docs.opendatahub.com/use-data/time-series-api/reference ; licence https://docs.opendatahub.com/licensing | locations, live measurements | JSON REST | generally CC0 for open datasets; check `ApiAccess` per dataset | not for open data | n/s | F (docs; API not called) |
| Verona, car parks | https://www.comune.verona.it/customexport/dataset-csv_resource-10720 | car parks (columns not checked) | CSV | CC BY 4.0 | none mentioned | "continuous" (last 19 Nov 2025) | F |
| Milan, public car parks | https://dati.comune.milano.it/dataset/2f4246df-2949-4530-909a-9016652cc8f9/resource/ff380c4b-b07a-4cd2-8e47-d451d2c50f17/download/ds342_park_pub.csv (CKAN root https://dati.comune.milano.it/api/action) | locations (static) | CSV, JSON, XML | CC BY 4.0 | none mentioned | stale (July 2020) | F |
| Genoa, subscription car parks | https://opendatacomunegenova.s3.eu-south-1.amazonaws.com/risorse/Park%20in%20abbonamento_0.csv | small list | CSV | CC BY 4.0 | none | stale (2018) | F |
| Pisa (Pisamo), disabled bays only | https://app.accessibile.pisamo.net/grid_acs_punti_open_json/?komune=5160 ; page https://pisamo.it/open-data/ | disabled bay locations | JSON, XML, CSV, XLS | unclear | none mentioned | "real time" | F |
| Turin | https://github.com/MK023/TorinoParking ; https://github.com/avoid-quest/maps/pull/52 | third-party projects mentioning live Turin spaces; official feed URL **not confirmed** | - | unclear | unknown | unknown | S |

## Portugal

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| Cascais, parking | https://dadosabertos.cascais.pt/dataset/7f767e3d-ac90-419b-9bc6-44d99a9574e3/resource/a052d6cc-5120-4ede-a2e6-dd707022660d/download/geocascais-estacionamento_20261228_170834.geojson (resource page https://dadosabertos.cascais.pt/en/dataset/geocascais-estacionamento/resource/a052d6cc-5120-4ede-a2e6-dd707022660d) | parking geometry | GeoJSON, CSV | CC BY | none | n/s; file name is date-stamped, so resolve via the resource page | F |
| Cascais, tariffed zones | https://dados.gov.pt/en/datasets/zonas-de-parqueamento-tarifado | paid zones | n/s | CC BY 4.0 | n/s | n/s | F (no resources listed) |
| Lisbon (EMEL), car parks | https://dados.cm-lisboa.pt/dataset/c08cf4fb-ba96-424b-b4d6-084d1d288938/resource/f8ffa392-9376-471b-b54c-3324e34422f9/download/parques-de-estacionamento.7z | locations | SHP in .7z | CC0 | n/s | stale (Sept 2020) | F |
| Lisbon, car park occupancy (Lisboa.24) | https://dados.gov.pt/en/datasets/ocupacao-de-parques-de-estacionamento/ | occupancy | n/s | CC BY 4.0 | n/s | n/s | F (no resource URL; live feed not confirmed) |
| Lisbon, historic occupancy | https://dadosabertos.cm-lisboa.pt/sk/dataset/ocupacao-de-parques-de-estacionamento-historico | historic only | n/s | unclear | n/s | n/s | S |
| Regulated on-street areas | https://dados.gov.pt/en/datasets/areas-reguladas-de-estacionamento-na-via-publica/ | paid on-street areas | n/s | CC BY 4.0 | n/s | "within 24 h" (last Feb 2026) | F (no resource URL) |
| Porto, municipal car parks | https://dados.gov.pt/en/datasets/parques-de-estacionamento-municipais | car parks | n/s | CC0 | n/s | n/s | F (no resource URL) |

## Greece

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| NAP, motorway truck parking | https://data.nap.gov.gr/dataset/aff3e2b8-0a42-4d2f-a472-85dba6900f8d/resource/2cd4a169-877d-4c6d-af2a-77b6df21849a/download/location-of-parking-areas-for-trucks-across-the-motorways-in-greece.geojson ; XLSX .../resource/fefe8fbc-818b-407b-9316-ca5a17ea2351/download/parking-areas-for-trucks-across-the-motorways-in-greece.xlsx ; page https://data.nap.gov.gr/dataset/parking-areas-for-trucks-across-the-motorways-in-greece | truck parking locations only | GeoJSON, XLSX | ODbL 1.0 | none | n/s (Feb 2026) | F |

No official open data for urban car parks in Athens or Thessaloniki was found.

## Cyprus

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| NAP, parking areas | https://fixcyprus.cy/gnosis/open/api/nap/datasets/parking_areas/ ; page https://traffic4cyprus.org.cy/dataset/parking_areas | locations | DATEX II v3 XML | CC BY 4.0 | none mentioned | less than yearly | F |
| NAP, park and ride | https://fixcyprus.cy/gnosis/open/api/nap/datasets/parkandride/ ; page https://traffic4cyprus.org.cy/dataset/park_and_ride | P+R | DATEX II v3 XML | CC BY 4.0 | none mentioned | n/s | F |

## Malta

No parking open dataset found. The national portal (open.data.gov.mt / portal.data.gov.mt, seen via https://github.com/api-evangelist/data-gov-mt, S) was not browsed, so this is "not found", not proof of absence. Fallback: OpenStreetMap.

## Croatia

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| Zagreb, public garages | https://data.zagreb.hr/en/dataset/geoportal-javne-garaze ; CSV https://opendata.arcgis.com/api/v3/datasets/3e3484aca5284b16b4a1c41bd6594711_0/downloads/data?format=csv&spatialRefId=4326&where=1%3D1 | locations | CSV, KML, GeoJSON, SHP, GDB | Otvorena dozvola (open) | none | n/s (Feb 2024) | F |
| Zagreb, reserved parking zones | https://data.zagreb.hr/en/dataset/geoportal-zone-rezerviranih-parkiralisnih-mjesta/resource/fb25570f-58ad-49bd-b0ae-88dabbacd9be ; CSV https://opendata.arcgis.com/api/v3/datasets/04e3d79e90b04167a6efa8d277e5a482_0/downloads/data?format=csv&spatialRefId=4326&where=1%3D1 | reserved spaces (not general public parking) | CSV, TSV, JSON, XML | Otvorena dozvola | none | n/s | F |
| Rijeka, free spaces | http://elmas.hr/parking.php?grad=rijeka&raw=1 ; page https://dev-data.gov.hr/ckan/en/dataset/slobodna-parkirna-mjesta-trenutni-uvid/resource/8b72d3f8-13d0-4e6e-aecc-8487b33fea5b | live free spaces (`id;status;mjesta_slobodno;last_update_time`) | CSV | **none provided** | none | n/s; metadata from 2023, feed not tested; HTTP only, so needs a proxy | F |
| Ivanec, public parking register | https://data.gov.hr/ckan/dataset/1a3fb3b0-94ce-404f-8708-7045716e1f47/resource/7bee241e-53ba-4200-a6b2-c6fe2debe48b/download/30_evidencija-parkiralista-na-podrucju-grada-ivanca.xlsx | small town register | XLSX | Otvorena dozvola | none | n/s | F |

## Slovenia

| Source | Exact URL(s) | Data | Format | Licence | Key | Update | V |
|---|---|---|---|---|---|---|---|
| Ljubljana (LPT) parking API | https://lpt-parking.cj.si/api/v1/parking-lots ; docs https://lpt-parking.cj.si/ | live occupancy | JSON REST | unclear (not presented as open data) | **yes** (Bearer token) | ~5 min; max 60 req/min, advised 1/min | F |
| Tržič smart parking | https://parquery.telekom.si/api/v1/trzic/public/available_spots?block_id=regular&visualplan=0 ; docs https://www.trzic.si/doc/open-data-en/api-pametna-parkirisca.pdf?v=104 | live free spaces | HTTP API (format n/s) | unclear | **yes** (Bearer, by e-mail request) | n/s | F |

## Priority for integration (open licence, direct URL, no key)
1. Live: Florence, Málaga, Madrid; South Tyrol (check per dataset); Bologna (check terms).
2. Static: Valencia, Cyprus NAP, Zagreb, Cascais, Milan.
3. Ask for permission or a token first: Trento, Rijeka, Ljubljana, Tržič, Barcelona.

## Gaps and limits
- Not read: Torino third-party repositories (fetch service rate limit), https://www.ixiocitylabs.io/en/licenses/ (redirect loop), Lisbon https://dadosabertos.cm-lisboa.pt/dataset/emel (robots.txt unreadable), some data.europa.eu and portal pages (errors).
- National access points of Italy, Portugal, Croatia, Slovenia and Malta: no parking dataset URL was found in these searches.
- Tariffs: apart from Barcelona surface tariffs (content unchecked), no structured open tariff feed was found.
