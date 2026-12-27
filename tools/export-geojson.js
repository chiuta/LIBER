#!/usr/bin/env node
'use strict';
/**
 * LIBER — export GeoJSON (un poligon pe celulă) din /api/export, pentru QGIS / geojson.io / uMap.
 *
 *   node tools/export-geojson.js [--url http://127.0.0.1:8787 | --in export.json] [--out liber.geojson]
 *                                [--bbox s,w,n,e] [--min-n 0] [--only free|busy|mixed|predicted|unknown]
 *
 * Proprietăți pe celulă: id, score, n, pred, predN, last (ISO), status, histFree, histTaken,
 * histTotal, centerLat, centerLon. „status” reproduce clasificarea din aplicație:
 *   free      scor > 0.3            busy  scor < −0.3        mixed  rapoarte live, scor între ±0.3
 *   predicted fără rapoarte live, dar cu istoric (pred = probabilitatea estimată de loc liber)
 *   unknown   nimic
 * Apache-2.0 — Alexandru-Ionuț Chiuță (Alexio).
 */
const fs = require('node:fs');

const args = process.argv.slice(2);
const opt = { url: 'http://127.0.0.1:8787', in: null, out: 'liber.geojson', bbox: null, minN: 0, only: null };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--url') opt.url = args[++i];
  else if (a === '--in') opt.in = args[++i];
  else if (a === '--out') opt.out = args[++i];
  else if (a === '--bbox') opt.bbox = args[++i];
  else if (a === '--min-n') opt.minN = Number(args[++i]);
  else if (a === '--only') opt.only = args[++i];
  else if (a === '-h' || a === '--help') { console.log('vezi antetul fișierului'); process.exit(0); }
  else { console.error(`argument necunoscut: ${a}`); process.exit(2); }
}
let bbox = null;
if (opt.bbox) {
  const a = opt.bbox.split(',').map(Number);
  if (a.length !== 4 || a.some(x => !Number.isFinite(x))) { console.error('--bbox s,w,n,e'); process.exit(2); }
  bbox = { s: Math.min(a[0], a[2]), w: Math.min(a[1], a[3]), n: Math.max(a[0], a[2]), e: Math.max(a[1], a[3]) };
}

function status(c) {
  if (c.n > 0) return c.score > 0.3 ? 'free' : c.score < -0.3 ? 'busy' : 'mixed';
  if (c.predN > 0 && c.pred != null) return 'predicted';
  return 'unknown';
}
const round = (x, d = 7) => Number(x.toFixed(d));

async function load() {
  if (opt.in) return JSON.parse(fs.readFileSync(opt.in, 'utf8'));
  const url = `${opt.url.replace(/\/+$/, '')}/api/export`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
}

async function main() {
  const exp = await load();
  const cellDeg = Number(exp.cellDeg) || 0.0005;
  const features = [];
  const counts = { free: 0, busy: 0, mixed: 0, predicted: 0, unknown: 0 };
  for (const [id, c] of Object.entries(exp.cells || {})) {
    const [a, b] = id.split('_').map(Number);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const s = a * cellDeg, w = b * cellDeg, n = s + cellDeg, e = w + cellDeg;
    if (bbox && !(n > bbox.s && s < bbox.n && e > bbox.w && w < bbox.e)) continue;
    if ((c.n || 0) < opt.minN) continue;
    const st = status(c);
    if (opt.only && st !== opt.only) continue;
    counts[st]++;
    const hist = Array.isArray(c.hist) ? c.hist : [];
    const histFree = hist.slice(0, 168).reduce((x, y) => x + y, 0);
    const histTaken = hist.slice(168).reduce((x, y) => x + y, 0);
    features.push({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[[round(w), round(s)], [round(e), round(s)], [round(e), round(n)], [round(w), round(n)], [round(w), round(s)]]] },
      properties: {
        id, status: st, score: c.score ?? null, n: c.n ?? 0, pred: c.pred ?? null, predN: c.predN ?? 0,
        last: c.last ? new Date(c.last).toISOString() : null,
        histFree, histTaken, histTotal: histFree + histTaken,
        centerLat: round(s + cellDeg / 2), centerLon: round(w + cellDeg / 2),
      },
    });
  }
  const fc = {
    type: 'FeatureCollection',
    name: 'LIBER',
    crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
    exportedAt: exp.exportedAt ? new Date(exp.exportedAt).toISOString() : new Date().toISOString(),
    cellDeg,
    features,
  };
  const text = JSON.stringify(fc);
  if (opt.out === '-') process.stdout.write(text + '\n');
  else fs.writeFileSync(opt.out, text);
  console.error(`[geojson] ${features.length} celule → ${opt.out === '-' ? 'stdout' : opt.out} (${(Buffer.byteLength(text) / 1024).toFixed(1)} KB): ` +
    Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', '));
}
main().catch(err => { console.error('[geojson]', err.cause?.message || err.message); process.exit(1); });
