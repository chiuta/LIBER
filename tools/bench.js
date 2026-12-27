#!/usr/bin/env node
'use strict';
/**
 * LIBER — benchmark pentru server/server.js (fetch nativ, fără dependențe).
 *
 *   node tools/bench.js [--url http://127.0.0.1:8787] [--n 2000] [--concurrency 50] [--devices 500]
 *                       [--reads 20] [--bbox 44.33,25.95,44.55,26.25] [--no-xff]
 *
 * 1) trimite N rapoarte POST /api/report în paralel (celule aleatoare din bbox, N dispozitive) și
 *    măsoară debitul (req/s) și latența p50 / p95 / p99;
 * 2) citește de R ori GET /api/cells pentru un bbox mare (implicit tot Bucureștiul, ~0.066 grade²)
 *    și măsoară latența, numărul de celule și mărimea răspunsului;
 * 3) afișează GET /api/stats.
 *
 * Notă: serverul limitează 30 rapoarte/min/IP, iar X-Forwarded-For e luat în seamă doar cu LIBER_TRUST_PROXY=1 (pornește serverul așa pentru bench).
 * Implicit, bench-ul trimite un X-Forwarded-For diferit pe fiecare cerere, ca să măsoare debitul
 * serverului și nu limitatorul. Cu --no-xff se măsoară comportamentul real al limitatorului (429).
 * Apache-2.0 — Alexandru-Ionuț Chiuță (Alexio).
 */
const { performance } = require('node:perf_hooks');

const args = process.argv.slice(2);
const opt = { url: 'http://127.0.0.1:8787', n: 2000, concurrency: 50, devices: 500, reads: 20, bbox: '44.33,25.95,44.55,26.25', xff: true };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--url') opt.url = args[++i];
  else if (a === '--n') opt.n = Number(args[++i]);
  else if (a === '--concurrency') opt.concurrency = Number(args[++i]);
  else if (a === '--devices') opt.devices = Number(args[++i]);
  else if (a === '--reads') opt.reads = Number(args[++i]);
  else if (a === '--bbox') opt.bbox = args[++i];
  else if (a === '--no-xff') opt.xff = false;
  else if (a === '-h' || a === '--help') { console.log('vezi antetul fișierului'); process.exit(0); }
  else { console.error(`argument necunoscut: ${a}`); process.exit(2); }
}
opt.url = opt.url.replace(/\/+$/, '');
const [s, w, n, e] = opt.bbox.split(',').map(Number);
if ([s, w, n, e].some(x => !Number.isFinite(x))) { console.error('--bbox s,w,n,e'); process.exit(2); }

const TYPES = ['free', 'free', 'free', 'leaving', 'taken', 'taken', 'confirm', 'deny'];
const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : NaN;
const ms = x => `${x.toFixed(1)} ms`;

async function main() {
  // --- verificare server ---
  let version;
  try { version = await (await fetch(`${opt.url}/api/version`)).json(); }
  catch (err) { console.error(`[bench] nu pot contacta ${opt.url}: ${err.cause?.message || err.message}`); process.exit(1); }
  console.log(`[bench] ${version.app} v${version.version} la ${opt.url}  (cellDeg ${version.cellDeg}, τ ${version.tau}s${version.demo ? ', DEMO' : ''})`);
  console.log(`[bench] POST /api/report: n=${opt.n}, concurență=${opt.concurrency}, dispozitive=${opt.devices}, X-Forwarded-For=${opt.xff ? 'da (per cerere)' : 'nu'}`);

  // --- scriere ---
  const lat = [], statuses = {}; let errors = 0, next = 0;
  const t0 = performance.now();
  async function worker() {
    for (;;) {
      const i = next++; if (i >= opt.n) return;
      const body = JSON.stringify({
        lat: s + Math.random() * (n - s), lon: w + Math.random() * (e - w),
        type: TYPES[Math.floor(Math.random() * TYPES.length)],
        device: `bench-${i % opt.devices}`, auto: Math.random() < 0.3,
      });
      const headers = { 'content-type': 'application/json' };
      if (opt.xff) headers['x-forwarded-for'] = `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;
      const a = performance.now();
      try {
        const r = await fetch(`${opt.url}/api/report`, { method: 'POST', headers, body });
        await r.text();
        statuses[r.status] = (statuses[r.status] || 0) + 1;
      } catch { errors++; }
      lat.push(performance.now() - a);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, opt.concurrency) }, worker));
  const wall = (performance.now() - t0) / 1000;
  lat.sort((a, b) => a - b);
  const avg = lat.reduce((x, y) => x + y, 0) / (lat.length || 1);
  console.log(`[bench] ${opt.n} cereri în ${wall.toFixed(2)} s → ${(opt.n / wall).toFixed(0)} req/s; latență medie ${ms(avg)}, p50 ${ms(pct(lat, 0.5))}, p95 ${ms(pct(lat, 0.95))}, p99 ${ms(pct(lat, 0.99))}, max ${ms(lat[lat.length - 1] || 0)}`);
  console.log(`[bench] statusuri: ${Object.entries(statuses).map(([k, v]) => `${k}×${v}`).join(', ')}${errors ? `, erori ${errors}` : ''}  (200 = acceptat, 202 = duplicat, 429 = rate limit)`);

  // --- citire ---
  const rl = []; let cellsCount = 0, bytes = 0;
  for (let i = 0; i < opt.reads; i++) {
    const a = performance.now();
    const r = await fetch(`${opt.url}/api/cells?bbox=${opt.bbox}`);
    const text = await r.text();
    rl.push(performance.now() - a);
    if (r.status !== 200) { console.error(`[bench] GET /api/cells → ${r.status}: ${text.slice(0, 200)}`); process.exit(1); }
    const j = JSON.parse(text); cellsCount = j.cells.length; bytes = Buffer.byteLength(text);
  }
  rl.sort((a, b) => a - b);
  if (opt.reads) console.log(`[bench] GET /api/cells bbox=${opt.bbox} ×${opt.reads}: ${cellsCount} celule, ${(bytes / 1024).toFixed(1)} KB; latență medie ${ms(rl.reduce((x, y) => x + y, 0) / rl.length)}, p50 ${ms(pct(rl, 0.5))}, p95 ${ms(pct(rl, 0.95))}`);

  // --- statistici ---
  const stats = await (await fetch(`${opt.url}/api/stats`)).json();
  console.log(`[bench] /api/stats: ${JSON.stringify(stats)}`);
}
main().catch(err => { console.error('[bench]', err); process.exit(1); });
