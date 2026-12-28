// LIBER — zone de parcare cu plată / gestionate din SEE și Elveția, din seturi de date oficiale deschise. Apache-2.0 — Alexio.
//   node tools/zones-eu.mjs [director ieșire = zones] [id sursă …]
// Scrie <dir>/index.json și <dir>/<tara>-<oras>.json. Coordonatele sunt [lat, lon].
// O sursă care cade nu le strică pe celelalte: fișierele ei deja existente rămân.
// Prețul apare doar dacă îl spune sursa. robots.txt este respectat; la refuz nu se insistă.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UA = 'LIBER/1.0 (+https://liber.fediverse.ro)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- geometrie ---------- */
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ay, ax] = pts[a], [by, bx] = pts[b], k = Math.cos(ay * Math.PI / 180);
    const dx = (bx - ax) * k, dy = by - ay, l = dx * dx + dy * dy;
    let max = 0, at = 0;
    for (let i = a + 1; i < b; i++) {
      const px = (pts[i][1] - ax) * k, py = pts[i][0] - ay;
      const t = l ? Math.max(0, Math.min(1, (px * dx + py * dy) / l)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > max) { max = d; at = i; }
    }
    if (max > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/* inel GeoJSON [lon,lat] → inel simplificat [lat,lon]; aruncă dacă nu sunt grade în Europa */
export function ring(coords, tol = 0.00003) {
  const pts = coords.map(([lon, lat]) => {
    if (!(lat > 27 && lat < 72 && lon > -32 && lon < 45)) throw new Error(`coordonate în afara Europei sau alt CRS: ${lon},${lat}`);
    return [+lat.toFixed(5), +lon.toFixed(5)];
  });
  const out = dp(pts, tol).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
  if (out.length >= 4) return out;
  return pts.length >= 4 ? pts : null; // suprafețele mici nu dispar prin simplificare
}

/* Polygon | MultiPolygon → [[inel exterior, găuri…], …] */
export function polygons(g) {
  if (!g) return [];
  const list = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return list.map(p => { const outer = ring(p[0]); return outer && [outer, ...p.slice(1).map(r => ring(r)).filter(Boolean)]; }).filter(Boolean);
}

export function wkt(s) {
  const m = /^\s*(MULTIPOLYGON|POLYGON)\s*(\(.*\))\s*$/s.exec(s || '');
  if (!m) return null;
  const json = m[2].replace(/(-?[\d.]+)\s+(-?[\d.]+)/g, '[$1,$2]').replace(/\(/g, '[').replace(/\)/g, ']');
  return { type: m[1] === 'POLYGON' ? 'Polygon' : 'MultiPolygon', coordinates: JSON.parse(json) };
}

export function csv(text) {
  const rows = [];
  let row = [], v = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') v += c; else if (text[i + 1] === '"') { v += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(v); v = ''; }
    else if (c === '\n') { row.push(v.replace(/\r$/, '')); rows.push(row); row = []; v = ''; }
    else v += c;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, ''), r[i]])));
}

/* ---------- acces politicos: robots.txt, fără reîncercări la refuz ---------- */
export function robotsAllows(txt, url) {
  const groups = [];
  let cur = null, inRules = false;
  for (const line of txt.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || inRules) { groups.push(cur = { ua: [], rules: [], delay: 0 }); inRules = false; }
      cur.ua.push(val.toLowerCase());
    } else if (cur) {
      inRules = true;
      if (key === 'allow' || key === 'disallow') { if (val) cur.rules.push([key === 'allow', val]); }
      else if (key === 'crawl-delay') cur.delay = Number(val) || 0;
    }
  }
  const mine = groups.filter(g => g.ua.includes('liber'));
  const use = mine.length ? mine : groups.filter(g => g.ua.includes('*'));
  const u = new URL(url), path = u.pathname + u.search;
  let best = [true, ''];
  for (const [allow, pat] of use.flatMap(g => g.rules)) {
    const re = new RegExp('^' + pat.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$$/, '(?!.)').replace(/\$/g, '\\$'));
    if (re.test(path) && (pat.length > best[1].length || (pat.length === best[1].length && allow))) best = [allow, pat];
  }
  return { allowed: best[0], delay: Math.max(0, ...use.map(g => g.delay)) };
}

export function client(fetchFn = fetch, wait = sleep) {
  const robots = new Map(), last = new Map();
  const get = url => fetchFn(url, { headers: { 'user-agent': UA, 'accept-encoding': 'identity' /* data.wien.gv.at dă 500 la gzip */ }, signal: AbortSignal.timeout(120000) });
  return async function text(url) {
    const { origin } = new URL(url);
    if (!robots.has(origin)) robots.set(origin, get(origin + '/robots.txt').then(async r => {
      if (r.status === 404 || r.status === 410) return '';
      if (!r.ok) throw new Error(`robots.txt: HTTP ${r.status}, sursa este sărită`);
      return r.text();
    }));
    const { allowed, delay } = robotsAllows(await robots.get(origin), url);
    if (!allowed) throw new Error(`interzis de robots.txt: ${url}`);
    if (last.has(origin)) await wait(Math.max(0, last.get(origin) + Math.max(delay, 1) * 1000 - Date.now()));
    // o singură reluare, la conexiune întreruptă sau eroare 5xx; un refuz (4xx) nu se reia
    for (let attempt = 1; ; attempt++) {
      last.set(origin, Date.now());
      let r;
      try {
        r = await get(url);
        if (r.ok) return await r.text();
        if (r.status >= 500 && attempt === 1) throw new Error(`HTTP ${r.status} la ${url}`);
      } catch (e) {
        if (attempt > 1) throw e;
        await wait(10000);
        continue;
      }
      throw new Error(`HTTP ${r.status} la ${url}`);
    }
  };
}

/* ---------- sursele ---------- */
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const str = v => String(v ?? '').replace(/\s+/g, ' ').trim();

/* o sursă GeoJSON: row(properties) → câmpurile zonei, sau null dacă se ignoră */
export function fromGeoJSON(fc, row) {
  if (!Array.isArray(fc?.features)) throw new Error('nu este GeoJSON FeatureCollection');
  const out = [];
  for (const f of fc.features) {
    const z = row(f.properties || {});
    if (!z) continue;
    const g = polygons(f.geometry);
    if (g.length) out.push({ ...clean(z), g });
  }
  return out;
}

const geo = (url, row) => async get => fromGeoJSON(JSON.parse(await get(url)), row);
const one = (cc, city, load) => async get => [{ cc, city, zones: await load(get) }];
const CC_BY = 'https://creativecommons.org/licenses/by/4.0/', CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/', ODBL = 'https://opendatacommons.org/licenses/odbl/1-0/';

export const rows = {
  berlin: p => ({ name: `Zone ${str(p.parkzone)} (${str(p.bezirk)})`, type: 'paid', price: str(p.gebuehr), hours: str(p.zeiten), note: str(p.bemerkung) }),
  wien: p => ({ name: `Kurzparkzone, Bezirk ${str(p.BEZIRK)}`, type: 'short-stay', hours: str(p.ZEITRAUM), maxStay: str(p.DAUER) }),
  helsinki: p => {
    const note = str(p.lisatiedot);
    // prețul = doar propoziția sursei care conține „euro”
    return { name: str(p.nimi), type: 'paid', price: note.split(/(?<=\.)\s+/).find(s => /euro/i.test(s)), note };
  },
  kobenhavn: p => {
    const type = { Betalingszone: 'paid', Beboerzone: 'resident', Adressebeboerzone: 'resident', Flexzone: 'mixed', 'Zone med tidsrestriktion': 'time-limited' }[p.kategori];
    return type ? { name: str(p.navn), type, note: str(p.beskrivelse) } : null; // fără zonele viitoare, vechi sau fără plată
  },
  zurich: p => ({ name: str(p.zone_bezeichnung ?? p.ZONE_BEZEICHNUNG), type: 'paid', tariffClass: str(p.tarifzone ?? p.TARIFZONE), hours: str(p.bedienungszeiten ?? p.BEDIENUNGSZEITEN) }),
  muenchen: p => p.status === 'in Betrieb' ? { name: str(p.name), type: 'managed', note: str(p.massnahme) } : null,
  karlsruhe: () => ({ name: 'Parkscheinautomaten', type: 'paid' }),
};

export function grenoble(text) {
  return csv(text).flatMap(r => {
    const g = polygons(JSON.parse(r.geo_shape || 'null'));
    return g.length ? [{ name: str(r.dec_cont_stat_nom), type: 'paid', g }] : [];
  });
}

/* RDW: doar zonele marcate BETAALDP (parcare cu plată) și valabile azi; fără tarife */
export function rdw({ usage, geometry, areas, managers }, today = new Date().toISOString().slice(0, 10).replaceAll('-', '')) {
  const key = r => `${r.areamanagerid}|${r.areaid}`;
  const day = d => d ? String(d).replaceAll('-', '').slice(0, 8) : '';
  const live = (from, to) => (!from || day(from) <= today) && (!to || day(to) > today);
  const paid = new Set(usage.filter(u => u.usageid === 'BETAALDP').map(key));
  const names = new Map(areas.filter(a => live(a.startdatearea, a.enddatearea)).map(a => [key(a), str(a.areadesc)]));
  const newest = new Map();
  for (const r of geometry) {
    const k = key(r);
    if (!paid.has(k) || !live(r.startdatearea, r.enddatearea)) continue;
    if (!newest.has(k) || day(r.startdatearea) > day(newest.get(k).startdatearea)) newest.set(k, r);
  }
  const city = new Map(managers.map(m => [m.areamanagerid, str(m.areamanagerdesc)]));
  const out = new Map();
  for (const [k, r] of newest) {
    const g = polygons(wkt(r.areageometryastext)), c = city.get(r.areamanagerid);
    if (!g.length || !c) continue;
    if (!out.has(c)) out.set(c, []);
    out.get(c).push({ ...clean({ name: names.get(k) || r.areaid, type: 'paid' }), g });
  }
  return [...out].map(([c, zones]) => ({ cc: 'nl', city: c, zones }));
}

async function loadRdw(get) {
  const q = async (id, params) => {
    const rows = JSON.parse(await get(`https://opendata.rdw.nl/resource/${id}.json?${new URLSearchParams({ $limit: '50000', $order: ':id', ...params })}`));
    if (!Array.isArray(rows) || rows.length >= 50000) throw new Error(`RDW ${id}: răspuns neașteptat sau trunchiat`);
    return rows;
  };
  return rdw({
    usage: await q('mz4f-59fw', { $where: "usageid='BETAALDP'" }),
    geometry: await q('nsk3-v9n7', { $where: "starts_with(areageometryastext,'POLYGON') OR starts_with(areageometryastext,'MULTIPOLYGON')" }),
    areas: await q('adw6-9hsg', {}),
    managers: await q('2uc2-nnv3', {}),
  });
}

export const SOURCES = [
  { id: 'berlin', licence: 'dl-de/zero-2.0', licenceUrl: 'https://www.govdata.de/dl-de/zero-2-0', attribution: 'Geoportal Berlin / Parkraumbewirtschaftung',
    url: 'https://gdi.berlin.de/services/wfs/parkraumbewirtschaftung',
    load: one('de', 'Berlin', geo('https://gdi.berlin.de/services/wfs/parkraumbewirtschaftung?service=WFS&version=2.0.0&request=GetFeature&typeNames=parkraumbewirtschaftung:parkzonen&outputFormat=application/json&srsName=EPSG:4326', rows.berlin)) },
  { id: 'muenchen', licence: 'dl-de/by-2.0', licenceUrl: 'https://www.govdata.de/dl-de/by-2-0', attribution: 'Landeshauptstadt München, Mobilitätsreferat (dl-de/by-2.0), Daten vereinfacht',
    url: 'https://opendata.muenchen.de/dataset/opendata_ruhver_prm_gebiete_poly',
    load: one('de', 'München', geo('https://geoportal.muenchen.de/geoserver/mor_wfs/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=mor_wfs:ruhver_prm_gebiete_poly&outputFormat=application/json&srsName=EPSG:4326', rows.muenchen)) },
  { id: 'karlsruhe', licence: 'CC BY 4.0', licenceUrl: CC_BY, attribution: 'Stadt Karlsruhe (CC BY 4.0), geometry simplified',
    url: 'https://mobidata-bw.de/dataset/parkscheinautomatenflachen',
    load: one('de', 'Karlsruhe', geo('https://mobil.trk.de/geoserver/TBA/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=TBA%3Aparkscheinautomaten_flaechen&outputFormat=application%2Fjson&srsName=EPSG:4326', rows.karlsruhe)) },
  { id: 'wien', licence: 'CC BY 4.0', licenceUrl: CC_BY, attribution: 'Datenquelle: Stadt Wien – data.wien.gv.at',
    url: 'https://data.wien.gv.at/',
    load: one('at', 'Wien', geo('https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien%3AKURZPARKZONEOGD&srsName=EPSG%3A4326&outputFormat=json', rows.wien)) },
  { id: 'zurich', licence: 'CC0 1.0', licenceUrl: CC0, attribution: 'Stadt Zürich, Open Data',
    url: 'https://data.stadt-zuerich.ch/dataset/geo_gebietseinteilung_parkierungsgebuehren',
    load: one('ch', 'Zürich', geo('https://www.ogd.stadt-zuerich.ch/wfs/geoportal/Gebietseinteilung_Parkierungsgebuehren?SERVICE=WFS&VERSION=1.1.0&REQUEST=GetFeature&TYPENAME=tarifzonen&SRSNAME=EPSG:4326&OUTPUTFORMAT=application/vnd.geo%2Bjson', rows.zurich)) },
  { id: 'kobenhavn', licence: 'CC0 1.0', licenceUrl: CC0, attribution: 'Københavns Kommune, Open Data DK',
    url: 'https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information',
    load: one('dk', 'København', geo('https://wfs-kbhkort.kk.dk/k101/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=k101:p_zoner_kbh&srsname=EPSG:4326&outputFormat=application%2Fjson', rows.kobenhavn)) },
  { id: 'helsinki', licence: 'CC BY 4.0', licenceUrl: CC_BY,
    attribution: 'Source: Parking payment zones. Maintainer: Helsingin kaupunkiympäristön toimiala / Maankäyttö ja kaupunkirakenne / Liikenne- ja katusuunnittelu. Downloaded from Helsinki Region Infoshare on {date}, licence CC BY 4.0.',
    url: 'https://hri.fi/data/en/dataset/helsingin-pysakoinnin-maksuvyohykkeet',
    load: one('fi', 'Helsinki', geo('https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=avoindata:Pysakoinnin_maksuvyohykkeet_alue&outputFormat=application/json&srsName=EPSG:4326', rows.helsinki)) },
  { id: 'grenoble', licence: 'ODbL 1.0', licenceUrl: ODBL, attribution: 'Ville de Grenoble, plan de stationnement — zones tarifaires (ODbL)',
    url: 'https://www.data.gouv.fr/datasets/plan-de-stationnement-zones-tarifaires-grenoble',
    load: one('fr', 'Grenoble', async get => grenoble(await get('https://data.metropolegrenoble.fr/sites/default/files/dataset/2025/02/28/b611d794-e7cf-431f-b2bf-f7bbc4df2a88/plan_de_stationnement_zones_tarifaires_grenoble_epsg4326.csv'))) },
  { id: 'rdw', licence: 'CC0 1.0', licenceUrl: CC0, attribution: 'RDW Open Data Parkeren (CC0)', url: 'https://opendata.rdw.nl/', load: loadRdw },
];

/* ---------- scriere ---------- */
export const slug = s => s.replace(/ø/gi, 'o').replace(/æ/gi, 'ae').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function build(dir, { sources = SOURCES, get = client(), now = Date.now(), log = console.log } = {}) {
  mkdirSync(dir, { recursive: true });
  let old = [];
  try { old = JSON.parse(readFileSync(`${dir}/index.json`, 'utf8')).cities; } catch { /* prima rulare */ }
  let cities = [...old];
  const failed = [], done = [];
  for (const s of sources) {
    try {
      const found = (await s.load(get)).filter(c => c.zones.length);
      if (!found.length) throw new Error('nicio zonă');
      const meta = { id: s.id, url: s.url, licence: s.licence, licenceUrl: s.licenceUrl, attribution: s.attribution.replace('{date}', new Date(now).toISOString().slice(0, 10)) };
      const entries = found.map(({ cc, city, zones }) => {
        const file = `${cc}-${slug(city)}.json`, bbox = [90, 180, -90, -180];
        for (const z of zones) for (const p of z.g) for (const [la, lo] of p[0]) {
          bbox[0] = Math.min(bbox[0], la); bbox[1] = Math.min(bbox[1], lo); bbox[2] = Math.max(bbox[2], la); bbox[3] = Math.max(bbox[3], lo);
        }
        writeFileSync(`${dir}/${file}`, JSON.stringify({ cc, city, at: now, source: meta, zones }));
        return { file, cc, city, n: zones.length, bbox, at: now, ...meta };
      });
      const files = new Set(entries.map(e => e.file));
      for (const e of cities.filter(e => e.id === s.id && !files.has(e.file))) rmSync(`${dir}/${e.file}`, { force: true });
      cities = [...cities.filter(e => e.id !== s.id), ...entries];
      done.push(s.id);
      log(`${s.id}: ${found.reduce((n, c) => n + c.zones.length, 0)} zone, ${found.length} orașe`);
    } catch (e) {
      failed.push(s.id);
      log(`${s.id}: EȘEC — ${e.message}${e.cause ? ` (${e.cause.code || e.cause.message})` : ''}`);
    }
  }
  cities.sort((a, b) => a.file.localeCompare(b.file));
  writeFileSync(`${dir}/index.json`, JSON.stringify({ at: now, cities }));
  return { done, failed, cities };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir = 'zones', ...ids] = process.argv.slice(2);
  const { done, failed, cities } = await build(dir, { sources: ids.length ? SOURCES.filter(s => ids.includes(s.id)) : SOURCES });
  console.log(`${cities.length} orașe; reușite: ${done.length}, eșuate: ${failed.length}${failed.length ? ` (${failed.join(', ')})` : ''}`);
  if (!done.length) process.exit(1);
}
