// LIBER — descarcă din OpenStreetMap parcările cu plată din București. Apache-2.0 — Alexio.
// Utilizare: node tools/fetch-osm.mjs [iesire.json]   (date © OpenStreetMap, licență ODbL)
import { writeFileSync } from 'node:fs';

const out = process.argv[2] || 'public/osm-parcari.json';
const q = '[out:json][timeout:60];nwr["amenity"="parking"]["fee"="yes"]["access"!="private"](44.33,25.96,44.55,26.24);out center tags;';

async function download() {
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' },
    body: new URLSearchParams({ data: q }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Overpass HTTP ${r.status}`);
  const j = await r.json();
  const p = j.elements
    .map(e => [e.lat ?? e.center?.lat, e.lon ?? e.center?.lon, e.tags?.name || '', Number(e.tags?.capacity) || 0])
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
