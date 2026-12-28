// LIBER — descarcă din OpenStreetMap parcările cu plată din București. Apache-2.0 — Alexio.
// Utilizare: node tools/fetch-osm.mjs [iesire.json]   (date © OpenStreetMap, licență ODbL)
import { writeFileSync } from 'node:fs';

const out = process.argv[2] || 'public/osm-parcari.json';
// parcările, apoi străzile cu nume aflate la cel mult 200 m de ele
const q = '[out:json][timeout:60];nwr["amenity"="parking"]["fee"="yes"]["access"!="private"](44.33,25.96,44.55,26.24)->.p;.p out center tags;'
  + 'way(around.p:200)["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian)$"]["name"];out tags geom;';

// distanța (în grade de latitudine) de la punct la segmentul a–b
const K = Math.cos(44.43 * Math.PI / 180);
function segDist(lat, lon, a, b) {
  const px = (lon - a.lon) * K, py = lat - a.lat, dx = (b.lon - a.lon) * K, dy = b.lat - a.lat;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - t * dx, py - t * dy);
}
function nearestStreet(lat, lon, streets) {
  let best = '', min = 200 / 111_200;
  for (const w of streets) for (let i = 1; i < w.geometry.length; i++) {
    const d = segDist(lat, lon, w.geometry[i - 1], w.geometry[i]);
    if (d < min) { min = d; best = w.tags.name; }
  }
  return best;
}

async function download() {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' },
    body: new URLSearchParams({ data: q }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Overpass HTTP ${r.status}`);
  const j = await r.json();
  const streets = j.elements.filter(e => e.tags?.highway && e.geometry);
  const p = j.elements
    .filter(e => e.tags?.amenity === 'parking')
    .map(e => {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      const street = e.tags.name ? '' : nearestStreet(lat, lon, streets);
      return [lat, lon, e.tags.name || (street && `Parcare ${street}`), Number(e.tags.capacity) || 0];
    })
    .filter(x => x[0]);
  if (j.remark || !p.length) throw new Error(`răspuns incomplet: ${j.remark || '0 parcări'}`);
  return p;
}

for (let i = 1; ; i++) {
  try {
    const p = await download();
    writeFileSync(out, JSON.stringify({ at: Date.now(), source: '© OpenStreetMap contributors, ODbL', p }));
    console.log(`${p.length} parcări → ${out}`);
    break;
  } catch (e) {
    console.error(`încercarea ${i}: ${e.message}`);
    if (i === 3) process.exit(1);
    await new Promise(res => setTimeout(res, i * 30_000));
  }
}
