#!/usr/bin/env node
/**
 * LIBER — server de raportări în timp real pentru locuri de parcare libere.
 * Node.js ≥ 24, fără dependențe. Apache-2.0 — Alexandru-Ionuț Chiuță (Alexio).
 *
 * API
 *   GET  /                          → aplicația (public/index.html)
 *   GET  /api/version               → { app, version, cellDeg, tau }
 *   GET  /api/cells?bbox=s,w,n,e    → celule cu scor live + predicție istorică
 *   GET  /api/cell/:id              → detalii celulă (evenimente recente, istoric 168h)
 *   POST /api/report                → { cell|lat,lon, type: free|taken|leaving|confirm|deny, device, auto }
 *   GET  /api/stream?bbox=...       → SSE: evenimente live (report, tick)
 *   GET  /api/stats                 → statistici publice
 *   GET  /api/export                → snapshot JSON anonim (celule + istoric)
 *   GET  /health
 *
 * Model
 *   - Celulă = grilă de CELL_DEG grade (~55 m N-S, ~37 m E-V la București).
 *   - Scor live = Σ greutate(tip) · exp(-Δt/τ), τ = 300 s. >0 → probabil liber.
 *   - Istoric = 168 găleți (ora săptămânii) cu numărul de rapoarte liber/ocupat.
 *   - Nu se stochează coordonate exacte, doar id-ul celulei. Nu există conturi.
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto = require('node:crypto');

const PKG = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')); } catch { return { version: '0.0.0' }; } })();
const CFG = {
  port: Number(process.env.PORT || 8787),
  host: process.env.HOST || '0.0.0.0',
  dataDir: process.env.LIBER_DATA || path.join(__dirname, '..', 'data'),
  publicDir: process.env.LIBER_PUBLIC || path.join(__dirname, '..', 'public'),
  cellDeg: Number(process.env.LIBER_CELL_DEG || 0.0005),
  tau: Number(process.env.LIBER_TAU || 300),            // secunde, constanta de decădere
  maxEventAge: Number(process.env.LIBER_MAX_AGE || 3600), // secunde, după care un eveniment e uitat
  rateWindow: 60_000, rateMax: 30,                        // rapoarte / IP / minut
  saveEvery: 15_000,
  demo: process.env.LIBER_DEMO === '1',
  trustProxy: process.env.LIBER_TRUST_PROXY === '1', // doar în spatele unui reverse proxy
};
const WEIGHTS = { free: 1.0, leaving: 0.7, taken: -1.0, confirm: 0.5, deny: -0.5 };
const DEMO_CENTER = { lat: 44.4361, lon: 26.1027 }; // Piața Universității

// ---------- stare ----------
const cells = new Map();      // id → { events: [{t,type,w,dev}], hist: Uint16Array(336) [free x168, taken x168], last }
const devices = new Map();    // devHash → { rep: number, n: number, last }
const clients = new Set();    // SSE
const rate = new Map();       // ip → [timestamps]
let dirty = false;

function cellId(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return `${Math.floor(lat / CFG.cellDeg)}_${Math.floor(lon / CFG.cellDeg)}`;
}
function cellBounds(id) {
  const [a, b] = id.split('_').map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return { s: a * CFG.cellDeg, w: b * CFG.cellDeg, n: (a + 1) * CFG.cellDeg, e: (b + 1) * CFG.cellDeg };
}
function getCell(id, create) {
  let c = cells.get(id);
  if (!c && create) { c = { events: [], hist: new Uint16Array(336), last: 0 }; cells.set(id, c); }
  return c;
}
function howBucket(t = Date.now()) {
  // ora săptămânii în fus orar Europe/Bucharest
  const d = new Date(t);
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', weekday: 'short', hour: 'numeric', hour12: false });
  const parts = Object.fromEntries(f.formatToParts(d).map(p => [p.type, p.value]));
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday);
  return (wd < 0 ? d.getUTCDay() : wd) * 24 + (Number(parts.hour) % 24);
}
function prune(c, now) {
  const minT = now - CFG.maxEventAge * 1000;
  if (c.events.length && c.events[0].t < minT) c.events = c.events.filter(e => e.t >= minT);
}
function liveScore(c, now) {
  let s = 0, n = 0;
  for (const e of c.events) { const a = Math.exp(-(now - e.t) / (CFG.tau * 1000)); if (a > 0.01) { s += e.w * a; n++; } }
  return { score: Math.max(-3, Math.min(3, s)), n };
}
function prediction(c, bucket) {
  const f = c.hist[bucket], t = c.hist[168 + bucket];
  const tot = f + t;
  if (!tot) return null;
  return { p: (f + 1) / (tot + 2), n: tot }; // estimare Laplace
}
function summarize(id, c, now, bucket) {
  const live = liveScore(c, now);
  const pred = prediction(c, bucket);
  return { id, score: Number(live.score.toFixed(3)), n: live.n, last: c.last, pred: pred ? Number(pred.p.toFixed(3)) : null, predN: pred ? pred.n : 0 };
}

// ---------- persistență ----------
const DATA_FILE = path.join(CFG.dataDir, 'liber-data.json');
function load() {
  try {
    const j = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    for (const [id, v] of Object.entries(j.cells || {})) {
      const c = getCell(id, true);
      c.events = (v.events || []).filter(e => Number.isFinite(e.t)).sort((a, b) => a.t - b.t);
      c.hist = Uint16Array.from(Array.isArray(v.hist) && v.hist.length === 336 ? v.hist : new Array(336).fill(0));
      c.last = v.last || 0;
    }
    for (const [k, v] of Object.entries(j.devices || {})) devices.set(k, v);
    console.log(`[liber] încărcat ${cells.size} celule, ${devices.size} dispozitive`);
  } catch (e) { if (e.code !== 'ENOENT') console.error('[liber] load:', e.message); }
}
function save() {
  if (!dirty) return;
  dirty = false;
  const now = Date.now();
  const out = { savedAt: now, cells: {}, devices: {} };
  for (const [id, c] of cells) { prune(c, now); if (c.events.length || c.hist.some(x => x)) out.cells[id] = { events: c.events, hist: Array.from(c.hist), last: c.last }; }
  for (const [k, v] of devices) if (now - v.last < 90 * 86400_000) out.devices[k] = v;
  fs.mkdirSync(CFG.dataDir, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFile(tmp, JSON.stringify(out), err => { if (err) return console.error('[liber] save:', err.message); fs.rename(tmp, DATA_FILE, () => {}); });
}

// ---------- SSE ----------
function broadcast(obj) {
  const line = `data: ${JSON.stringify(obj)}\n\n`;
  for (const cl of clients) {
    if (obj.cell && cl.bbox && !inBbox(obj.cell, cl.bbox)) continue;
    cl.res.write(line);
  }
}
function parseBbox(s) {
  if (!s) return null;
  const a = s.split(',').map(Number);
  if (a.length !== 4 || a.some(x => !Number.isFinite(x))) return null;
  return { s: Math.min(a[0], a[2]), w: Math.min(a[1], a[3]), n: Math.max(a[0], a[2]), e: Math.max(a[1], a[3]) };
}
function inBbox(id, bb) {
  const b = cellBounds(id); if (!b) return false;
  return b.n > bb.s && b.s < bb.n && b.e > bb.w && b.w < bb.e;
}

// ---------- utilitare HTTP ----------
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}
function readBody(req, limit = 16_384) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', ch => { n += ch.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(ch); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
function clientIp(req) {
  // ultima adresă din listă este cea adăugată de proxy-ul nostru
  const xf = CFG.trustProxy ? req.headers['x-forwarded-for'] : undefined;
  return (typeof xf === 'string' && xf.split(',').pop().trim()) || req.socket.remoteAddress || '?';
}
function rateOk(ip) {
  const now = Date.now();
  const arr = (rate.get(ip) || []).filter(t => now - t < CFG.rateWindow);
  if (arr.length >= CFG.rateMax) { rate.set(ip, arr); return false; }
  arr.push(now); rate.set(ip, arr); return true;
}
function devHash(dev, ip) {
  return crypto.createHash('sha256').update(String(dev || ip)).digest('hex').slice(0, 16);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };
function serveStatic(req, res, p) {
  const rel = p === '/' ? '/index.html' : p;
  const file = path.normalize(path.join(CFG.publicDir, rel));
  if (!file.startsWith(path.normalize(CFG.publicDir))) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': rel === '/index.html' ? 'no-cache' : 'public, max-age=3600', 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- logica de raportare ----------
function applyReport({ id, type, dev, auto }, now = Date.now()) {
  const c = getCell(id, true);
  prune(c, now);
  const d = devices.get(dev) || { rep: 1, n: 0, last: 0 };
  // anti-spam: același dispozitiv, aceeași celulă, mai puțin de 20 s → ignorat
  const dup = c.events.find(e => e.dev === dev && now - e.t < 20_000 && e.type === type);
  if (dup) return { ok: false, reason: 'duplicate' };
  // reputație: confirmările altora cresc reputația autorului evenimentului confirmat
  if (type === 'confirm' || type === 'deny') {
    const target = [...c.events].reverse().find(e => e.dev !== dev && (e.type === 'free' || e.type === 'leaving'));
    if (target) { const td = devices.get(target.dev); if (td) { td.rep = Math.max(0.2, Math.min(3, td.rep + (type === 'confirm' ? 0.1 : -0.15))); } }
  }
  let w = WEIGHTS[type] * (auto ? 0.6 : 1) * d.rep;
  c.events.push({ t: now, type, w: Number(w.toFixed(3)), dev });
  if (c.events.length > 200) c.events.splice(0, c.events.length - 200);
  c.last = now;
  const b = howBucket(now);
  if (type === 'free' || type === 'leaving' || type === 'confirm') c.hist[b] = Math.min(65535, c.hist[b] + 1);
  else if (type === 'taken' || type === 'deny') c.hist[168 + b] = Math.min(65535, c.hist[168 + b] + 1);
  d.n++; d.last = now; devices.set(dev, d);
  dirty = true;
  const sum = summarize(id, c, now, b);
  broadcast({ ev: 'report', cell: id, type, auto: !!auto, ...sum });
  return { ok: true, cell: sum };
}

// ---------- demo (date simulate, doar cu LIBER_DEMO=1) ----------
function demoTick() {
  const now = Date.now();
  for (let i = 0; i < 6; i++) {
    const lat = DEMO_CENTER.lat + (Math.random() - 0.5) * 0.02, lon = DEMO_CENTER.lon + (Math.random() - 0.5) * 0.03;
    const r = Math.random();
    applyReport({ id: cellId(lat, lon), type: r < 0.45 ? 'free' : r < 0.6 ? 'leaving' : 'taken', dev: 'demo-' + Math.floor(Math.random() * 40), auto: Math.random() < 0.4 }, now);
  }
}

// ---------- server ----------
load();
setInterval(save, CFG.saveEvery).unref();
setInterval(() => { // tick: trimite ping SSE și curăță
  const now = Date.now();
  for (const cl of clients) cl.res.write(`: ping ${now}\n\n`);
  for (const [ip, arr] of rate) if (!arr.some(t => now - t < CFG.rateWindow)) rate.delete(ip);
  for (const [id, c] of cells) { prune(c, now); if (!c.events.length && !c.hist.some(x => x)) cells.delete(id); }
}, 25_000).unref();
if (CFG.demo) { for (let i = 0; i < 40; i++) demoTick(); setInterval(demoTick, 4000).unref(); console.log('[liber] mod DEMO activ (date simulate în jurul Pieței Universității)'); }

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
  try {
    if (p === '/health') return json(res, 200, { ok: true, cells: cells.size, clients: clients.size, uptime: process.uptime() });
    if (p === '/api/version') return json(res, 200, { app: 'LIBER', version: PKG.version, cellDeg: CFG.cellDeg, tau: CFG.tau, demo: CFG.demo });
    if (p === '/api/cells' && req.method === 'GET') {
      const bb = parseBbox(u.searchParams.get('bbox'));
      if (!bb) return json(res, 400, { error: 'bbox=s,w,n,e' });
      if ((bb.n - bb.s) * (bb.e - bb.w) > 0.25) return json(res, 400, { error: 'bbox too large' });
      const now = Date.now(), b = howBucket(now), out = [];
      for (const [id, c] of cells) if (inBbox(id, bb)) { prune(c, now); const s = summarize(id, c, now, b); if (s.n || s.predN) out.push(s); }
      return json(res, 200, { now, bucket: b, cellDeg: CFG.cellDeg, cells: out });
    }
    if (p.startsWith('/api/cell/') && req.method === 'GET') {
      const id = p.slice(10); const c = cells.get(id); const now = Date.now();
      if (!c) return json(res, 404, { error: 'no data' });
      prune(c, now);
      return json(res, 200, { ...summarize(id, c, now, howBucket(now)), bounds: cellBounds(id), events: c.events.slice(-30).map(e => ({ t: e.t, type: e.type, w: e.w })), hist: Array.from(c.hist) });
    }
    if (p === '/api/report' && req.method === 'POST') {
      const ip = clientIp(req);
      if (!rateOk(ip)) return json(res, 429, { error: 'rate limit' });
      let body; try { body = JSON.parse(await readBody(req) || '{}'); } catch { return json(res, 400, { error: 'bad json' }); }
      const type = String(body.type || '');
      if (!Object.hasOwn(WEIGHTS, type)) return json(res, 400, { error: 'type must be free|taken|leaving|confirm|deny' });
      const id = typeof body.cell === 'string' && /^-?\d+_-?\d+$/.test(body.cell) ? body.cell : cellId(Number(body.lat), Number(body.lon));
      if (!id) return json(res, 400, { error: 'cell or lat/lon required' });
      const r = applyReport({ id, type, dev: devHash(body.device, ip), auto: !!body.auto });
      return json(res, r.ok ? 200 : 202, r);
    }
    if (p === '/api/stream' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*', 'X-Accel-Buffering': 'no' });
      res.write(`retry: 5000\n\n`);
      const cl = { res, bbox: parseBbox(u.searchParams.get('bbox')) };
      clients.add(cl);
      res.write(`data: ${JSON.stringify({ ev: 'hello', clients: clients.size, now: Date.now() })}\n\n`);
      req.on('close', () => clients.delete(cl));
      return;
    }
    if (p === '/api/stats') {
      const now = Date.now(); let live = 0, ev = 0, hist = 0;
      for (const c of cells.values()) { prune(c, now); if (c.events.length) live++; ev += c.events.length; for (const x of c.hist) hist += x; }
      return json(res, 200, { cells: cells.size, cellsLive: live, events: ev, histReports: hist, devices: devices.size, clients: clients.size, version: PKG.version });
    }
    if (p === '/api/export') {
      const now = Date.now(), b = howBucket(now), out = {};
      for (const [id, c] of cells) { prune(c, now); out[id] = { ...summarize(id, c, now, b), hist: Array.from(c.hist) }; }
      return json(res, 200, { exportedAt: now, cellDeg: CFG.cellDeg, cells: out });
    }
    if (req.method === 'GET') return serveStatic(req, res, p);
    res.writeHead(405); res.end();
  } catch (e) { console.error('[liber]', e); json(res, 500, { error: 'internal' }); }
});
server.listen(CFG.port, CFG.host, () => console.log(`[liber] v${PKG.version} pe http://${CFG.host}:${CFG.port}  (date: ${CFG.dataDir})`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { dirty = true; save(); setTimeout(() => process.exit(0), 300); });
