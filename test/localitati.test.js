const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const block = html.split('/* localitati-eu:start')[1].split('/* localitati-eu:end */')[0];
const L = new Function('/*' + block + '\nreturn { plain, euKeys, euSearch, inRomania };')();

const row = (name, alt, lat, lon, code, cc, pop) => ['1', name, name, alt, lat, lon, 'P', code, cc, '', '', '', '', '', pop].join('\t');

test('localitati-eu: toată lumea, populație, nume alternative', async () => {
  const { toLocalities } = await import('../tools/localitati-eu.mjs');
  const p = toLocalities([
    row('Zurich', 'ZRH,Zürich,Zurigo,Цюрих', 47.36667, 8.55, 'PPLA', 'CH', 400000),
    row('Vienna', 'Wien,Vienne', 48.2, 16.37, 'PPLC', 'AT', 1900000),
    row('Athens', 'Αθήνα', 37.98, 23.73, 'PPLC', 'GR', 660000),
    row('Small', 'Alt', 50, 8, 'PPL', 'DE', 6000),
    row('Quarter', '', 50, 8, 'PPLX', 'DE', 90000),
    row('London', '', 51.5, -0.1, 'PPLC', 'GB', 8000000),
    row('Abrud', '', 46.27, 23.06, 'PPL', 'RO', 5000),
    ''
  ]);
  assert.deepEqual(p.map(c => c[0]), ['London', 'Vienna', 'Athens', 'Zurich', 'Small']);
  assert.deepEqual(p[3], ['Zurich', 'CH', 47.367, 8.55, 'Zurigo']);   // „Zürich” = „Zurich” fără diacritice; codul și chirilica ies
  assert.equal(p[2][4], 'Αθήνα');
  assert.equal(p[4].length, 4);
});

test('localitati-eu: arhiva zip se despachetează fără dependențe', async () => {
  const { unzipFirst } = await import('../tools/localitati-eu.mjs');
  const data = require('node:zlib').deflateRawSync(Buffer.from('salut')), name = Buffer.from('a.txt');
  const local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
  dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(30 + name.length + data.length, 16);
  assert.equal(unzipFirst(Buffer.concat([local, name, data, dir, name, end])).toString(), 'salut');
});

test('localitati-eu: căutare fără diacritice, exactă înaintea celei parțiale', () => {
  const keys = L.euKeys([['Kölner Vorort', 'DE'], ['Cologne', 'DE', 0, 0, 'Köln'], ['Tromsø', 'NO'], ['Łódź', 'PL'], ['Saint-Étienne', 'FR']]);
  assert.deepEqual(L.euSearch(keys, L.plain('koln')), [1, 0]);
  assert.deepEqual(L.euSearch(keys, L.plain('TROMSO')), [2]);
  assert.deepEqual(L.euSearch(keys, L.plain('lodz')), [3]);
  assert.deepEqual(L.euSearch(keys, L.plain('saint etienne')), [4]);
  assert.deepEqual(L.euSearch(keys, ''), []);
  assert.deepEqual(L.euSearch(keys, '|'), []);
});

test('legenda: România sau nu', () => {
  for (const [lat, lon] of [[44.43, 26.1], [47.07, 21.92], [46.18, 21.32], [45.75, 21.23], [47.16, 27.59], [45.43, 28.05], [44.18, 28.63], [43.9, 25.97], [43.99, 22.94], [44.63, 22.66], [47.79, 22.88], [45.16, 29.65], [43.82, 28.58]])
    assert.ok(L.inRomania(lat, lon), `${lat},${lon}`);
  for (const [lat, lon] of [[47.01, 28.86], [43.85, 25.95], [46.25, 20.15], [47.53, 21.63], [47.5, 19.04], [48.2, 16.37], [44.82, 20.46], [42.7, 23.32]])
    assert.ok(!L.inRomania(lat, lon), `${lat},${lon}`);
});
