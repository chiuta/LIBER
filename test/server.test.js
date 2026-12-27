'use strict';
/**
 * LIBER — teste de integrare pentru server/server.js (node:test + node:assert, fără dependențe).
 * Fiecare grup pornește propriul server ca proces copil, pe un port liber, cu LIBER_DATA într-un
 * director temporar și LIBER_PUBLIC într-un director gol (ca să nu depindă de public/liber.html).
 *
 *   node --test test/
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');

const ROOT = path.join(__dirname, '..');
const SERVER = path.join(ROOT, 'server', 'server.js');
const TAU = 300;          // s — implicit în server
const MAX_AGE = 3600;     // s — implicit în server
const CELL = 0.0005;      // grade — implicit în server

const sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = prefix => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const cellId = (lat, lon) => `${Math.floor(lat / CELL)}_${Math.floor(lon / CELL)}`;
const EMPTY_PUBLIC = tmp('liber-nopublic-');

// ---------- utilitare ----------
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

async function startServer(env = {}) {
  const port = await freePort();
  const dataDir = env.LIBER_DATA || tmp('liber-data-');
  const publicDir = env.LIBER_PUBLIC || EMPTY_PUBLIC;
  const proc = spawn(process.execPath, [SERVER], {
    env: { ...process.env, LIBER_DEMO: '0', ...env, PORT: String(port), HOST: '127.0.0.1', LIBER_DATA: dataDir, LIBER_PUBLIC: publicDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  proc.stdout.on('data', d => { out += d; });
  proc.stderr.on('data', d => { out += d; });
  const exitGuard = () => { try { proc.kill('SIGKILL'); } catch { /* deja oprit */ } };
  process.on('exit', exitGuard);
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 15_000;
  for (;;) {
    if (proc.exitCode !== null) throw new Error(`serverul s-a oprit prematur:\n${out}`);
    try { const r = await fetch(`${base}/health`); await r.text(); if (r.ok) break; } catch { /* nu ascultă încă */ }
    if (Date.now() > deadline) throw new Error(`serverul nu a pornit în 15 s:\n${out}`);
    await sleep(40);
  }
  return {
    base, port, dataDir, proc,
    logs: () => out,
    stop(signal = 'SIGTERM') {
      return new Promise(resolve => {
        process.off('exit', exitGuard);
        if (proc.exitCode !== null) return resolve();
        const killer = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* */ } }, 5000);
        proc.once('exit', () => { clearTimeout(killer); resolve(); });
        proc.kill(signal);
      });
    },
  };
}

async function request(base, p, init) {
  const r = await fetch(base + p, init);
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* nu e JSON */ }
  return { status: r.status, json, text, headers: r.headers };
}
const get = (base, p) => request(base, p);
const post = (base, body, headers = {}) => request(base, '/api/report', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

/** GET cu path brut (fără normalizarea URL din fetch) — pentru path traversal. */
function rawGet(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, res => {
      let body = ''; res.setEncoding('utf8');
      res.on('data', d => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

/** Client SSE minimal: next(ms) → următorul mesaj `data:` parsat ca JSON. */
function openStream(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, res => {
      if (res.statusCode !== 200) return reject(new Error(`SSE status ${res.statusCode}`));
      const queue = [], waiters = [];
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        buf += chunk;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
          if (!data) continue; // comentarii (": ping"), "retry:"
          const msg = JSON.parse(data);
          if (waiters.length) waiters.shift().resolve(msg); else queue.push(msg);
        }
      });
      const next = (ms = 3000) => new Promise((res2, rej2) => {
        if (queue.length) return res2(queue.shift());
        const w = {};
        const to = setTimeout(() => { const k = waiters.indexOf(w); if (k >= 0) waiters.splice(k, 1); rej2(new Error('timeout')); }, ms);
        w.resolve = m => { clearTimeout(to); res2(m); };
        waiters.push(w);
      });
      resolve({ headers: res.headers, next, close: () => req.destroy() });
    });
    req.on('error', reject);
  });
}

// ---------- teste ----------
describe('API de bază', () => {
  let S;
  before(async () => { S = await startServer(); });
  after(() => S.stop());

  const T = { lat: 44.4361, lon: 26.1027 };           // celula pentru tipuri
  const X = { lat: 44.4261, lon: 26.0927 };           // liber
  const Y = { lat: 44.4161, lon: 26.0827 };           // ocupat
  const A = { lat: 44.4461, lon: 26.1127 };           // auto
  const P = { lat: 44.4561, lon: 26.1227 };           // reputație
  const Q = { lat: 44.4661, lon: 26.1327 };
  const Z = { lat: 44.4061, lon: 26.0727 };           // tip din prototip

  it('GET /health', async () => {
    const r = await get(S.base, '/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(typeof r.json.cells, 'number');
    assert.equal(typeof r.json.clients, 'number');
    assert.ok(r.json.uptime >= 0);
  });

  it('GET /api/version', async () => {
    const r = await get(S.base, '/api/version');
    assert.equal(r.status, 200);
    assert.equal(r.json.app, 'LIBER');
    assert.match(String(r.json.version), /^\d+\.\d+\.\d+/);
    assert.equal(r.json.cellDeg, CELL);
    assert.equal(r.json.tau, TAU);
    assert.equal(r.json.demo, false);
    assert.equal(r.headers.get('access-control-allow-origin'), '*');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('POST /api/report — validări (400)', async () => {
    let r = await post(S.base, '{nu e json');
    assert.equal(r.status, 400); assert.equal(r.json.error, 'bad json');
    r = await post(S.base, { type: 'zbor', ...T });
    assert.equal(r.status, 400); assert.match(r.json.error, /type must be/);
    r = await post(S.base, { type: 'free' });
    assert.equal(r.status, 400); assert.match(r.json.error, /cell or lat\/lon/);
    r = await post(S.base, { type: 'free', cell: 'abc' });
    assert.equal(r.status, 400);
  });

  it('tipurile free / leaving / taken / confirm / deny → scor și istoric', async () => {
    const id = cellId(T.lat, T.lon);
    const types = ['free', 'leaving', 'taken', 'confirm', 'deny'];
    for (let i = 0; i < types.length; i++) {
      const r = await post(S.base, { type: types[i], ...T, device: 'types' });
      assert.equal(r.status, 200, `${types[i]} → ${r.text}`);
      assert.equal(r.json.ok, true);
      assert.equal(r.json.cell.id, id);
      assert.equal(r.json.cell.n, i + 1);
    }
    const c = await get(S.base, `/api/cell/${id}`);
    assert.equal(c.status, 200);
    // 1 + 0.7 − 1 + 0.5 − 0.5 = 0.7 (decăderea pe câteva ms este neglijabilă)
    assert.ok(Math.abs(c.json.score - 0.7) < 0.02, `score ${c.json.score}`);
    assert.equal(c.json.n, 5);
    assert.deepEqual(c.json.events.map(e => e.type), types);
    // istoric: free+leaving+confirm → 3 „liber”, taken+deny → 2 „ocupat”; estimare Laplace (3+1)/(5+2)
    assert.equal(c.json.predN, 5);
    assert.ok(Math.abs(c.json.pred - 4 / 7) < 0.001, `pred ${c.json.pred}`);
    assert.equal(c.json.hist.length, 336);
    assert.equal(c.json.hist.reduce((a, b) => a + b, 0), 5);
  });

  it('duplicat (același dispozitiv, celulă, tip, < 20 s) → 202', async () => {
    const r = await post(S.base, { type: 'free', ...T, device: 'types' });
    assert.equal(r.status, 202);
    assert.equal(r.json.ok, false);
    assert.equal(r.json.reason, 'duplicate');
    const c = await get(S.base, `/api/cell/${cellId(T.lat, T.lon)}`);
    assert.equal(c.json.n, 5, 'duplicatul nu se adaugă');
  });

  it('auto: true cântărește 0.6', async () => {
    const r = await post(S.base, { type: 'free', ...A, device: 'auto-dev', auto: true });
    assert.equal(r.status, 200);
    const c = await get(S.base, `/api/cell/${cellId(A.lat, A.lon)}`);
    assert.equal(c.json.events.length, 1);
    assert.equal(c.json.events[0].w, 0.6);
  });

  it('reputația autorului crește după confirmarea altui dispozitiv', async () => {
    assert.equal((await post(S.base, { type: 'free', ...P, device: 'rep-A' })).status, 200);
    assert.equal((await post(S.base, { type: 'confirm', ...P, device: 'rep-B' })).status, 200);
    assert.equal((await post(S.base, { type: 'free', ...Q, device: 'rep-A' })).status, 200);
    const c = await get(S.base, `/api/cell/${cellId(Q.lat, Q.lon)}`);
    assert.ok(Math.abs(c.json.events[0].w - 1.1) < 0.001, `w ${c.json.events[0].w}`);
  });

  it('GET /api/cells — bbox obligatoriu, limitat, scoruri pozitive/negative', async () => {
    assert.equal((await get(S.base, '/api/cells')).status, 400);
    assert.equal((await get(S.base, '/api/cells?bbox=1,2,3')).status, 400);
    assert.equal((await get(S.base, '/api/cells?bbox=a,b,c,d')).status, 400);
    const big = await get(S.base, '/api/cells?bbox=44,26,45,27');
    assert.equal(big.status, 400); assert.match(big.json.error, /too large/);

    assert.equal((await post(S.base, { type: 'free', ...X, device: 'cells' })).status, 200);
    assert.equal((await post(S.base, { type: 'taken', ...Y, device: 'cells' })).status, 200);
    const r = await get(S.base, '/api/cells?bbox=44.41,26.08,44.43,26.10');
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.now, 'number');
    assert.ok(r.json.bucket >= 0 && r.json.bucket < 168);
    assert.equal(r.json.cellDeg, CELL);
    const byId = Object.fromEntries(r.json.cells.map(c => [c.id, c]));
    const cx = byId[cellId(X.lat, X.lon)], cy = byId[cellId(Y.lat, Y.lon)];
    assert.ok(cx && cx.score > 0 && cx.n === 1, `X ${JSON.stringify(cx)}`);
    assert.ok(cy && cy.score < 0 && cy.n === 1, `Y ${JSON.stringify(cy)}`);
    assert.equal(byId[cellId(T.lat, T.lon)], undefined, 'celula T e în afara bbox');
    // ordinea coordonatelor în bbox nu contează
    const r2 = await get(S.base, '/api/cells?bbox=44.43,26.10,44.41,26.08');
    assert.equal(r2.json.cells.length, r.json.cells.length);
  });

  it('GET /api/cell/:id — 404 necunoscut, 200 cu bounds/events/hist, fără id de dispozitiv', async () => {
    assert.equal((await get(S.base, '/api/cell/1_1')).status, 404);
    const id = cellId(X.lat, X.lon);
    const r = await get(S.base, `/api/cell/${id}`);
    assert.equal(r.status, 200);
    assert.equal(r.json.id, id);
    assert.ok(Math.abs(r.json.bounds.n - r.json.bounds.s - CELL) < 1e-9);
    assert.ok(r.json.bounds.s <= X.lat && X.lat < r.json.bounds.n);
    assert.ok(r.json.bounds.w <= X.lon && X.lon < r.json.bounds.e);
    assert.equal(r.json.events.length, 1);
    assert.deepEqual(Object.keys(r.json.events[0]).sort(), ['t', 'type', 'w']);
    assert.equal(r.json.hist.length, 336);
    assert.ok(r.json.last > 0);
  });

  it('GET /api/stats', async () => {
    const r = await get(S.base, '/api/stats');
    assert.equal(r.status, 200);
    assert.ok(r.json.cells >= 6);
    assert.ok(r.json.cellsLive >= 6);
    assert.ok(r.json.events >= 10);
    assert.ok(r.json.histReports >= 10);
    assert.ok(r.json.devices >= 4);
    assert.equal(typeof r.json.clients, 'number');
    assert.match(String(r.json.version), /^\d+\.\d+\.\d+/);
  });

  it('GET /api/export — rezumat + istoric, fără evenimente brute', async () => {
    const r = await get(S.base, '/api/export');
    assert.equal(r.status, 200);
    assert.equal(typeof r.json.exportedAt, 'number');
    assert.equal(r.json.cellDeg, CELL);
    const c = r.json.cells[cellId(X.lat, X.lon)];
    assert.ok(c && c.score > 0);
    assert.equal(c.hist.length, 336);
    assert.equal(c.events, undefined);
  });

  it('corp > 16 KB este respins', async () => {
    const body = JSON.stringify({ type: 'free', ...X, device: 'x'.repeat(20_000) });
    let status = null;
    try { status = (await post(S.base, body)).status; } catch { status = 'conexiune închisă'; }
    assert.ok(status === 'conexiune închisă' || status >= 400, `status ${status}`);
    assert.equal((await get(S.base, '/health')).status, 200, 'serverul merge mai departe');
  });

  it('tip din prototip („constructor”, „__proto__”) este respins cu 400',
    
    async () => {
      for (const type of ['constructor', '__proto__', 'toString']) {
        const r = await post(S.base, { type, ...Z, device: 'proto' });
        assert.equal(r.status, 400, `type=${type} → ${r.status} ${r.text}`);
      }
    });
});

describe('SSE /api/stream', () => {
  let S;
  before(async () => { S = await startServer(); });
  after(() => S.stop());

  const inside = { lat: 44.4361, lon: 26.1027 };
  const outside = { lat: 44.50, lon: 26.20 };

  it('hello, apoi doar evenimentele din bbox', async () => {
    const st = await openStream(`${S.base}/api/stream?bbox=44.43,26.09,44.44,26.11`);
    assert.match(st.headers['content-type'], /text\/event-stream/);
    assert.equal(st.headers['access-control-allow-origin'], '*');
    const hello = await st.next();
    assert.equal(hello.ev, 'hello');
    assert.ok(hello.clients >= 1);
    assert.equal(typeof hello.now, 'number');

    assert.equal((await post(S.base, { type: 'free', ...inside, device: 'sse-a' })).status, 200);
    const ev = await st.next();
    assert.equal(ev.ev, 'report');
    assert.equal(ev.cell, cellId(inside.lat, inside.lon));
    assert.equal(ev.type, 'free');
    assert.equal(ev.auto, false);
    assert.ok(ev.score > 0);
    assert.equal(ev.n, 1);

    assert.equal((await post(S.base, { type: 'taken', ...outside, device: 'sse-a' })).status, 200);
    await assert.rejects(st.next(500), /timeout/, 'evenimentul din afara bbox nu trebuie livrat');

    assert.equal((await post(S.base, { type: 'leaving', ...inside, device: 'sse-b', auto: true })).status, 200);
    const ev2 = await st.next();
    assert.equal(ev2.type, 'leaving');
    assert.equal(ev2.auto, true);
    assert.equal(ev2.n, 2);
    st.close();
  });

  it('fără bbox primește totul; /health numără clienții', async () => {
    const st = await openStream(`${S.base}/api/stream`);
    assert.equal((await st.next()).ev, 'hello');
    const h = await get(S.base, '/health');
    assert.ok(h.json.clients >= 1);
    assert.equal((await post(S.base, { type: 'free', ...outside, device: 'sse-c' })).status, 200);
    const ev = await st.next();
    assert.equal(ev.cell, cellId(outside.lat, outside.lon));
    st.close();
    await sleep(100);
    const h2 = await get(S.base, '/health');
    assert.ok(h2.json.clients < h.json.clients, 'clientul închis este scos din listă');
  });
});

describe('persistență și decădere', () => {
  it('SIGTERM salvează liber-data.json; repornirea reîncarcă datele', async () => {
    const dataDir = tmp('liber-persist-');
    let S = await startServer({ LIBER_DATA: dataDir });
    const id = cellId(44.45, 26.05);
    try { assert.equal((await post(S.base, { cell: id, type: 'free', device: 'p1' })).status, 200); }
    finally { await S.stop('SIGTERM'); }

    const file = path.join(dataDir, 'liber-data.json');
    assert.ok(fs.existsSync(file), 'fișierul de date există după SIGTERM');
    assert.ok(!fs.existsSync(file + '.tmp'), 'fișierul temporar a fost redenumit');
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(typeof j.savedAt, 'number');
    assert.ok(j.cells[id], 'celula raportată este în fișier');
    assert.equal(j.cells[id].events.length, 1);
    assert.equal(j.cells[id].events[0].type, 'free');
    assert.equal(j.cells[id].hist.length, 336);
    assert.equal(j.cells[id].hist.reduce((a, b) => a + b, 0), 1);
    assert.equal(Object.keys(j.devices).length, 1);

    S = await startServer({ LIBER_DATA: dataDir });
    try {
      assert.match(S.logs(), /încărcat 1 celule, 1 dispozitive/);
      const c = await get(S.base, `/api/cell/${id}`);
      assert.equal(c.status, 200);
      assert.equal(c.json.events.length, 1);
      assert.ok(c.json.score > 0);
      const cells = await get(S.base, `/api/cells?bbox=44.449,26.049,44.451,26.051`);
      assert.equal(cells.json.cells.length, 1);
    } finally { await S.stop(); }
  });

  it('scor = Σ w·exp(−Δt/τ); evenimentele > 3600 s sunt uitate, cele cu a < 0.01 nu contează', async () => {
    const dataDir = tmp('liber-decay-');
    const now = Date.now();
    const id = cellId(44.40, 26.10);
    const id2 = cellId(44.401, 26.101);
    const hist = Array.from({ length: 336 }, (_, i) => (i < 168 ? 3 : 1));   // pred = (3+1)/(4+2)
    const hist2 = Array.from({ length: 336 }, (_, i) => (i < 168 ? 2 : 0));  // pred = (2+1)/(2+2)
    fs.writeFileSync(path.join(dataDir, 'liber-data.json'), JSON.stringify({
      savedAt: now,
      cells: {
        [id]: {
          // în ordine cronologică, așa cum le scrie serverul (prune() verifică doar primul eveniment)
          events: [
            { t: now - (MAX_AGE + 400) * 1000, type: 'taken', w: -1, dev: 'd3' }, // > maxEventAge → uitat
            { t: now - 2000 * 1000, type: 'free', w: 1, dev: 'd2' },        // a ≈ 0.0013 < 0.01 → nu contează, dar < 3600 s → păstrat
            { t: now - TAU * 1000, type: 'free', w: 1, dev: 'd1' },          // 1τ → e^-1
          ],
          hist, last: now - TAU * 1000,
        },
        [id2]: { events: [], hist: hist2, last: 0 },
      },
      devices: {},
    }));
    const S = await startServer({ LIBER_DATA: dataDir });
    try {
      const c = await get(S.base, `/api/cell/${id}`);
      assert.equal(c.status, 200);
      assert.equal(c.json.events.length, 2, 'evenimentul mai vechi de o oră a fost uitat');
      assert.equal(c.json.n, 1, 'doar evenimentul cu a > 0.01 contează');
      assert.ok(Math.abs(c.json.score - Math.exp(-1)) < 0.01, `score ${c.json.score} ≠ e^-1`);
      assert.ok(Math.abs(c.json.pred - 4 / 6) < 0.001);
      assert.equal(c.json.predN, 4);

      const r = await get(S.base, '/api/cells?bbox=44.399,26.099,44.403,26.103');
      const byId = Object.fromEntries(r.json.cells.map(x => [x.id, x]));
      assert.ok(byId[id] && byId[id].n === 1);
      assert.ok(byId[id2], 'celula doar cu istoric apare (predicție)');
      assert.equal(byId[id2].n, 0);
      assert.equal(byId[id2].score, 0);
      assert.ok(Math.abs(byId[id2].pred - 0.75) < 0.001);
      assert.equal(byId[id2].predN, 2);
    } finally { await S.stop(); }
  });
});

describe('rate limit', () => {
  it('30 rapoarte/min/IP; a 31-a → 429; GET nu este limitat', async () => {
    const S = await startServer();
    try {
      const codes = [];
      for (let i = 0; i < 31; i++) {
        const r = await post(S.base, { cell: `${88000 + i}_52000`, type: 'free', device: 'rl' });
        codes.push(r.status);
      }
      assert.deepEqual(codes.slice(0, 30), new Array(30).fill(200));
      assert.equal(codes[30], 429);
      const again = await post(S.base, { cell: '88999_52000', type: 'taken', device: 'rl' });
      assert.equal(again.status, 429);
      assert.equal(again.json.error, 'rate limit');
      assert.equal((await get(S.base, '/api/stats')).status, 200);
      assert.equal((await get(S.base, '/api/cells?bbox=44,26,44.1,26.1')).status, 200);
    } finally { await S.stop(); }
  });
});

describe('fișiere statice', () => {
  it('servește liber.html din LIBER_PUBLIC; 404 pentru lipsă; traversal blocat; 405/204 pe metode', async () => {
    const pub = tmp('liber-pub-');
    fs.writeFileSync(path.join(pub, 'liber.html'), '<!doctype html><title>LIBER test</title>');
    fs.writeFileSync(path.join(pub, 'x.json'), '{}');
    fs.writeFileSync(path.join(pub, 'manifest.webmanifest'), '{}');
    const S = await startServer({ LIBER_PUBLIC: pub });
    try {

      let r = await get(S.base, '/');
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type'), /text\/html/);
      assert.equal(r.headers.get('cache-control'), 'no-cache');
      assert.match(r.text, /LIBER test/);
      r = await get(S.base, '/liber.html');
      assert.equal(r.status, 200);
      r = await get(S.base, '/x.json');
      assert.equal(r.status, 200);
      assert.match(r.headers.get('content-type'), /application\/json/);
      assert.equal(r.headers.get('cache-control'), 'public, max-age=3600');
      r = await get(S.base, '/manifest.webmanifest');
      assert.match(r.headers.get('content-type'), /manifest\+json/);
      assert.equal((await get(S.base, '/nu-exista.txt')).status, 404);
      assert.equal((await get(S.base, '/api/nu-exista')).status, 404);
      assert.equal((await get(S.base, '/..')).status, 200, '/.. se normalizează la /');

      for (const p of ['/../server/server.js', '/%2e%2e/server/server.js', '/..%2fserver%2fserver.js',
        '/public/../../server/server.js', '/%2e%2e/%2e%2e/etc/passwd']) {
        const rr = await rawGet(S.port, p);
        assert.ok([403, 404].includes(rr.status), `${p} → ${rr.status}`);
        assert.doesNotMatch(rr.body, /createServer|root:/);
      }

      assert.equal((await request(S.base, '/', { method: 'POST' })).status, 405);
      assert.equal((await request(S.base, '/liber.html', { method: 'DELETE' })).status, 405);
      const o = await request(S.base, '/api/report', { method: 'OPTIONS' });
      assert.equal(o.status, 204);
      assert.equal(o.headers.get('access-control-allow-methods'), 'GET,POST');
    } finally { await S.stop(); }
  });

  it('404 la / când liber.html lipsește', async () => {
    const S = await startServer({ LIBER_PUBLIC: tmp('liber-empty-') });
    try {
      assert.equal((await get(S.base, '/')).status, 404);
      assert.equal((await get(S.base, '/api/version')).status, 200, 'API-ul merge și fără fișiere statice');
    } finally { await S.stop(); }
  });
});

describe('mod demo', () => {
  it('LIBER_DEMO=1 generează celule în jurul Pieței Universității', async () => {
    const S = await startServer({ LIBER_DEMO: '1' });
    try {
      assert.match(S.logs(), /DEMO/);
      assert.equal((await get(S.base, '/api/version')).json.demo, true);
      const r = await get(S.base, '/api/cells?bbox=44.42,26.08,44.45,26.12');
      assert.ok(r.json.cells.length >= 50, `doar ${r.json.cells.length} celule demo`);
      assert.ok(r.json.cells.some(c => c.score > 0) && r.json.cells.some(c => c.score < 0));
    } finally { await S.stop(); }
  });
});
