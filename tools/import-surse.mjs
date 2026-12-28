// Surse publice suplimentare → public/surse.json.  node tools/import-surse.mjs <records.geojson Arad> <sitpark.json Cluj>
import { readFileSync, writeFileSync } from 'node:fs';
const [arad, cluj] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, 'utf8')));
const AR = ['https://www.reconsarad.ro/parcari-cu-plata', 'Recons Arad; geometrie © OpenStreetMap (arad-parking-data)'];
const CJ = ['https://data.e-primariaclujnapoca.ro/sitpark.json', 'Primăria Cluj-Napoca'];
const r5 = x => +(+x).toFixed(5);
const out = { p: [], l: [], s: [AR, CJ] };
for (const f of arad.features) {
  const g = f.geometry; if (!g) continue;
  const name = f.properties.name.split(' (')[0].trim() + ` · zona ${f.properties.zone}`;
  for (const part of g.type === 'LineString' ? [g.coordinates] : g.coordinates)
    out.l.push([1, name, part.map(([x, y]) => [r5(y), r5(x)]), 0]);
}
for (const c of cluj) out.p.push([r5(c.lat), r5(c.lon), c.denumire, Number(c.capacitate) || 0, /ride/i.test(c.denumire) ? 0 : 1, 1]);
writeFileSync(new URL('../public/surse.json', import.meta.url), JSON.stringify(out));
console.log(out.p.length, 'puncte,', out.l.length, 'tronsoane');
