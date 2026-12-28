# Parking open data: FR, BE, NL, LU, IE (researched 2026-12-29)

Method: WebSearch/WebFetch only; many fetched pages were stored copies (some weeks old). **CORS was not testable for any source** (response headers not visible), so every entry is "unknown". "none seen" = the page mentions no API key; endpoints were mostly not called.
Refused (not worked around): data.stad.gent (robots), feed.vdl.lu feed (robots), one vlaanderen.be catalogue page and data.overheid.nl dataset 11357 (client error).

## France
| Source / city | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| BNLS national (**obsolete, page advises against use**) | https://www.data.gouv.fr/datasets/base-nationale-des-lieux-de-stationnement | off-street locations | CSV | ODbL | none seen | unknown | manual; last 2025-09-17 |
| FUN national (old, deleted producer) | https://www.data.gouv.fr/api/1/datasets/r/a772f9a8-4de1-45c1-b17e-585afd7ea923 | off-street, free/paid, capacity, coords | XLSX | Licence Ouverte 2.0 | none seen | unknown | last 2019-05-07 |
| Saemes (Paris region) | https://www.data.gouv.fr/api/1/datasets/r/59044c4a-54fb-4617-b752-532303180d25 | car parks | CSV | unclear | none seen | unknown | unclear |
| Paris off-street | https://parisdata.opendatasoft.com/explore/dataset/stationnement-en-ouvrage/download/?format=csv&timezone=Europe/Berlin&lang=fr&use_labels_for_header=false&csv_separator=%3B | car parks | CSV (JSON, GeoJSON) | ODbL | none seen | unknown | not stated; last 2026-12-21 |
| Paris on-street spaces | https://www.data.gouv.fr/datasets/stationnement-sur-voie-publique-emplacements | bays | CSV, GeoJSON, JSON | ODbL | none seen | unknown | not stated; last 2026-12-27 |
| Paris on-street areas | https://www.data.gouv.fr/datasets/stationnement-sur-voie-publique-emprises | paid/time-limited/mixed type | CSV, GeoJSON | ODbL | none seen | unknown | not stated; last 2026-12-27 |
| Paris tariff zones | https://www.data.gouv.fr/api/1/datasets/r/7f12bdba-6cea-4ec1-a28a-87d054ece670 | visitor tariffs | CSV | ODbL | none seen | unknown | last 2022-10-24, possibly stale |
| Lille (MEL) live | https://data.gouv.fr/fr/datasets/disponibilite-temps-reel-des-parkings-mel-3 | free spaces | OGC API Features/WFS/WMS (direct URL not seen) | Licence Ouverte 2.0 | none seen | unknown | 5 min |
| Lyon live | https://www.data.gouv.fr/en/datasets/parkings-de-la-metropole-de-lyon-disponibilites-temps-reel/ | free spaces | not seen | "Other (Public Domain)" | none seen | unknown | not stated here |
| Lyon Parc Auto live (catalogue record) | https://data.grandlyon.com/geonetwork/srv/api/records/7134ca2f-ea57-4138-afb5-792c11502166 | free spaces | not seen | unclear ("other restrictions") | unclear | unknown | 1 min |
| Nantes live | https://www.data.gouv.fr/datasets/parkings-publics-de-nantes-disponibilites-1 | free spaces | CSV, JSON, GeoJSON | ODbL | none seen | unknown | not stated; updated daily or better |
| Strasbourg live | https://data.strasbourg.eu/explore/dataset/occupation-parkings-temps-reel/ | free spaces | Opendatasoft (API URL not seen) | unclear | unclear | unknown | 3 min |
| Aix-Marseille live | https://data.ampmetropole.fr/explore/dataset/disponibilites-des-places-de-parkings/ (via https://www.data.gouv.fr/datasets/disponibilites-en-temps-reel-des-places-de-parkings) | free spaces | CSV | Licence Ouverte 2.0 | none seen | unknown | not stated; page warns of delays |
| La Rochelle live | https://www.data.gouv.fr/api/1/datasets/r/c42ead3c-828b-4bbc-9c44-fb26ec5968d1 | free spaces | CSV | Licence Ouverte | none seen | unknown | 2–4 min delay |
| Rennes (Citédia) live | http://data.citedia.com/r1/parks/status | free spaces | API (HTTP only) | ODbL | none needed | unknown | unclear; page last updated 2016, verify alive |

## Belgium
| Source / city | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Brussels public car parks | https://data.mobility.brussels/geoserver/bm_parking/wfs?service=wfs&version=1.1.0&request=GetFeature&typeName=bm_parking:parkingpublic&outputFormat=json (page: https://data-mobility.irisnet.be/info/cc5d8b28-ac1e-49a8-b065-8e49208f8029) | locations | WFS GeoJSON | CC0 | none seen | unknown | not stated |
| parking.brussels on-street regulation | https://ows.parking.brussels/ws/ParkingBrussels/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=ParkingBrussels:regulation_surfaces&outputFormat=application/json | paid/regulation zones | WFS GeoJSON, CSV, SHP | CC BY 4.0, but record also says access limited for IP rights | unclear | unknown | as needed |
| Ghent live | https://data.stad.gent/api/explore/v2.1/catalog/datasets/bezetting-parkeergarages-real-time/records | occupancy | JSON | unclear | unclear | unknown | unclear. **Fetch refused by robots; check terms before automated use** |
| Ghent Tolhuis recent occupancy | https://data.stad.gent/api/v2/catalog/datasets/recente-bezetting-parking-tolhuis-gent/exports/json (seen in https://metadata.vlaanderen.be/srv/api/records/d50f52b9-bf42-3b4b-8c77-ad65f298023f) | one garage | JSON, CSV | unclear ("Vlaamse Open data") | unclear | unknown | not stated; same robots caveat |
| Interparking BE | https://transportdata.be/dataset/interparking-belgium-car-park-locations-and-number-of-spaces | locations, capacity | APDS JSON, DATEX2, NeTEx | unclear | none seen | unknown | less than yearly |
| Indigo BE | https://transportdata.be/dataset/indigo-open-data-be | car parks | APDS JSON, NeTEx | unclear | none seen | unknown | daily |
| Namur surface parking | https://www.odwb.be/explore/dataset/namur-parking-emplacements-surfaciques/information/?flg=nl-nl | zones, type, hours | Opendatasoft | unclear | unclear | unknown | unclear |

## Netherlands
| Source / city | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| NPR (SPDP) national facility index | https://npropendata.rdw.nl/parkingdata/v2/ | static + dynamic (live where supplied) per facility | JSON | unclear (not stated on home page) | none seen | unknown | per facility |
| RDW parking area links | https://opendata.rdw.nl/api/v3/views/mz4f-59fw/query.json?accessType=DOWNLOAD | NPR area mapping | JSON/CSV/XML | CC0 | none seen (v3 API may require a token: not verified) | unknown | page dated 2026-12-01 |
| RDW GEBIED | https://opendata.rdw.nl/api/v3/views/adw6-9hsg/query.json?accessType=DOWNLOAD | areas | same | CC0 | as above | unknown | not stated |
| RDW GEOMETRIE GEBIED | https://opendata.rdw.nl/api/v3/views/nsk3-v9n7/query.json?accessType=DOWNLOAD | area geometry | same | CC0 | as above | unknown | not stated |
| RDW TARIEFDEEL | https://opendata.rdw.nl/api/v3/views/534e-5vdg/query.json?accessType=DOWNLOAD | tariffs | same | CC0 | as above | unknown | not stated; page dated 2026-12-18 |
| RDW TIJDVAK | https://opendata.rdw.nl/api/v3/views/ixf8-gtwq/query.json?accessType=DOWNLOAD | time windows | same | CC0 | as above | unknown | not stated |
| Nijmegen garages | http://opendata.technolution.nl/opendata/parkingdata/v1 (page: https://data.overheid.nl/en/dataset/odn-parkeergarages) | static + live occupancy | JSON (HTTP) | CC BY 4.0 | none seen | unknown | continuous |
| Amsterdam garages live | https://p-info.vorin-amsterdam.nl/v1/ParkingLocation.json (seen only in third-party library https://github.com/klaasnicolaas/python-odp-amsterdam) | occupancy | JSON | unclear | none seen | unknown | unclear |
| Amsterdam parking bays | https://api.data.amsterdam.nl/v1/docs/datasets/parkeervakken.html | bays | REST | unclear | unclear | unknown | unclear |

## Luxembourg
| Source / city | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Luxembourg City live free spaces | https://feed.vdl.lu/circulation/parking/feed.json (page: https://data.public.lu/en/datasets/mobilite-emplacements-de-parking-libres/) | free spaces | JSON | CC BY 4.0 | none seen | unknown | every minute (metadata says hourly). **Feed fetch refused by robots; check terms before automated use** |
| VdL surface parking | https://maps.vdl.lu/arcgis/rest/services/OPENDATA/GEOJSON/FeatureServer/6/query?where=1%3D1&outFields=*&outSR=4326&f=geojson (page: https://data.public.lu/en/datasets/mobilite-circulation-et-parkings) | locations | GeoJSON | CC0 | none seen | unknown | "real time" per page |
| VdL reduced-mobility bays | https://maps.vdl.lu/arcgis/rest/services/OPENDATA/GEOJSON/FeatureServer/7/query?where=1%3D1&outFields=*&outSR=4326&f=geojson | disabled bays | GeoJSON | CC0 | none seen | unknown | same |
| Indigo LU | https://download.data.public.lu/resources/indigo-open-data-lu/20261228-070102/indigo-data-apds-lu.json (dated URL; resolve current one from https://data.public.lu/en/datasets/indigo-open-data-lu/) | car parks | APDS JSON, NeTEx | ODbL | none seen | unknown | daily |

## Ireland
| Source / city | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Dublin multistorey live | https://opendata.dublincity.ie/TrafficOpenData/CP_TR/CPDATA.xml (page: https://data.gov.ie/dataset/multi-story-car-parking-space-availability) | free spaces | XML | CC BY 4.0 | none seen | unknown | 5 min (metadata: irregular) |
| Dublin car park locations | https://data.smartdublin.ie/dataset/b161a5ea-573a-4bd3-94b0-7e4b426839af/resource/900faaec-755f-4e50-8811-c8121b2b8921/download/car_parks_location.26052021.xlsx | coords | XLSX | CC BY 4.0 | none seen | unknown | file of 2021 |
| Cork City live | https://data.corkcity.ie/datastore/dump/f4677dac-bb30-412e-95a8-d3c22134e3c0 (page: https://data.corkcity.ie/dataset/parking/resource/f4677dac-bb30-412e-95a8-d3c22134e3c0) | coords, spaces, free_spaces, price, hours | CSV dump / CKAN Data API | CC BY | none seen | unknown | "real time", interval not stated |
| Dún Laoghaire-Rathdown charges | https://data.smartdublin.ie/dataset/b03db008-9699-40ed-a792-40b846018fbd/resource/20cfb9ae-2184-47e7-b135-b03d368f3fde/download/dlrcommercialparkingcharges.csv | commercial tariffs | CSV | CC BY 4.0 | none seen | unknown | irregular; 2025-06-19 |
| DLR meters | https://data.smartdublin.ie/dataset/41660b5a-e0f2-4694-af90-e6a53a1ecbc2/resource/ccab4d09-1a2c-4bbf-9046-9903d075e822/download/dlr_parking_meter.geojson | meter locations | GeoJSON, CSV | CC BY 4.0 | none seen | unknown | annual |
| Fingal pay & display zones 2026 | https://data.fingal.ie/datasets/FingalCoCo::pay-and-display-fees-areas-2026-fcc | fee areas | not listed | CC BY 4.0 | none seen | unknown | annual |
