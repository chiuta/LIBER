const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const square = [[24.9, 60.1], [24.95, 60.1], [25.0, 60.1], [25.0, 60.2], [24.9, 60.2], [24.9, 60.1]];
const fc = properties => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties, geometry: { type: 'MultiPolygon', coordinates: [[square]] } }] });

test('zone: geometrie simplificată în [lat, lon], CRS greșit respins', async () => {
  const { ring, polygons, wkt } = await import('../tools/zones-eu.mjs');
  assert.deepStrictEqual(ring(square), [[60.1, 24.9], [60.1, 25], [60.2, 25], [60.2, 24.9], [60.1, 24.9]]);
  assert.throws(() => ring([[389000, 5820000]]), /CRS/);
  assert.strictEqual(polygons({ type: 'Point', coordinates: [1, 2] }).length, 0);
  const w = wkt('MULTIPOLYGON (((4.1 52.1, 4.2 52.1, 4.2 52.2, 4.1 52.1)), ((5.1 52.1, 5.2 52.1, 5.2 52.2, 5.1 52.1)))');
  assert.strictEqual(polygons(w).length, 2);
  assert.strictEqual(wkt('POINT (6.8 53.3)'), null);
});

test('zone: preț doar când îl spune sursa; categoriile fără parcare sunt sărite', async () => {
  const { rows, fromGeoJSON, grenoble } = await import('../tools/zones-eu.mjs');
  const [h] = fromGeoJSON(fc({ nimi: 'Maksuvyöhyke 1', lisatiedot: 'Pysäköinti maksaa 4 euroa tunnilta. Rajat eivät ole tarkkoja.' }), rows.helsinki);
  assert.strictEqual(h.price, 'Pysäköinti maksaa 4 euroa tunnilta.');
  assert.ok(!('price' in fromGeoJSON(fc({ ZEITRAUM: 'Mo.-Fr. 9-22', DAUER: '2 h', BEZIRK: 8 }), rows.wien)[0]));
  assert.strictEqual(fromGeoJSON(fc({ parkzone: '1', bezirk: 'Mitte', gebuehr: '4,00 Euro' }), rows.berlin)[0].price, '4,00 Euro');
  assert.strictEqual(fromGeoJSON(fc({ kategori: 'Kommende Flexzone' }), rows.kobenhavn).length, 0);
  assert.strictEqual(fromGeoJSON(fc({ status: 'in Umsetzung' }), rows.muenchen).length, 0);
  const g = JSON.stringify({ type: 'Polygon', coordinates: [square] }).replaceAll('"', '""');
  assert.strictEqual(grenoble(`dec_cont_stat_nom,geo_shape\n"1 - vert","${g}"\n`)[0].name, '1 - vert');
});

test('zone: RDW păstrează doar parcarea cu plată valabilă', async () => {
  const { rdw } = await import('../tools/zones-eu.mjs');
  const p = 'POLYGON ((4.1 52.1, 4.2 52.1, 4.2 52.2, 4.1 52.1))';
  const id = areaid => ({ areamanagerid: '1', areaid });
  const out = rdw({
    usage: [{ ...id('a'), usageid: 'BETAALDP' }, { ...id('b'), usageid: 'VERGUNP' }, { ...id('c'), usageid: 'BETAALDP' }],
    geometry: ['a', 'b', 'c'].map(a => ({ ...id(a), startdatearea: '2015-01-01T00:00:00', enddatearea: a === 'c' ? '2020-01-01T00:00:00' : undefined, areageometryastext: p })),
    areas: [{ ...id('a'), areadesc: 'Centrum', startdatearea: '20150101', enddatearea: '29991231' }],
    managers: [{ areamanagerid: '1', areamanagerdesc: 'Testdam' }],
  }, '20261229');
  assert.strictEqual(out.length, 1);
  assert.deepStrictEqual(out[0].zones.map(z => z.name), ['Centrum']);
});

test('zone: robots.txt respectat, refuzul nu este ocolit', async () => {
  const { robotsAllows, client } = await import('../tools/zones-eu.mjs');
  const txt = 'User-agent: Twitterbot\nDisallow:\n\nUser-agent: *\nDisallow: /api/\nAllow: /api/ok\nCrawl-delay: 3\n';
  assert.strictEqual(robotsAllows(txt, 'https://x.test/api/exports').allowed, false);
  assert.strictEqual(robotsAllows(txt, 'https://x.test/api/ok').allowed, true);
  assert.strictEqual(robotsAllows(txt, 'https://x.test/wfs').delay, 3);
  const asked = [];
  const get = client(async u => { asked.push(u); return new Response(txt, { status: 200 }); });
  await assert.rejects(get('https://x.test/api/exports'), /robots/);
  assert.deepStrictEqual(asked, ['https://x.test/robots.txt']);
  await assert.rejects(client(async () => new Response('', { status: 403 }))('https://y.test/d'), /403/);
});

test('zone: o sursă căzută nu strică restul și își păstrează fișierele', async () => {
  const { build, rows, fromGeoJSON } = await import('../tools/zones-eu.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'liber-zone-'));
  const src = (id, city, fail) => ({ id, url: 'u', licence: 'l', licenceUrl: 'lu', attribution: 'a {date}',
    load: async () => { if (fail) throw new Error('jos'); return [{ cc: 'fi', city, zones: fromGeoJSON(fc({}), rows.karlsruhe) }]; } });
  const quiet = { log: () => {}, now: Date.UTC(2026, 11, 29) };
  await build(dir, { ...quiet, sources: [src('a', 'København'), src('b', 'Bee')] });
  const r = await build(dir, { ...quiet, sources: [src('a', 'København', true), src('b', 'Nou')] });
  assert.deepStrictEqual([r.done, r.failed], [['b'], ['a']]);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['fi-kobenhavn.json', 'fi-nou.json', 'index.json']);
  assert.strictEqual(r.cities.find(c => c.id === 'b').attribution, 'a 2026-12-29');
  fs.rmSync(dir, { recursive: true });
});
