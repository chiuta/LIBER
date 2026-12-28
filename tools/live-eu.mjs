// LIBER — locuri libere în timp real din fluxuri deschise europene. Apache-2.0 — Alexio.
//   node tools/live-eu.mjs [fișier ieșire]      (implicit: live-eu.json)
// Ieșire: { at, sources: { id: { name, licence, url, attribution, ok, count } },
//           p: [ { s: id, name, lat, lon, free, total|null, t: ms măsurare } ] }
// Sursele fără licență verificată sau oprite de robots.txt nu se adaugă aici.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const UA = 'LIBER/1.0 (+https://liber.fediverse.ro)';
const MIN = 60000;
const CC0 = 'CC0 1.0', BY4 = 'CC BY 4.0', DLBY = 'dl-de/by-2.0';

export async function get(url, headers = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(40000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${new URL(url).host}`);
  return { text: await r.text(), modified: r.headers.get('last-modified') };
}
const json = async (g, url, headers) => JSON.parse((await g(url, headers)).text);

/* oră locală fără fus („2026-12-28 23:55:00”) → ms UTC */
export function local(s, tz) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(s || '');
  if (!m) return NaN;
  const [, y, mo, d, h, mi, se = 0] = m;
  const u = Date.UTC(y, mo - 1, d, h, mi, se);
  const f = new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return u - (Date.parse(f.format(u).replace(' ', 'T') + 'Z') - u);
}

const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));
const csv = text => text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => {
  const out = []; let c = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const x = l[i];
    if (q) { if (x !== '"') c += x; else if (l[i + 1] === '"') c += l[++i]; else q = false; }
    else if (x === '"') q = true;
    else if (x === ',') { out.push(c); c = ''; }
    else c += x;
  }
  out.push(c);
  return out;
});
const records = text => { const [h, ...rows] = csv(text); return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
const slug = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* ── parsere (pure): primesc răspunsul brut, întorc rânduri ── */
export function zurich(rss, geo) {
  const where = new Map();
  for (const f of geo.features || []) if (f.geometry?.type === 'Point') where.set(slug(f.properties.name), f);
  return [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, x]) => {
    const tag = n => (new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(x)?.[1] || '').trim().replace(/&amp;/g, '&');
    const name = tag('title').split(' / ')[0].replace(/^(Parkhaus|Parkplatz|Parkgarage)\s+/, '');
    const state = /^open\s*\/\s*(\d+)$/.exec(tag('description'));
    const f = where.get(slug(name));
    if (!state || !f) return [];
    const [lon, lat] = f.geometry.coordinates;
    return [{ name, lat, lon, free: +state[1], total: num(f.properties.anzahl_oeffentliche_pp), t: Date.parse(tag('dc:date') || tag('pubDate')) }];
  });
}

export function koeln(j) {
  return (j.features || []).map(({ attributes: a, geometry: g }) => ({
    name: a.parkhaus || a.identifier, lat: g?.y, lon: g?.x, free: num(a.kapazitaet), total: NaN, t: local(a.timestamp, 'Europe/Berlin'),
  }));
}

export function finland(facilities, utilizations) {
  const byId = new Map((facilities.results || []).map(f => [f.id, f])), best = new Map();
  for (const u of utilizations) {
    if (u.capacityType !== 'CAR' || u.openNow === false) continue;
    // o instalație poate avea mai multe utilizări; preferăm park & ride
    if (!best.has(u.facilityId) || u.usage === 'PARK_AND_RIDE') best.set(u.facilityId, u);
  }
  return [...best.values()].flatMap(u => {
    const f = byId.get(u.facilityId);
    const ring = f?.location?.coordinates?.[0];
    if (!ring?.length) return [];
    const avg = i => ring.reduce((s, p) => s + p[i], 0) / ring.length;
    return [{ name: f.name?.fi || f.name?.en, lat: avg(1), lon: avg(0), free: num(u.spacesAvailable), total: num(u.capacity), t: Date.parse(u.timestamp) }];
  });
}

export function gdansk(list, state) {
  const by = new Map((list.parkingLots || []).map(p => [String(p.id), p]));
  return (state.parkingLots || []).flatMap(s => {
    const p = by.get(String(s.parkingId));
    return p ? [{ name: p.name, lat: p.location.latitude, lon: p.location.longitude, free: num(s.availableSpots), total: NaN, t: Date.parse(s.lastUpdate) }] : [];
  });
}

/* CSV-ul de ocupare nu are oră: folosim Last-Modified */
export function malaga(occupancy, catalogue, modified) {
  const by = new Map(records(catalogue).map(r => [r.id, r]));
  return records(occupancy).flatMap(o => {
    const p = by.get(o.id);
    return p ? [{ name: p.nombre, lat: num(p.latitude), lon: num(p.longitude), free: num(o.libres), total: NaN, t: Date.parse(modified) }] : [];
  });
}

export function cork(text) {
  return records(text).map(r => ({ name: r.name, lat: num(r.latitude), lon: num(r.longitude), free: num(r.free_spaces), total: num(r.spaces), t: local(r.date, 'Europe/Dublin') }));
}

export function tyrol(j) {
  return (j.data || []).map(r => ({
    name: r.sname, lat: r.scoordinate?.y, lon: r.scoordinate?.x, free: num(r.mvalue), total: num(r.smetadata?.capacity),
    t: Date.parse(String(r.mvalidtime).replace(' ', 'T')),
  }));
}

export function mobidata(j) {
  return (j.items || []).filter(i => i.has_realtime_data && i.purpose === 'CAR' && i.realtime_opening_status !== 'CLOSED').map(i => ({
    name: i.name, lat: i.lat, lon: i.lon, free: num(i.realtime_free_capacity), total: num(i.realtime_capacity ?? i.capacity), t: Date.parse(i.realtime_data_updated_at),
  }));
}

/* ── surse ── */
const GD = 'https://ckan.multimediagdansk.pl/dataset/cb1e2708-aec1-4b21-9c8c-db2626ae31a6/resource/d361dff3-202b-402d-92a5-445d8ba6fd7f/download/parking-lots.json';
const MA = 'https://datosabiertos.malaga.eu/recursos/aparcamientos/ocupappublicosmun/';
const bw = (uid, who, licence) => ({
  id: `bw-${uid}`, name: who, licence, url: 'https://mobidata-bw.de/dataset/gebuendelte-parkdaten-bw', attribution: `${who} / MobiData BW, ${licence}`,
  load: async g => mobidata(await json(g, `https://api.mobidata-bw.de/park-api/api/public/v3/parking-sites?source_uid=${uid}`)),
});

export const SOURCES = [
  {
    id: 'zurich', name: 'Parkleitsystem Stadt Zürich', licence: CC0, url: 'https://data.stadt-zuerich.ch/dataset/parkleitsystem', attribution: 'Stadt Zürich, CC0',
    load: async g => zurich((await g('http://www.pls-zh.ch/plsFeed/rss')).text,
      await json(g, 'https://www.ogd.stadt-zuerich.ch/wfs/geoportal/Oeffentlich_zugaengliche_Parkhaeuser?service=WFS&version=1.1.0&request=GetFeature&typename=poi_parkhaus_view&outputFormat=application/vnd.geo%2Bjson')),
  },
  {
    id: 'koeln', name: 'Parkhausbelegung Köln', licence: 'dl-de/zero-2.0', url: 'https://www.offenedaten-koeln.de/dataset/parkhausbelegung', attribution: 'Stadt Köln, dl-de/zero-2.0',
    load: async g => koeln(await json(g, 'https://www.stadt-koeln.de/externe-dienste/open-data/parking-ts.php')),
  },
  {
    id: 'finland', name: 'Fintraffic LIIPI', licence: BY4, url: 'https://parking.fintraffic.fi/docs/index.html', attribution: 'Fintraffic / liipi.fi, CC BY 4.0', maxAge: 60 * MIN,
    load: async g => {
      const h = { 'Digitraffic-User': 'LIBER/1.0' };
      return finland(await json(g, 'https://parking.fintraffic.fi/api/v1/facilities', h), await json(g, 'https://parking.fintraffic.fi/api/v1/utilizations', h));
    },
  },
  {
    id: 'gdansk', name: 'Otwarte dane Tristar w Gdańsku', licence: BY4, url: 'https://ckan.multimediagdansk.pl/dataset/otwarte-dane-tristar-w-gdansku',
    attribution: 'Źródło danych: Biuro Informatyki UM w Gdańsku, CC BY 4.0',
    load: async g => gdansk(await json(g, GD), await json(g, 'https://ckan2.multimediagdansk.pl/parkingLots')),
  },
  {
    id: 'malaga', name: 'Aparcamientos municipales de Málaga', licence: BY4, url: 'https://datosabiertos.malaga.eu/dataset/ocupacion-aparcamientos-publicos-municipales', attribution: 'Ayuntamiento de Málaga, CC BY 4.0',
    load: async (g, pause) => {
      const o = await g(MA + 'ocupappublicosmun.csv');
      await pause(10000); // Crawl-delay din robots.txt
      return malaga(o.text, (await g(MA + 'catalogo.csv')).text, o.modified);
    },
  },
  {
    id: 'cork', name: 'Cork City Parking', licence: BY4, url: 'https://data.corkcity.ie/dataset/parking', attribution: 'Cork City Council, CC BY 4.0',
    load: async g => cork((await g('https://data.corkcity.ie/datastore/dump/f4677dac-bb30-412e-95a8-d3c22134e3c0')).text),
  },
  {
    // doar originile cu licență CC0 declarată în metadatele Open Data Hub
    id: 'southtyrol', name: 'Open Data Hub South Tyrol (skidata, FBK)', licence: CC0, url: 'https://docs.opendatahub.com/licensing', attribution: 'Open Data Hub (NOI Techpark), skidata / FBK, CC0',
    load: async g => tyrol(await json(g, 'https://mobility.api.opendatahub.com/v2/flat/ParkingStation/free/latest?limit=-1&where=sorigin.in.(skidata,FBK),sactive.eq.true')),
  },
  bw('freiburg', 'Stadt Freiburg', DLBY),
  bw('freiburg_p_r_sensors', 'Stadt Freiburg', DLBY),
  bw('karlsruhe', 'Stadt Karlsruhe', BY4),
  bw('konstanz', 'Stadt Konstanz', BY4),
  ...['vaihingen', 'kirchheim', 'neustadt', 'bondorf'].map(x => bw(`vrs_${x}`, 'Verband Region Stuttgart', DLBY)),
];

/* aruncă rândurile incomplete sau vechi */
export function clean(rows, now, maxAge = 30 * MIN) {
  return rows.flatMap(r => {
    const { name, lat, lon, free, total, t } = r;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!lat && !lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return [];
    if (!Number.isInteger(free) || free < 0 || !(now - t <= maxAge && t - now <= 5 * MIN)) return [];
    return [{ name: String(name || 'P').trim().slice(0, 60), lat: +lat.toFixed(5), lon: +lon.toFixed(5), free, total: total > 0 && total >= free ? total : null, t }];
  });
}

export async function collect(sources = SOURCES, { fetcher = get, pause = ms => new Promise(r => setTimeout(r, ms)), now } = {}) {
  const results = await Promise.allSettled(sources.map(s => s.load(fetcher, pause)));
  const at = now ?? Date.now(), out = { at, sources: {}, p: [] };
  sources.forEach((s, i) => {
    const res = results[i], rows = res.status === 'fulfilled' ? clean(res.value, at, s.maxAge) : [];
    out.sources[s.id] = { name: s.name, licence: s.licence, url: s.url, attribution: s.attribution, ok: res.status === 'fulfilled', count: rows.length };
    if (res.status === 'rejected') out.sources[s.id].error = String(res.reason?.message || res.reason).slice(0, 120);
    out.p.push(...rows.map(r => ({ s: s.id, ...r })));
  });
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || 'live-eu.json';
  const out = await collect();
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(out));
  for (const [id, s] of Object.entries(out.sources)) console.log(`${id}: ${s.ok ? s.count : 'EȘEC ' + s.error}`);
  console.log(`${out.p.length} parcări cu locuri libere → ${file}`);
}
