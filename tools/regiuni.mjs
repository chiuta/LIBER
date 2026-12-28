// LIBER — ce extrase Geofabrik acoperă toată lumea, împărțite în loturi. Apache-2.0 — Alexio.
//   node tools/regiuni.mjs [loturi] > plan.json   (citește indexul public Geofabrik)
import { pathToFileURL } from 'node:url';

const INDEX = 'https://download.geofabrik.de/index-v1-nogeom.json';
// reuniuni care repetă alte extrase; România vine din fetch-osm.mjs
const SKIP = /^(romania|dach|alps|britain-and-ireland|us|us-(midwest|northeast|pacific|south|west))$/;

/* continentele se desfac în copiii lor; SUA în state; restul rădăcinilor rămân întregi */
export function regions(index) {
  const all = index.features.map(f => f.properties);
  const kids = id => all.filter(p => p.parent === id);
  const out = new Map();
  const add = p => {
    const name = p.id.split('/').pop();
    if (/(^|\/)us$/.test(p.id) && kids(p.id).length) return kids(p.id).forEach(add);
    if (!SKIP.test(name) && p.urls?.pbf) out.set(p.id, { id: p.id, url: p.urls.pbf });
  };
  for (const root of all.filter(p => !p.parent)) (kids(root.id).length ? kids(root.id) : [root]).forEach(add);
  // dacă statele apar separat, „us” întreg ar fi descărcat degeaba
  if ([...out.keys()].some(k => k.startsWith('us/'))) out.delete('north-america/us');
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export const batches = (list, n) => Array.from({ length: n }, (_, i) => list.filter((_, j) => j % n === i)).filter(b => b.length);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await fetch(INDEX, { headers: { 'user-agent': 'LIBER/1.0 (+https://liber.fediverse.ro)' }, signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${INDEX}: HTTP ${r.status}`);
  const list = regions(await r.json());
  if (list.length < 150) throw new Error(`prea puține regiuni: ${list.length}`);
  process.stdout.write(JSON.stringify({ total: list.length, loturi: batches(list, Number(process.argv[2]) || 20) }));
}
