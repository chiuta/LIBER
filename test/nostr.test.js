const test = require('node:test');
const assert = require('node:assert');
require('../public/nostr.js');
const N = globalThis.LiberNostr;

test('Schnorr: vectorul oficial BIP-340 nr. 1', async () => {
  const sk = N.unhex('b7e151628aed2a6abf7158809cf4f3c762e7160f38b4da56a784d9045190cfef');
  const msg = N.unhex('243f6a8885a308d313198a2e03707344a4093822299f31d0082efa98ec4e6c89');
  const aux = N.unhex('0000000000000000000000000000000000000000000000000000000000000001');
  const { sig, pubkey } = await N.schnorrSign(msg, sk, aux);
  assert.equal(pubkey, 'dff1d77f2a671c5f36183726db2341be58feae1da2deced843240f7b502ba659');
  assert.equal(sig, '6896bd60eeae296db48a229ff71dfe071bde413e6d43f917dc8dcf8c78de33418906d11ac976abccb20b091292bff4ea897efcb639ea871cfa95f6de339e4b0a');
  assert.ok(await N.schnorrVerify(sig, msg, pubkey));
});

test('eveniment: semnat, citit, respins dacă e modificat sau cu celulă imposibilă', async () => {
  const ev = await N.makeEvent({ c: '88872_52205', k: 'free' });
  assert.equal((await N.readEvent(ev)).cell, '88872_52205');
  assert.equal(await N.readEvent({ ...ev, content: '{"c":"88872_52206","k":"free"}' }), null);
  assert.equal(await N.readEvent(await N.makeEvent({ c: '200000_1', k: 'free' })), null);
});

test('memoria colectivă: publică doar celulele cu destule rapoarte din zile diferite', async () => {
  const { merge, publicView } = await import('../tools/aggregate.mjs');
  const now = Date.now(), r = (i, cell, day) => ({ id: cell + i, cell, type: 'free', t: now - day * 86400000 });
  const state = {};
  merge(state, [0, 1, 2, 3, 4].map(i => r(i, 'a', i % 3)).concat([0, 1, 2, 3, 4].map(i => r(i, 'b', 0))), now);
  assert.deepEqual(Object.keys(publicView(state).cells), ['a']);
});

test('OSM: parcarea fără nume primește strada din apropiere; acoperirea include toate județele', async () => {
  const { toList, COUNTIES } = await import('../tools/fetch-osm.mjs');
  assert.equal(COUNTIES.length, 42);
  const p = toList([{ tags: { amenity: 'parking', fee: 'yes' }, lat: 45.1853, lon: 26.0397 },
    { tags: { highway: 'residential', name: 'Strada Test' }, geometry: [{ lat: 45.1850, lon: 26.0390 }, { lat: 45.1855, lon: 26.0400 }] }]);
  assert.deepEqual(p[0].slice(2), ['Parcare Strada Test', 0, 1]);
});

test('localități: fiecare nod primește județul zonei sale', async () => {
  const { toPlaces } = await import('../tools/fetch-osm.mjs');
  assert.deepEqual(toPlaces([{ type: 'area', tags: { 'ISO3166-2': 'RO-PH' } }, { type: 'node', lat: 45.2, lon: 26, tags: { name: 'Sat' } }]), [['Sat', 'PH', 45.2, 26]]);
});

test('tarife: gratuit, sector, Capitală, necunoscut', async () => {
  const { kindOf, toLines } = await import('../tools/fetch-osm.mjs');
  assert.deepEqual([{}, { fee: 'yes' }, { fee: 'no' }, { fee: 'yes', operator: 'ADP Sector 4' }, { fee: 'yes', operator: 'Compania Municipală Parking București' }, { 'parking:both:fee': 'no' }].map(kindOf), [0, 1, 2, 3, 4, 2]);
  const g = [{ lat: 1, lon: 2 }];
  assert.deepEqual(toLines([{ id: 1, mark: 5, tags: { highway: 'primary', name: 'X' }, geometry: g }, { id: 1, tags: { highway: 'primary' }, geometry: g }, { id: 2, tags: { highway: 'primary' }, geometry: g }]), [[5, 'X', [[1, 2]]]]);
});
