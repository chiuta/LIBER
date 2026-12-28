#!/usr/bin/env node
// Convertește un export KML (puncte, linii, poligoane) în public/parcari.geojson.
// Utilizare: node tools/import-parcari.js harta.kml [iesire.geojson]
import { readFileSync, writeFileSync } from 'node:fs';
const [, , src, out = 'public/parcari.geojson'] = process.argv;
if (!src) { console.error('Utilizare: node tools/import-parcari.js harta.kml [iesire.geojson]'); process.exit(1); }
const text = (s, tag) => (s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
const coords = s => text(s, 'coordinates').split(/\s+/).filter(Boolean).map(c => c.split(',').slice(0, 2).map(Number)).filter(c => c.length === 2 && c.every(Number.isFinite));
const features = [];
for (const [, pm] of readFileSync(src, 'utf8').matchAll(/<Placemark[^>]*>([\s\S]*?)<\/Placemark>/g)) {
  const c = coords(pm); if (!c.length) continue;
  const geometry = pm.includes('<Polygon') ? { type: 'Polygon', coordinates: [c] } : pm.includes('<LineString') ? { type: 'LineString', coordinates: c } : { type: 'Point', coordinates: c[0] };
  const name = text(pm, 'name'), locuri = Number((name + ' ' + text(pm, 'description')).match(/(\d+)\s*(?:de\s+)?locuri/i)?.[1]) || undefined;
  features.push({ type: 'Feature', properties: { name, locuri }, geometry });
}
if (!features.length) { console.error('Niciun element găsit în KML (un fișier .kmz trebuie întâi dezarhivat).'); process.exit(1); }
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }));
console.log(`${features.length} parcări → ${out}`);
