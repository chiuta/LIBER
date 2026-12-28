const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const block = html.split('/* route-logic:start')[1].split('/* route-logic:end */')[0];
const L = new Function('/*' + block + '\nreturn { decodePolyline, parseRoute, routeProgress, projectOnRoute, routeBody, routeWait, navUrls };')();

function encode(pts) {
  let out = '', la = 0, lo = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [a, b] of pts) { const x = Math.round(a * 1e6), y = Math.round(b * 1e6); enc(x - la); enc(y - lo); la = x; lo = y; }
  return out;
}
const PTS = [[44.43, 26.10], [44.433, 26.10], [44.433, 26.104]];
const json = { trip: { summary: { time: 120 }, legs: [{ shape: encode(PTS), maneuvers: [
  { instruction: 'a', begin_shape_index: 0, length: 0.334, time: 60 },
  { instruction: 'b', begin_shape_index: 1, length: 0.318, time: 60 },
  { instruction: 'c', begin_shape_index: 2, length: 0, time: 0 }] }] } };
const dest = { lat: 44.433, lon: 26.104 };

test('polilinie și răspuns Valhalla', () => {
  assert.deepEqual(L.decodePolyline(encode(PTS)), PTS);
  const r = L.parseRoute(json);
  assert.ok(Math.abs(r.dist - 652) < 10);
  assert.equal(r.steps.length, 3);
  assert.equal(L.parseRoute({ error: 'x' }), null);
  assert.equal(L.parseRoute(null), null);
});
test('progres: pe traseu, în afara traseului, sosire, precizie slabă', () => {
  const r = L.parseRoute(json);
  const mid = L.routeProgress(r, { lat: 44.4315, lon: 26.10, acc: 10 }, dest);
  assert.ok(mid.off < 1 && !mid.offRoute && !mid.arrived);
  assert.equal(mid.next, 1);
  assert.ok(Math.abs(mid.remS - 90) < 2);
  const off = L.routeProgress(r, { lat: 44.4315, lon: 26.102, acc: 10 }, dest);
  assert.ok(off.offRoute && off.off > 100);
  assert.ok(!L.routeProgress(r, { lat: 44.4315, lon: 26.102, acc: 500 }, dest).offRoute);
  assert.ok(L.routeProgress(r, { lat: 44.433, lon: 26.1039, acc: 10 }, dest).arrived);
  assert.ok(!L.routeProgress(r, { lat: 44.433, lon: 26.104, acc: 500 }, dest).arrived);
});
test('limita de cereri, corpul cererii, linkuri externe', () => {
  assert.equal(L.routeWait(1000, 1000, false), 1100);
  assert.equal(L.routeWait(5000, 1000, true), 11000);
  assert.equal(L.routeWait(1e9, 0, true), 0);
  const b = L.routeBody({ lat: 1, lon: 2 }, { lat: 3, lon: 4 }, 'walk', 'hu');
  assert.equal(b.costing, 'pedestrian'); assert.equal(b.language, 'hu-HU');
  assert.equal(L.routeBody({}, {}, 'car', 'xx').costing, 'auto');
  const u = L.navUrls(44.4, 26.1, 'car').map(x => x[1]);
  assert.equal(u.length, 3);
  assert.ok(u.every(x => x.includes('44.400000,26.100000')));
});
