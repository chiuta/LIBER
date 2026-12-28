# Parking open data: Iceland, Norway, Sweden, Denmark, Finland (checked 2026-12-29)

CORS was not verified for any source (no page read states it): test each from the browser before relying on it.
"Fee" = paid/free information. Live = live free spaces.

## Iceland
| Source | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Reykjavík paid-parking zones (ArcGIS) | https://lukrgatt.reykjavik.is/server/rest/services/OpinGognSamgongur/Gjaldsvaedi_Bilastaedasjods/MapServer | Zone polygons (zone code, no tariff amounts seen); no live | JSON, GeoJSON, PBF; SR 3057; max 2000/query | portal says "Other (Open)" | none seen | unknown | data last updated 2023-05-11 |
| Portal page for the above | https://gagnagatt.reykjavik.is/en/dataset/b681f4d0-88b7-49c1-b9d2-44fad3fc0cdd/resource/92fbe25b-d3fe-4022-a7eb-ea32e0deca61 | link to https://data-reykjavik.opendata.arcgis.com/datasets/Reykjavik::gjaldsvaedi-bilastaedasjods/explore | - | "Other (Open)" | - | - | 2023-05-11 |
| Reykjavík disabled spaces | https://gagnagatt.reykjavik.is/en/dataset/b681f4d0-88b7-49c1-b9d2-44fad3fc0cdd/resource/7f83048b-685f-42b8-9604-34025d9a0407 | link to https://data-reykjavik.opendata.arcgis.com/datasets/Reykjavik::bilastaedi-hreyfihamladra/explore | unknown | "Annað (opið)" (Other, open) | none seen | unknown | 2023-05-11 |

Not found: national dataset, live data, Akureyri open data (only an info page: https://www.akureyri.is/en/services/transportation/parking, not read).

## Norway
| Source | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Parkeringsregisteret (national, Statens vegvesen) | base https://parkreg-open.atlas.vegvesen.no/ws/no/vegvesen/veg/parkeringsomraade/parkeringsregisteret/v1/parkeringsomraade ; spec https://parkreg-open.atlas.vegvesen.no/ws/docs/openapi | Parking areas, counts of paid and free spaces (antallAvgiftsbelagtePlasser / antallAvgiftsfriePlasser); no tariffs, no live | JSON | NLOD 2.0 (https://data.norge.no/en/datasets/7b89873c-b910-35b9-9764-48ac47437c81) | none defined in spec | unknown | not provided |
| Stavanger Parkering (9 garages) | https://opencom.no/dataset/36ceda99-bbc3-4909-bc52-b05a6d634b3f/resource/d1bdc6eb-9b49-4f24-89c2-ab9f5ce2acce/download/parking.json | Name, location, LIVE free spaces | JSON | NLOD 2.0 | none seen | unknown | every 2 min |
| Bergen Parkering API (operator API, not open data) | https://api.ledig-parkering.no/api/v3 (docs https://api.ledig-parkering.no/) | LIVE free spaces, some prices, chargers | JSON API | unclear (not stated) | YES (token by e-mail, HTTP Basic; secret cannot go in public client code) | unknown | not stated |
| Fredrikstad parking spaces | https://arcgis.fredrikstad.kommune.no/server/rest/services/TekniskDrift/Parkering/MapServer/1 | Locations | ArcGIS REST; SHP/KML/GeoJSON/CSV via hub | unclear (INSPIRE "noConditionsApply") | none seen | unknown | not stated |
| NVDB rest areas | https://dataut.vegvesen.no/en/dataset/rasteplasser | Rest areas (truck parking) | XML/JSON | NLOD | none seen | unknown | not stated |

Not found: Oslo or Trondheim parking open data.

## Sweden
| Source | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Stockholm LTF-Tolken (street parking rules) | https://openparking.stockholm.se/LTF-Tolken/v1/{ptillaten,pbuss,plastbil,pmotorcykel,prorelsehindrad,servicedagar}/all?outputFormat=json ; docs https://openstreetgs.stockholm.se/home/Parking | Where parking is allowed, special bays; no live | XML/JSON (JSONP), WMS/WFS | city says "licensfritt" unless stated otherwise (https://openstreetgs.stockholm.se/home) | YES (apiKey, see https://openparking.stockholm.se/Home/Guide/TutGetStarted) | unknown (JSONP available) | not stated |
| Stockholm tariff areas | https://dataportalen.stockholm.se/dataportalen/GetMetaDataById?id=LTFRtaxa | Parking fee areas | not stated | unclear on page | not stated | unknown | not stated |
| Gothenburg ParkingService v2.3 | http://data.goteborg.se/ParkingService/v2.3/help (HTTP address; not fetchable by the research tool) | Public toll and time parkings | XML/JSON/JSONP | CC0 1.0 (https://admin.dataportal.se/store/66/metadata/69036?recursive=dcat) | YES (APPID) | unknown | not stated |
| Gothenburg v2.1 time parkings | https://data.goteborg.se/ParkingService/v2.1/PublicTimeParkings/{APPID}?latitude=..&longitude=..&radius=..&format=json | Free time-limited street parking, total spaces; no live, no price | XML/JSON/JSONP | unclear on page (dataset CC0, listed for v2.3) | YES (APPID) | unknown | not stated |
| Trafikverket open API (national) | https://data.trafikverket.se/documentation/datacache/intro | Road traffic data; parking objects NOT confirmed | API | CC0 1.0 plus terms at registration | YES | unknown | real time |

Also seen but not readable (fetch failed, not retried): https://www.stockholmparkering.se/om-oss/oppen-data---api/ . Nothing found for Malmö or Uppsala.

## Denmark
| Source | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Copenhagen parking zones | https://wfs-kbhkort.kk.dk/k101/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=k101:p_zoner_kbh&srsname=EPSG:4326&outputFormat=application%2Fjson (page https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information) | Zone polygons (e.g. resident, payment zones); no tariffs | GeoJSON, CSV | CC0 | none seen | unknown | continuously |
| Copenhagen parking spaces | https://wfs-kbhkort.kk.dk/k101/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=k101:p_pladser&outputFormat=json&SRSNAME=EPSG:4326 (page https://www.opendata.dk/city-of-copenhagen/parkeringspladser) | Parking spaces; large file (CSV about 7 MB) | GeoJSON, CSV, SHP | unclear (separate terms PDF not read) | none seen | unknown | continuously |
| Aarhus parking garages | https://admin.opendata.dk/api/3/action/datastore_search?resource_id=2a82a145-0195-4081-a13c-b0e587e9b89c | Garage occupancy dataset, but page says it is NOT being updated now: do not show as live | CKAN JSON, CSV | unclear (not stated) | none seen | unknown | suspended |

Not found: national Danish parking dataset.

## Finland
| Source | URL | Content | Format | Licence | Key | CORS | Update |
|---|---|---|---|---|---|---|---|
| Fintraffic LIIPI park-and-ride | https://parking.fintraffic.fi/api/v1/facilities , /api/v1/facilities/{id} (pricing), /api/v1/utilizations (LIVE) ; docs https://parking.fintraffic.fi/docs/index.html | P+R locations, pricing, utilisation | JSON | CC BY 4.0 | no for GET | unknown | operator pushes; predictions about 5 min |
| Helsinki paid-parking zones | https://kartta.hel.fi/ws/geoserver/avoindata/wfs?request=GetCapabilities (dataset https://hri.fi/data/en/dataset/helsingin-pysakoinnin-maksuvyohykkeet) | Payment zone polygons | WFS | CC BY 4.0 | none seen | unknown | as needed |
| Helsinki parking places (seen in search only, page fetch failed) | https://hri.fi/data/en/dataset/helsingin-kantakaupungin-ja-asukaspysakointivyohykkeiden-pysakointipaikat | Parking places | WFS (per search title) | unclear (not read) | - | - | - |
| Oulu garage status (seen in search only, fetch failed) | https://data.ouka.fi/data/fi/dataset/oulun-kaupungin-pysakointilaitosten-tilatiedot | Garage status | not read | unclear | - | - | - |
| Tampere paid areas (seen in search only, fetch failed) | https://avoindata.suomi.fi/data/dataset/tampereen-keskustan-maksulliset-pysakointialueet | Paid zones | not read | unclear | - | - | - |
