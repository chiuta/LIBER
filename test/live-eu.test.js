const test = require('node:test'), assert = require('node:assert');
const load = () => import('../tools/live-eu.mjs');
const NOW = Date.parse('2026-12-28T23:00:00Z');

test('live-eu: Zürich — RSS + puncte WFS, potrivire după nume', async () => {
  const { zurich } = await load();
  const rss = `<rss><channel><item><title>Parkhaus Accu / Otto-Schütz-Weg</title><description>open /  168</description>
    <pubDate>Mon, 28 Dec 2026 22:58:21 GMT</pubDate><dc:date>2026-12-28T22:58:21Z</dc:date></item>
    <item><title>Parkhaus Necunoscut / X</title><description>open /   48</description></item></channel></rss>`;
  const geo = { features: [{ geometry: { type: 'Point', coordinates: [8.5406, 47.4137] }, properties: { name: 'Accu', anzahl_oeffentliche_pp: 213 } }] };
  assert.deepStrictEqual(zurich(rss, geo), [{ name: 'Accu', lat: 47.4137, lon: 8.5406, free: 168, total: 213, t: Date.parse('2026-12-28T22:58:21Z') }]);
});

test('live-eu: Köln — datele vechi și valorile -1 sunt aruncate', async () => {
  const { koeln, clean } = await load();
  const f = (kapazitaet, timestamp) => ({ attributes: { identifier: 'PH04', parkhaus: 'Brückenstraße', kapazitaet, tendenz: 1, timestamp }, geometry: { x: 6.955146, y: 50.937442 } });
  const rows = clean(koeln({ features: [f(466, '2024-03-18 09:44:11'), f(-1, '2026-12-28 23:55:00'), f(12, '2026-12-28 23:55:00')] }), NOW);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].free, 12);
  assert.strictEqual(rows[0].t, Date.parse('2026-12-28T22:55:00Z'));
});

test('live-eu: Finlanda, Gdańsk, Málaga, Cork, Tirol, MobiData', async () => {
  const m = await load();
  const t = '2026-12-28T22:55:00Z';
  const fi = m.finland(
    { results: [{ id: 1, name: { fi: 'Ratastie P1' }, location: { coordinates: [[[24.84, 60.28], [24.86, 60.29]]] } }] },
    [{ facilityId: 1, capacityType: 'CAR', usage: 'PARK_AND_RIDE', timestamp: '2026-12-29T00:55:00.000+02:00', spacesAvailable: 48, capacity: 50, openNow: true },
      { facilityId: 1, capacityType: 'DISABLED', usage: 'PARK_AND_RIDE', timestamp: t, spacesAvailable: 4, capacity: 4, openNow: true }]);
  assert.deepStrictEqual([fi.length, fi[0].free, fi[0].t], [1, 48, Date.parse(t)]);
  const gd = m.gdansk({ parkingLots: [{ id: '1', name: 'Galeria Bałtycka', location: { latitude: 54.38268, longitude: 18.60024 } }] },
    { lastUpdate: t, parkingLots: [{ parkingId: '1', availableSpots: 934, lastUpdate: t }] });
  assert.strictEqual(gd[0].free, 934);
  const ma = m.malaga('dato,id,libres\nOCUPACION,AL,161\n', '"id","nombre","direccion","latitude","longitude","altitud"\n"AL","Alcazaba","Plaza La AlcazabaMálaga","36.7224312","-4.4165168","14.1"\n', 'Mon, 28 Dec 2026 22:55:00 GMT');
  assert.deepStrictEqual([ma[0].name, ma[0].free, ma[0].lat, ma[0].t], ['Alcazaba', 161, 36.7224312, Date.parse(t)]);
  const ck = m.cork('_id,identifier,name,spaces,free_spaces,opening_times,height_restrictions,price,notes,latitude,longitude,date\n1,1,Paul Street,749,708,"Monday - Saturday 07.30 -00.00, Sunday 11.30 - 00.00",2m,€2.30 per hour,,51.900542,-8.475415,2026-12-28T22:55:00\n');
  assert.deepStrictEqual([ck[0].free, ck[0].total, ck[0].lon, ck[0].t], [708, 749, -8.475415, Date.parse(t)]);
  const st = m.tyrol({ data: [{ sname: 'P05 - Laurin', scoordinate: { x: 11.357, y: 46.498 }, mvalue: 57, mvalidtime: '2026-12-28 22:55:00.000+0000', smetadata: { capacity: 90 } }] });
  assert.deepStrictEqual([st[0].free, st[0].t], [57, Date.parse(t)]);
  const i = { name: 'Friedrichsplatz', purpose: 'CAR', has_realtime_data: true, realtime_opening_status: 'OPEN', lat: 49.008, lon: 8.4, realtime_capacity: 423, realtime_free_capacity: 196, realtime_data_updated_at: t };
  const bw = m.mobidata({ items: [i, { ...i, realtime_opening_status: 'CLOSED' }, { ...i, purpose: 'BIKE' }] });
  assert.deepStrictEqual([bw.length, bw[0].free], [1, 196]);
});

test('live-eu: o sursă căzută nu le strică pe celelalte', async () => {
  const { collect } = await load();
  const src = (id, fn) => ({ id, name: id, licence: 'CC0', url: 'https://example.org', attribution: id, load: fn });
  const row = { name: 'A', lat: 47, lon: 8, free: 3, total: 2, t: NOW };
  const out = await collect([src('a', async () => [row, { ...row, t: NOW - 31 * 60000 }]), src('b', async () => { throw new Error('HTTP 503'); })], { now: NOW });
  assert.deepStrictEqual(out.p, [{ s: 'a', name: 'A', lat: 47, lon: 8, free: 3, total: null, t: NOW }]);
  assert.deepStrictEqual([out.sources.a.ok, out.sources.b.ok, out.sources.b.error], [true, false, 'HTTP 503']);
});
