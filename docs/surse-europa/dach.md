# LIBER: official open parking data for DE, AT, CH, LI (collected 2026-12-29)

Method: WebSearch and WebFetch only. CORS was not testable with these tools, so it is "unknown" for every row. Test it before any browser-side use.
"Seen" = the URL appeared on a third-party page or in search results, but the official page or the feed itself was not read.
Some fetched pages were stored copies (dates up to two months old). API responses were not tested.

## Germany
| Source | URL | Format | Content | Licence | Key | CORS | Update | Checked |
|---|---|---|---|---|---|---|---|---|
| MobiData BW ParkAPI v3 (Baden-Württemberg) | https://api.mobidata-bw.de/park-api/api/public/v3/parking-sites ; source list https://api.mobidata-bw.de/park-api/api/public/v3/sources | JSON | locations, live spaces for some sources | dataset page: dl-de/by-2.0; per source varies (CC BY 4.0, CC0, many blank) | none mentioned | unknown | per provider | dataset page and source list read |
| MobiData BW bulk and DATEX II | https://mobidata-bw.de/dataset/gebuendelte-parkdaten-bw ; https://api.mobidata-bw.de/park-api/api/public/datex2/json | CSV, WFS, DATEX II JSON | same | dl-de/by-2.0 | none mentioned | unknown | per provider | dataset page read |
| Köln | https://www.offenedaten-koeln.de/dataset/parkhausbelegung ; http://www.stadt-koeln.de/externe-dienste/open-data/parking.php | JSON | live free spaces | dl-de/zero-2.0 | none mentioned | unknown (plain HTTP URL) | about 5-10 min | page read |
| Münster | https://opendata.stadt-muenster.de/dataset/parkleitsystem-parkhausbelegung-aktuell ; https://www.stadt-muenster.de/ms/tiefbauamt/pls/PLS-INet.xml | XML (a GeoJSON resource also listed) | live occupancy | dl-de/by-2.0 | none mentioned | unknown | 1 min; fetch at most once/min | page read |
| Berlin paid-parking zones | https://gdi.berlin.de/services/wfs/parkraumbewirtschaftung?request=GetCapabilities&service=WFS | WFS | paid zones | dl-de/zero-2.0 | none (no access restrictions) | unknown | as needed | metadata read |
| Hamburg car parks | https://geodienste.hamburg.de/wfs_parkhaeuser ; https://suche.transparenz.hamburg.de/dataset/parkhaeuser-hamburg15 | WFS | car parks, occupancy | dl-de/by-2.0 (per third-party list) | unclear | unknown | unclear | Seen |
| Dortmund car parks | https://open-data.dortmund.de/api/explore/v2.1/catalog/datasets/parkhauser/records | JSON | live | dl-de/zero-2.0 (per third-party list) | unclear | unknown | unclear | Seen; portal robots rules disallow fetching the dataset page, so check terms by hand before use |
| Autobahn GmbH lorry parking | https://verkehr.autobahn.de/o/autobahn/A1/services/parking_lorry (A1 example) | JSON | truck rest areas | unclear | not mentioned | unknown | unclear | community docs https://github.com/bundesAPI/autobahn-api |
| Freiburg | https://geoportal.freiburg.de/wfs/gdm_pls/gdm_plslive | WFS/GeoJSON | live | dl-de/by-2.0 (ParkAPI source list) | unclear | unknown | unclear | Seen |
| Düsseldorf | https://vtmanager.duesseldorf.de/geoserverwfs | WFS | car parks | unclear | unclear | unknown | unclear | Seen |
| Braunschweig | https://www.braunschweig.de/apps/pulp/result/parkhaeuser.geojson | GeoJSON | car parks | unclear | unclear | unknown | unclear | Seen |

Other city feeds (Bielefeld, Bonn, Bremen, Trier, Lübeck and others) are listed at https://liveparking.eu/datasources/ without licences. Several of them are HTML scraping, not open data. That page says Osnabrück's operator demanded removal of its data.

## Austria
| Source | URL | Format | Content | Licence | Key | CORS | Update | Checked |
|---|---|---|---|---|---|---|---|---|
| Vienna car parks | https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien%3AGARAGENOGD&srsName=EPSG%3A4326&outputFormat=csv | CSV/WFS | locations | CC BY 4.0 (city-wide OGD, per search result title https://digitales.wien.gv.at/cc-by-4-0-ab-1-maerz-2019-fuer-open-data-der-stadt-wien/) | unclear | unknown | unclear | Seen |
| Vienna short-stay zones | https://data.wien.gv.at/daten/geo?request=GetFeature&service=WFS&srsName=EPSG%3A4326&typeName=ogdwien%3AKURZPARKZONEOGD&version=1.1.0 | WFS | paid/time-limited zones | as above | unclear | unknown | unclear | Seen |
| Vienna disabled spaces | https://data.wien.gv.at/daten/geo?request=GetFeature&service=WFS&srsName=EPSG:4326&typeName=ogdwien:BEHINDERTENPARKPLATZOGD&version=1.1.0 | WFS | locations | as above | unclear | unknown | unclear | Seen |
| Salzburg | https://data.stadt-salzburg.at/geodaten/wfs?request=GetCapabilities | WFS (GeoJSON) | parking layers | data.gv.at search link filters on cc-by-at-30; per layer unverified | unclear | unknown | unclear | Seen |
| NOT open: garages and P+R Austria | https://mobilitaetsdaten.gv.at/daten/parkgaragen-und-park-ride-anlagen-json | JSON | occupancy | paid usage contract | contract | n/a | 5 min | page read |
| NOT open: short-stay zones Austria | https://www.mobilitydata.gv.at/daten/kurzparkzonen-parkraumbewirtschaftete-zonen-%C3%B6sterreich-json | JSON | zones | paid usage contract | contract | n/a | weekly to quarterly | page read |

## Switzerland
| Source | URL | Format | Content | Licence | Key | CORS | Update | Checked |
|---|---|---|---|---|---|---|---|---|
| National car and bike parking (P+Rail) | https://data.opentransportdata.swiss/dataset/bike-and-car-parking | GeoJSON, ~8 MB | station parking | "Terms of Use Open Data" / FEDRO terms, no named licence | none | unknown | every 30 min | cookbook read |
| Zurich guidance system (live) | https://data.stadt-zuerich.ch/dataset/parkleitsystem ; http://www.pls-zh.ch/plsFeed/rss | RSS/XML | free spaces | CC0 | none mentioned | unknown | continuous | page read |
| Zurich street parking | https://www.ogd.stadt-zuerich.ch/wfs/geoportal/Oeffentlich_zugaengliche_Strassenparkplaetze_OGD?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=1.1.0 ; https://www.stadt-zuerich.ch/geodaten/download/Oeffentlich_zugaengliche_Strassenparkplaetze_OGD?format=10009 | WFS, GeoJSON | street spaces | CC0 | none mentioned | unknown | frozen at end of 2021 | page read |
| Basel car parks (live) | https://data.bs.ch/explore/dataset/100088/information/ (history: https://data.bs.ch/explore/dataset/100014/) | Opendatasoft API (general page https://data.bs.ch/api/) | free spaces | not stated on page; see https://data.bs.ch/terms/terms-and-conditions/ | none mentioned | unknown | every minute | page read |
| Basel parking areas | https://data.bs.ch/explore/assets/100329/export/ | export | about 100,000 spaces | unclear | none mentioned | unknown | unclear | page read |
| St. Gallen live | https://daten.sg.ch/explore/dataset/freie-parkplatze-in-der-stadt-stgallen-pls@stadt-stgallen/map/ ; inventory https://daten.stadt.sg.ch/explore/assets/parkplatze-und-parkhauser-stadt-stgallen/ | Opendatasoft | free spaces; inventory with zones | unclear | unclear | unknown | unclear | live: Seen; inventory page read |
| Winterthur live | https://opendata.swiss/en/dataset/parkleitsystem1 | unclear | free spaces | unclear | unclear | unknown | real time (title) | Seen |
| Geneva live | https://sitg.ge.ch/donnees/infomob-parking-temps-reel ; https://opendata.swiss/fr/dataset/infomobilite-informations-sur-les-parkings-temps-reel | unclear | live | unclear | unclear | unknown | real time (title) | Seen |
| Geneva street parking | https://sitg.ge.ch/donnees/otc-stationnement-v-publique | unclear | street spaces | unclear | unclear | unknown | unclear | Seen |

## Liechtenstein
No official open parking dataset was found. This is not proof that none exists.
| Lead | URL | Note |
|---|---|---|
| State geodata portal | https://www.llv.li/de/online-services/geodatenportal-27887 | robots rules disallow fetching; not read |
| State open data portal | https://llv.li/en/national-administration/office-of-information-technology/things-to-know/e-government-services/open-data-portal | Seen; not read (same site) |
| opendata.swiss, Liechtenstein | https://opendata.swiss/en/organization/liechtenstein | Seen; fetch of the German page failed |
| Vaduz municipality | https://vaduz.li/en/living-environment/environment-mobility/parking-charging-stations | info only: mostly paid, no tariffs, no data, no licence |

Tariffs: none of the sources read gave a documented tariff field. OpenStreetMap (ODbL) is a possible fallback for LI and for tariffs; it is not an official source and was not researched here.
