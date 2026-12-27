#!/usr/bin/env node
'use strict';
/**
 * LIBER — generator de date realiste (liber-data.json) pentru demo și benchmark.
 *
 *   node tools/seed.js [--cells 3000] [--live 0.15] [--seed 42] [--out data/liber-data.json | <director>]
 *   node tools/seed.js /cale/catre/director            # scrie <director>/liber-data.json
 *
 * Generează N celule (grila serverului, 0.0005°) grupate în jurul unor centre din București
 * (Universitate, Unirii, Victoriei, Romană, Dorobanți, Crângași, Titan, Drumul Taberei, Militari,
 * Berceni), fiecare cu istoric de 168 găleți (ora săptămânii, fus Europe/Bucharest):
 *   - centru: noaptea mult mai liber, 9–18 în zilele lucrătoare aproape plin, seara se eliberează;
 *   - cartier (rezidențial): noaptea plin (mașinile locatarilor), 9–17 liber, seara se umple;
 *   - sâmbăta/duminica: centrul mai liber dimineața, cartierele mai pline toată ziua.
 * O parte din celule (--live) primesc și evenimente din ultimele 10 minute, ca stratul live să nu fie gol.
 * Formatul este exact cel citit de server/server.js la pornire (cells{id:{events,hist,last}}, devices).
 * Apache-2.0 — Alexandru-Ionuț Chiuță (Alexio).
 */
const fs = require('node:fs');
const path = require('node:path');

const CELL_DEG = 0.0005;
const KM_LAT = 111.0;                                   // km / grad latitudine
const KM_LON = 111.0 * Math.cos(44.43 * Math.PI / 180); // ≈ 79.3 km / grad longitudine la București
const WEIGHTS = { free: 1.0, leaving: 0.7, taken: -1.0, confirm: 0.5, deny: -0.5 };

const CENTERS = [
  { name: 'Universitate',   lat: 44.4355, lon: 26.1025, kind: 'center',   r: 0.9, share: 14 },
  { name: 'Unirii',         lat: 44.4270, lon: 26.1030, kind: 'center',   r: 0.9, share: 12 },
  { name: 'Victoriei',      lat: 44.4523, lon: 26.0862, kind: 'center',   r: 0.8, share: 10 },
  { name: 'Romană',         lat: 44.4459, lon: 26.0971, kind: 'center',   r: 0.7, share: 10 },
  { name: 'Dorobanți',      lat: 44.4593, lon: 26.0963, kind: 'center',   r: 0.8, share: 8 },
  { name: 'Crângași',       lat: 44.4591, lon: 26.0484, kind: 'district', r: 1.0, share: 8 },
  { name: 'Titan',          lat: 44.4207, lon: 26.1567, kind: 'district', r: 1.3, share: 10 },
  { name: 'Drumul Taberei', lat: 44.4213, lon: 26.0338, kind: 'district', r: 1.3, share: 10 },
  { name: 'Militari',       lat: 44.4347, lon: 26.0203, kind: 'district', r: 1.2, share: 9 },
  { name: 'Berceni',        lat: 44.3976, lon: 26.1193, kind: 'district', r: 1.3, share: 9 },
];

// ---------- argumente ----------
const args = process.argv.slice(2);
const opt = { cells: 3000, live: 0.15, seed: 42, out: null, devices: 60 };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--cells') opt.cells = Number(args[++i]);
  else if (a === '--live') opt.live = Number(args[++i]);
  else if (a === '--seed') opt.seed = Number(args[++i]);
  else if (a === '--devices') opt.devices = Number(args[++i]);
  else if (a === '--out') opt.out = args[++i];
  else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*\*?\s?| \* ?/gm, '')); process.exit(0); }
  else if (!a.startsWith('-')) opt.out = a;
  else { console.error(`argument necunoscut: ${a}`); process.exit(2); }
}
if (!Number.isFinite(opt.cells) || opt.cells < 1) { console.error('--cells trebuie să fie ≥ 1'); process.exit(2); }
let outFile = opt.out || path.join(__dirname, '..', 'data', 'liber-data.json');
try { if (fs.statSync(outFile).isDirectory()) outFile = path.join(outFile, 'liber-data.json'); } catch { /* fișier nou */ }
if (opt.out && !path.extname(outFile)) { fs.mkdirSync(outFile, { recursive: true }); outFile = path.join(outFile, 'liber-data.json'); }

// ---------- generator pseudo-aleator determinist ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(opt.seed);
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const poisson = lambda => { if (lambda <= 0) return 0; const L = Math.exp(-lambda); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; };
const binomial = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (rnd() < p) k++; return k; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pick = arr => arr[Math.floor(rnd() * arr.length)];

// ---------- modelul de ocupare ----------
/** Probabilitatea ca un loc să fie liber: kind ∈ {center, district}, dow 0=luni … 6=duminică, hour 0–23. */
function pFree(kind, dow, hour) {
  const weekend = dow >= 5;
  if (kind === 'center') {
    if (hour >= 23 || hour < 6) return 0.75;
    if (hour < 8) return 0.55;
    if (!weekend) { if (hour < 18) return 0.12; if (hour < 21) return 0.30; return 0.50; }
    if (hour < 11) return 0.50; if (hour < 20) return 0.28; return dow === 5 ? 0.22 : 0.40; // sâmbătă seara: Centrul Vechi
  }
  if (hour >= 22 || hour < 6) return 0.06;
  if (hour < 8) return 0.15;
  if (!weekend) { if (hour < 17) return 0.55; if (hour < 20) return 0.25; return 0.10; }
  if (hour < 12) return 0.20; if (hour < 19) return 0.35; return 0.12;
}
/** Câte rapoarte pe oră primește, în medie, o celulă (mai multe ziua, mai multe în centru). */
function reportRate(kind, hour) {
  const day = hour >= 7 && hour < 22 ? 1 : 0.35;
  return (kind === 'center' ? 5 : 2) * day;
}
function howBucket(t) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', weekday: 'short', hour: 'numeric', hour12: false });
  const parts = Object.fromEntries(f.formatToParts(new Date(t)).map(p => [p.type, p.value]));
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday);
  return (wd < 0 ? 0 : wd) * 24 + (Number(parts.hour) % 24);
}

// ---------- generare ----------
const now = Date.now();
const nowBucket = howBucket(now);
const totalShare = CENTERS.reduce((s, c) => s + c.share, 0);
const cells = {};
const perCenter = {};
let liveCells = 0, liveEvents = 0;

for (const c of CENTERS) {
  const want = Math.max(1, Math.round(opt.cells * c.share / totalShare));
  let made = 0, tries = 0;
  while (made < want && tries < want * 20) {
    tries++;
    const lat = c.lat + gauss() * (c.r / 2) / KM_LAT;
    const lon = c.lon + gauss() * (c.r / 2) / KM_LON;
    const id = `${Math.floor(lat / CELL_DEG)}_${Math.floor(lon / CELL_DEG)}`;
    if (cells[id]) continue;
    const bias = 0.6 + rnd() * 0.8;        // unele străzi sunt mereu mai libere/mai pline
    const activity = 0.5 + rnd();          // unele celule primesc mai multe rapoarte
    const hist = new Array(336).fill(0);
    for (let h = 0; h < 168; h++) {
      const dow = Math.floor(h / 24), hour = h % 24;
      const p = clamp(pFree(c.kind, dow, hour) * bias, 0.02, 0.98);
      const n = poisson(reportRate(c.kind, hour) * activity);
      const free = binomial(n, p);
      hist[h] = free; hist[168 + h] = n - free;
    }
    const events = [];
    if (rnd() < opt.live) {
      const k = 1 + Math.floor(rnd() * 4);
      const pNow = clamp(pFree(c.kind, Math.floor(nowBucket / 24), nowBucket % 24) * bias, 0.02, 0.98);
      const ts = Array.from({ length: k }, () => now - Math.floor(rnd() * 600_000)).sort((a, b) => a - b);
      for (const t of ts) {
        const type = rnd() < pNow ? pick(['free', 'free', 'leaving', 'confirm']) : pick(['taken', 'taken', 'deny']);
        const auto = rnd() < 0.35;
        events.push({ t, type, w: Number((WEIGHTS[type] * (auto ? 0.6 : 1)).toFixed(3)), dev: `seed-${Math.floor(rnd() * opt.devices)}` });
      }
      liveCells++; liveEvents += k;
    }
    cells[id] = { events, hist, last: events.length ? events[events.length - 1].t : 0 };
    made++;
  }
  perCenter[c.name] = made;
}

const devices = {};
for (let i = 0; i < opt.devices; i++) devices[`seed-${i}`] = { rep: Number((0.8 + rnd() * 0.6).toFixed(2)), n: 1 + Math.floor(rnd() * 200), last: now - Math.floor(rnd() * 7 * 86_400_000) };

const out = { savedAt: now, generator: 'tools/seed.js', seed: opt.seed, cells, devices };
fs.mkdirSync(path.dirname(outFile), { recursive: true });
const tmp = `${outFile}.tmp`;
fs.writeFileSync(tmp, JSON.stringify(out));
fs.renameSync(tmp, outFile);

const size = fs.statSync(outFile).size;
const totalCells = Object.keys(cells).length;
let histReports = 0; for (const c of Object.values(cells)) for (const x of c.hist) histReports += x;
console.log(`[seed] ${totalCells} celule, ${histReports} rapoarte în istoric, ${liveCells} celule live (${liveEvents} evenimente), ${opt.devices} dispozitive`);
for (const [name, n] of Object.entries(perCenter)) console.log(`       ${name.padEnd(15)} ${String(n).padStart(5)} celule`);
console.log(`[seed] scris ${outFile} (${(size / 1024 / 1024).toFixed(2)} MB, seed ${opt.seed})`);
