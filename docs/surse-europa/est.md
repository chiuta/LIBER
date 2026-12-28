# LIBER: official open parking data, PL CZ SK HU BG EE LV LT

Checked 2026-12-29 with WebSearch/WebFetch only. No endpoint was called for data, so **CORS is unknown for every source** (test response headers before using from a browser; otherwise proxy/cache server-side). "Unclear" = licence not stated on the pages read. "Seen" = URL appeared in results but its content was not read.

## Ready or nearly ready

| Country / city | What | URL | Format | Licence | Key | Update |
|---|---|---|---|---|---|---|
| PL Gdańsk | Live free spaces | https://api.dane.gov.pl/resources/27193,liczba-wolnych-miejsc-parkingowych/file | JSON | CC BY 4.0 | none mentioned | daily per portal metadata (real cadence unverified) |
| PL Gdańsk | Car park list | https://api.dane.gov.pl/resources/27192,lista-parkingow/file | JSON | CC BY 4.0 | none mentioned | daily per portal metadata |
| PL Poznań | Buffer (P+R) free spaces | https://www.ztm.poznan.pl/pl/dla-deweloperow/getBuforParkingFile/?file=parkingi.csv (page: https://www.ztm.poznan.pl/otwarte-dane/parkingi-buforowe/ ; spec: https://www.ztm.poznan.pl/wp-content/uploads/2024/07/parkingi-buf-12.02.2018.pdf) | CSV, ";" UTF-8 | unclear (site "usage rules" PDF not read) | none mentioned | every 2 min (2018 spec) |
| SK Žilina | Occupancy summary (free/occupied/unknown totals) | https://opendata.zilina.sk/api/datasets/v1/parking/statistics/parking-occupancy-summary (POST = JSON; GET ?outputType=csv or xml) | JSON/CSV/XML | ODbL | none mentioned | not stated |
| SK Žilina | Vehicle statistics (not locations) | https://opendata.zilina.sk/api/datasets/v1/parking/statistics/parking-system-vehicle-stats | JSON/CSV/XML | ODbL | none mentioned | not stated |
| CZ Prague | Car parks, live measurements, tariffs | https://api.golemio.cz/v3/parking , /v3/parking-measurements , /v3/parking-tariffs , /v3/parking-machines (spec: https://cdn.jsdelivr.net/npm/@golemio/parkings@1.25.2/docs/openapi-output.yaml) | JSON | unclear | yes, free (https://api.golemio.cz/api-keys ; header x-access-token) | not stated; only a subset is open data |
| CZ Plzeň | Paid parking zones (lines) | https://opendata.plzen.eu/public/opendata/detail/125?detail-fileId=355&do=detail-downloadFile | zipped GeoJSON (also KML, SHP, DXF, DGN) | no named licence; NKOD terms say not copyright / database protected | none | irregular; data 06.10.2026 |
| EE Tallinn | P+R (layer 1), car parks (2), paid zones (3), resident zones (4) | https://gis.tallinn.ee/arcgis/rest/services/Andmed_Tallinn/FeatureServer/layers | ArcGIS JSON/GeoJSON/PBF (EPSG:3301 native) | unclear (copyright field blank) | none mentioned | not stated |

## Found, but details still to verify

| Country / city | What | URL | Format | Licence | Note |
|---|---|---|---|---|---|
| PL Warsaw | Free spaces P+R and municipal car parks, near real time | https://um.warszawa.pl/-/dane-po-warszawsku (portal api.um.warszawa.pl, https://iot.warszawa.pl/) | unclear | open and free, no formal licence stated | exact endpoint and key rule not seen; iot.warszawa.pl not fetched (robots.txt unreadable). Also https://dane.gov.pl/pl/dataset/39524 (seen; needs JavaScript) |
| CZ Brno | Live car park capacity | https://data.brno.cz/datasets/d6c4f8fbcf0544a8b4ffd41570044a8f_0/explore | ArcGIS Hub page | unclear | service URL not exposed on the page |
| CZ Brno | Visitor zones; resident zones, meters, kiss-and-ride, free time-limited spots | https://data.brno.cz/datasets/cfcc180c1c3642109e17cf0b11387a0a (others listed on data.europa.eu; pages failed to load) | unclear | unclear | static |
| CZ national | Truck rest areas | https://registr.dopravniinfo.cz/en/sources/cz-ndic_d2-itp-table/ | DATEX II, pull | free, contract required | updated less than yearly |
| LV national | Truck parking on state roads | https://data.lvceli.lv/opendata/EN/Parking -> https://data.gov.lv/dati/lv/dataset/stavlaukumi-pie-valsts-autoceliem/resource/dc060581-95c0-4453-9fce-749e8cc28f9d | CSV | unclear | data.gov.lv page failed to load |
| LT Vilnius | Parking zone map; resident permit boundaries | https://judu.lt/atviri-duomenys/ -> https://sisp.maps.arcgis.com/apps/instant/interactivelegend/index.html?appid=3f047262c5e74ea5832b02b6c862c4dc | ArcGIS web app | terms PDF unreadable: https://judu.lt/wp-content/uploads/2022/03/Duomenu-naudojimo-salygos-lt.pdf | underlying service URL not seen |
| LT Vilnius | parking_places.csv, violations.csv | https://github.com/vilnius/mparking | CSV | unclear | age unverified |
| LT Kaunas | Parking zones, payment methods | https://github.com/Kauno-miestas/Parkavimas | CSV | unclear | 2018 export, likely stale |
| HU Budapest | Zone map and tariff table (A-D) | https://bkk.hu/downloads/45243/ (from https://bkk.hu/en/travel-information/parking/parking-on-the-premises-of-budapest/) | PDF/image, not open data | unclear | dated 2026-09-04; manual transcription only, ask BKK about reuse |
| HU national | National access point | https://napportal.kozut.hu/en/ | unclear | unclear | no parking dataset confirmed |
| EE Tartu | Parking area map | https://gis.tartulv.ee/portal/apps/experiencebuilder/experience/?id=de369a00ca89413489cbb10fc794b93f | ArcGIS app | unclear | robots disallows; not used |

## Blocked or nothing found

| Country | Status |
|---|---|
| BG Sofia | Datasets exist: https://urbandata.sofia.bg/dataset/green-and-blue-parking-zones and https://urbandata.sofia.bg/dataset/parking-space (seen). Both return a CAPTCHA to automated fetch; not bypassed. A person must open them to read URLs and licence. Sofia Traffic "Parking Sandbox": https://developer.sofiatraffic.bg/index.php/product/61 (not fetched, robots.txt unreadable). |
| HU | No official open parking dataset or live API found. |
| SK Bratislava | Portal https://opendata.bratislava.sk/en/page/openapi (general "free for any use", API key section); no parking dataset confirmed. |
| SK Košice | No parking dataset found. |
| LV Riga | No city parking open data found (Rīgas satiksme open data page covers transit only). |
| PL Kraków, Wrocław, Łódź, Gdynia | No source confirmed by these searches (not proof of absence). |

## Unofficial leads (not official open data; check licences)
| URL | Note |
|---|---|
| https://nordapi.ee/docs/estonia | Third-party API, Tallinn zones taken from parkimine.ee; licence unstated |
| http://www.ixiocitylabs.io/en/licenses/ | List of parking feed licences; redirect loop, not read |
