// LIBER — parcările publice din OpenStreetMap, câte un fișier pe județ. Apache-2.0 — Alexio.
// Utilizare: node tools/fetch-osm.mjs <director>   (date © OpenStreetMap, licență ODbL)
// Reîmprospătează doar județele mai vechi de 20 h, în limita a LIBER_BUDGET_MIN minute; restul rămân pentru rularea următoare.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

// București, Ilfov și împrejurimile primele, apoi restul țării
export const COUNTIES = 'B IF PH CL AG GR DB IL TR BZ AB AR BC BH BN BR BT BV CJ CS CT CV DJ GJ GL HD HR IS MH MM MS NT OT SB SJ SM SV TL TM VL VN VS'.split(' ');
const PUBLISHED = 'https://liber.fediverse.ro/app/osm/';

/* tariful: 0 necunoscut, 1 cu plată, 2 gratuit, 3 cu plată la sector, 4 cu plată la Primăria Capitalei */
export const DATA_VERSION = 3;
export function kindOf(tags = {}) {
  const sides = ['both', 'left', 'right'].map(s => tags[`parking:${s}:fee`]).filter(Boolean);
  const fee = tags.fee || (sides.length && sides.every(v => v === 'no') ? 'no' : sides.find(v => v !== 'no'));
  if (!fee) return 0;
  if (fee === 'no') return 2;
  const op = `${tags.operator || ''}`;
  if (/sector(ul(ui)?)?\s*[1-6]|\bADPB?\b|administra[tț]ia (comercial|domeniului)/i.test(op)) return 3;
  if (/CMPB|compania municipal|prim[aă]ria (municipiului|capitalei)|parking bucure/i.test(op)) return 4;
  return 1;
}
/* străzi anunțate public (doar pe porțiuni): tarif 5 = cu plată la Sectorul 6, 6 = trec la parcare de reședință */
export const SECTOR_STREETS = [
  { sector: 6, kind: 5, names: ['Bulevardul Iuliu Maniu', 'Șoseaua Virtuții', 'Strada Lujerului', 'Bulevardul Drumul Taberei', 'Drumul Taberei', 'Strada Drumul Taberei', 'Drumul Sării', 'Strada Costin Nenițescu', 'Drumul Valea Doftanei', 'Strada Econom Cezărescu', 'Strada Economu Cezărescu', 'Strada Boișoara'] },
  { sector: 1, kind: 6, names: ['.*Trotușului', '.*Ath?anasie Enescu', 'Strada Copilului', '.*Herm+an+ Oberth', 'Strada Lainici', '.*Constantin Buzdugan', '.*Petrovici.?Pavlov', '.*Daniel Ciugureanu', '.*Aristotel Papia', '.*Ionescu.*Emanoil', '.*Emanoil Ionescu', '.*Ion Inculeț', 'Strada Sutașului', 'Strada Țintașului', 'Strada Siret'] },
  { sector: 5, kind: 6, names: ['Strada Mihail Cioran'] },
];
export function toLines(elements) {
  const seen = new Map();
  for (const w of elements) {
    if (!w.tags?.highway || !w.geometry) continue;
    let k = Object.keys(w.tags).some(x => /^parking:(both|left|right):fee$/.test(x)) ? kindOf(w.tags) : 0;
    if (w.mark) k = w.mark;
    if (k && !seen.has(w.id)) seen.set(w.id, [k, w.tags.name || '', w.geometry.map(g => [+g.lat.toFixed(5), +g.lon.toFixed(5)])]);
  }
  return [...seen.values()];
}

function query(c) {
  const area = c === 'B' ? 'area["ISO3166-2"="RO-B"]->.a;' : `area["ISO3166-2"="RO-${c}"]->.a;`;
  const filter = '["access"!~"^(private|no|customers|permit)$"]';
  // străzile cu tarif de parcare marcat și, în București, cele anunțate de Sectorul 6
  const lines = 'way(area.a)["highway"][~"^parking:(both|left|right):fee$"~"."];out tags geom;';
  return `[out:json][timeout:180];${area}nwr["amenity"="parking"]${filter}(area.a)->.p;.p out center tags;`
    + 'way(around.p:200)["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian)$"]["name"];out tags geom;' + lines;
}

/* indexul segmentelor de stradă pe o grilă, ca să găsim repede strada cea mai apropiată */
const STEP = .004, K = Math.cos(45.5 * Math.PI / 180);
function segDist(lat, lon, a, b) {
  const px = (lon - a.lon) * K, py = lat - a.lat, dx = (b.lon - a.lon) * K, dy = b.lat - a.lat;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - t * dx, py - t * dy);
}
export function toList(elements) {
  const grid = new Map();
  for (const w of elements) if (w.tags?.highway && w.geometry) for (let i = 1; i < w.geometry.length; i++) {
    const a = w.geometry[i - 1], b = w.geometry[i];
    for (let y = Math.floor(Math.min(a.lat, b.lat) / STEP); y <= Math.floor(Math.max(a.lat, b.lat) / STEP); y++)
      for (let x = Math.floor(Math.min(a.lon, b.lon) / STEP); x <= Math.floor(Math.max(a.lon, b.lon) / STEP); x++) {
        const k = y + '_' + x; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a, b, w.tags.name]);
      }
  }
  const nearest = (lat, lon) => {
    let best = '', min = 200 / 111_200;
    const y0 = Math.floor(lat / STEP), x0 = Math.floor(lon / STEP);
    for (let y = y0 - 1; y <= y0 + 1; y++) for (let x = x0 - 1; x <= x0 + 1; x++)
      for (const [a, b, name] of grid.get(y + '_' + x) || []) { const d = segDist(lat, lon, a, b); if (d < min) { min = d; best = name; } }
    return best;
  };
  return elements.filter(e => e.tags?.amenity === 'parking').map(e => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!lat) return null;
    const street = e.tags.name ? '' : nearest(lat, lon);
    return [lat, lon, e.tags.name || (street ? `Parcare ${street}` : 'Parcare'), Number(e.tags.capacity) || 0, kindOf(e.tags)];
  }).filter(Boolean);
}

async function download(c) {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' },
    body: new URLSearchParams({ data: query(c) }),
    signal: AbortSignal.timeout(200_000),
  });
  if (!r.ok) throw new Error(`Overpass HTTP ${r.status}`);
  const j = await r.json();
  const p = toList(j.elements);
  if (j.remark || !p.length) throw new Error(`răspuns incomplet: ${j.remark || '0 parcări'}`);
  const extra = c === 'B' ? await sectorStreets() : [];
  return { p, l: toLines([...(extra || []), ...j.elements]), partial: !extra };
}
async function sectorStreets() {
  const q = '[out:json][timeout:120];area["ISO3166-2"="RO-B"]->.b;' + SECTOR_STREETS.map(x => `rel(area.b)["boundary"="administrative"]["name"="Sector ${x.sector}"];map_to_area->.s;way(area.s)["highway"]["name"~"^(${x.names.join('|')})$"];out tags geom;make sep s="${x.sector}";out;`).join('');
  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' }, body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(150_000) });
    if (!r.ok) throw new Error(`Overpass HTTP ${r.status}`);
    const j = await r.json(), e = markStreets(j.elements);
    if (j.remark || !e.length) throw new Error(`răspuns incomplet: ${j.remark || '0 străzi'}`);
    console.log(`străzi pe sectoare: ${e.length} segmente, ${new Set(e.map(w => w.tags.name)).size} străzi`); return e;
  } catch (e) { console.error(`străzi pe sectoare: ${e.message}`); return null; }
}
/* grupurile din răspuns sunt separate de elementele „sep”, în ordinea din SECTOR_STREETS */
export function markStreets(elements) {
  let i = 0; const out = [];
  for (const w of elements) if (w.type === 'sep') i++; else if (SECTOR_STREETS[i]) out.push({ ...w, mark: SECTOR_STREETS[i].kind });
  return out;
}

/* toate localitățile (orașe, comune, sate), cu județul lor */
export function toPlaces(elements) {
  const out = []; let county = '';
  for (const e of elements) {
    if (e.type === 'area') county = String(e.tags?.['ISO3166-2'] || '').slice(3);
    else if (e.tags?.name && e.lat) out.push([e.tags.name, county, +e.lat.toFixed(4), +e.lon.toFixed(4)]);
  }
  return out;
}
async function places(dir) {
  const file = `${dir}/localitati.json`;
  let old = null; try { old = JSON.parse(readFileSync(file, 'utf8')); } catch {}
  if (old && Date.now() - old.at < 7 * 86400_000) return;
  const q = '[out:json][timeout:180];area["ISO3166-2"~"^RO-"]->.all;foreach.all->.a(.a out tags;node(area.a)["place"~"^(city|town|village)$"];out;);';
  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' }, body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(200_000) });
    if (!r.ok) throw new Error(`Overpass HTTP ${r.status}`);
    const j = await r.json(), p = toPlaces(j.elements);
    if (j.remark || p.length < 5000) throw new Error(`răspuns incomplet: ${j.remark || p.length}`);
    writeFileSync(file, JSON.stringify({ at: Date.now(), p }));
    console.log(`localități: ${p.length}`);
  } catch (e) { console.error(`localități: ${e.message}`); }
}

const sleep = ms => new Promise(res => setTimeout(res, ms));
const read = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
function writeIndex(dir) {
  const files = {};
  for (const c of COUNTIES) {
    const d = read(`${dir}/${c}.json`); if (!d?.p?.length) continue;
    const la = d.p.map(x => x[0]), lo = d.p.map(x => x[1]);
    files[c] = { b: [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)], n: d.p.length, at: d.at };
  }
  writeFileSync(`${dir}/index.json`, JSON.stringify({ source: '© OpenStreetMap contributors, ODbL', files }));
  return Object.keys(files).length;
}

if (process.argv[1]?.endsWith('fetch-osm.mjs')) {
  const dir = process.argv[2] || 'public/osm';
  mkdirSync(dir, { recursive: true });
  const end = Date.now() + (Number(process.env.LIBER_BUDGET_MIN) || 12) * 60_000;
  let failures = 0;
  await places(dir);
  for (const c of COUNTIES) {
    const file = `${dir}/${c}.json`;
    let old = read(file);
    if (!old) try { const r = await fetch(PUBLISHED + c + '.json'); if (r.ok) { old = await r.json(); writeFileSync(file, JSON.stringify(old)); } } catch {}
    if (old?.v === DATA_VERSION && Date.now() - old.at < 20 * 3600_000) continue;
    if (Date.now() > end || failures >= 5) continue;
    try {
      const { p, l, partial } = await download(c);
      // dacă lipsesc străzile pe sectoare, fișierul expiră într-o oră în loc de 20
      writeFileSync(file, JSON.stringify({ at: Date.now() - (partial ? 19 * 3600_000 : 0), v: DATA_VERSION, p, l }));
      console.log(`${c}: ${p.length} parcări`); failures = 0;
      await sleep(5000);
    } catch (e) { console.error(`${c}: ${e.message}`); failures++; await sleep(30_000); }
  }
  console.log(`județe disponibile: ${writeIndex(dir)}/${COUNTIES.length}`);
}
