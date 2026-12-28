// LIBER — parcările din SEE și Elveția (date © OpenStreetMap, ODbL). Apache-2.0 — Alexio.
//   node tools/europa.mjs convert < export.geojsonseq > TARA.ndjson
//   node tools/europa.mjs tiles <director cu .ndjson> <director ieșire>
import { createReadStream, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { kindOf } from './fetch-osm.mjs';

export function toPoint(f) {
  const t = f.properties || {};
  if (t.amenity !== 'parking' || /^(private|no|customers|permit)$/.test(t.access || '')) return null;
  let a = 90, b = 180, c = -90, d = -180;
  (function walk(x) {
    if (typeof x[0] === 'number') { b = Math.min(b, x[0]); d = Math.max(d, x[0]); a = Math.min(a, x[1]); c = Math.max(c, x[1]); }
    else x.forEach(walk);
  })(f.geometry.coordinates);
  const k = kindOf(t);
  // tarifele pe sectoare sau la primărie există doar la București
  return [f.id, +((a + c) / 2).toFixed(5), +((b + d) / 2).toFixed(5), String(t.name || '').slice(0, 60), parseInt(t.capacity, 10) || 0, k > 2 ? 1 : k];
}

/* plăci de 1° × 1°; index: cheie → [număr, lat medie, lon medie, necunoscut, plătit, gratuit] */
export function toTiles(rows) {
  const tiles = new Map(), seen = new Set();
  for (const [id, lat, lon, name, cap, k] of rows) {
    if (seen.has(id)) continue; seen.add(id);
    const key = `${Math.floor(lat)}_${Math.floor(lon)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push([lat, lon, name || 'P', cap, k]);
  }
  const index = {};
  for (const [key, p] of tiles) {
    const s = [p.length, 0, 0, 0, 0, 0];
    for (const x of p) { s[1] += x[0]; s[2] += x[1]; s[3 + x[4]]++; }
    s[1] = +(s[1] / p.length).toFixed(3); s[2] = +(s[2] / p.length).toFixed(3);
    index[key] = s;
  }
  return { tiles, index };
}

async function* lines(stream) { for await (const l of createInterface({ input: stream, crlfDelay: Infinity })) if (l.trim()) yield l; }

const [cmd, src, out] = process.argv.slice(2);
if (cmd === 'convert') {
  for await (const l of lines(process.stdin)) {
    const p = toPoint(JSON.parse(l.replace(/^\x1e/, '')));
    if (p) process.stdout.write(JSON.stringify(p) + '\n');
  }
} else if (cmd === 'tiles') {
  const rows = [];
  for (const f of readdirSync(src).filter(f => f.endsWith('.ndjson')))
    for await (const l of lines(createReadStream(`${src}/${f}`))) rows.push(JSON.parse(l));
  const { tiles, index } = toTiles(rows);
  mkdirSync(out, { recursive: true });
  for (const [key, p] of tiles) writeFileSync(`${out}/${key}.json`, JSON.stringify({ p }));
  writeFileSync(`${out}/index.json`, JSON.stringify({ source: '© OpenStreetMap contributors, ODbL', at: Date.now(), tiles: index }));
  console.log(`${rows.length} parcări, ${tiles.size} plăci`);
}
