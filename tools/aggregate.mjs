// „Memoria colectivă”: adună rapoartele de pe releele Nostr în statistici pe celulă × ora săptămânii.
// Utilizare: node tools/aggregate.mjs <stare.json> <history.json public>
// Starea (toate celulele) stă în cache-ul GitHub Actions; public ajung doar celulele cu destule rapoarte.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import '../public/nostr.js';
const N = globalThis.LiberNostr;
export const MIN_REPORTS = 5, MIN_DAYS = 3;

const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', weekday: 'short', hour: 'numeric', hour12: false });
export function howBucket(ts) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) * 24 + (Number(p.hour) % 24);
}

export function merge(state, reports, now = Date.now()) {
  state.cells ||= {}; state.seen ||= {};
  for (const [id, t] of Object.entries(state.seen)) if (now - t > 2 * N.TTL * 1000) delete state.seen[id];
  let added = 0;
  for (const r of reports) {
    if (state.seen[r.id] || r.type === 'soon' || r.type === 'coming') continue;
    state.seen[r.id] = r.t; added++;
    const c = state.cells[r.cell] ||= { n: 0, days: [], h: {} };
    const day = new Date(r.t).toISOString().slice(0, 10);
    c.n++; if (c.days.length < MIN_DAYS && !c.days.includes(day)) c.days.push(day);
    const b = howBucket(r.t), h = c.h[b] ||= [0, 0];
    h[['free', 'leaving', 'confirm'].includes(r.type) ? 0 : 1]++;
  }
  return added;
}
export function publicView(state, now = Date.now()) {
  const cells = {};
  for (const [id, c] of Object.entries(state.cells || {})) if (c.n >= MIN_REPORTS && c.days.length >= MIN_DAYS) cells[id] = c.h;
  return { at: new Date(now).toISOString(), cells };
}

export function seed(pub) {
  const cells = {};
  for (const [id, h] of Object.entries(pub.cells || {})) cells[id] = { n: Object.values(h).reduce((s, [a, b]) => s + a + b, 0), days: ['a', 'b', 'c'], h };
  return { cells, seen: {} };
}

function fetchRelay(url) {
  return new Promise(done => {
    const out = []; let ws;
    const end = () => { try { ws.close(); } catch {} done(out); };
    const timer = setTimeout(end, 15000);
    try { ws = new WebSocket(url); } catch { clearTimeout(timer); return done(out); }
    ws.onopen = () => ws.send(JSON.stringify(['REQ', 'agg', { kinds: [N.KIND], '#t': [N.TAG], since: Math.floor(Date.now() / 1000) - N.TTL, limit: 5000 }]));
    ws.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d[0] === 'EVENT') out.push(d[2]); else if (d[0] === 'EOSE') { clearTimeout(timer); end(); } };
    ws.onerror = () => { clearTimeout(timer); end(); };
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [stateFile, outFile] = process.argv.slice(2);
  let state = {};
  try { state = JSON.parse(readFileSync(stateFile, 'utf8')); }
  catch {
    // cache pierdut: pornim de la ce e deja publicat
    try {
      const old = await (await fetch('https://liber.fediverse.ro/app/history.json')).json();
      state = seed(old);
    } catch { console.log('fără stare anterioară'); }
  }
  const relays = process.env.LIBER_RELAYS?.split(',') || N.RELAYS;
  const raw = new Map((await Promise.all(relays.map(fetchRelay))).flat().map(e => [e.id, e]));
  const reports = (await Promise.all([...raw.values()].map(e => N.readEvent(e)))).filter(Boolean);
  const added = merge(state, reports);
  for (const f of [stateFile, outFile]) mkdirSync(dirname(f), { recursive: true });
  writeFileSync(stateFile, JSON.stringify(state));
  const pub = publicView(state);
  writeFileSync(outFile, JSON.stringify(pub));
  console.log(`evenimente ${raw.size}, valide ${reports.length}, noi ${added}, celule publicate ${Object.keys(pub.cells).length}`);
  process.exit(0);
}
