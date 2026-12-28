const test = require('node:test'), assert = require('node:assert');
test('europa: punct din poligon, filtru de acces, plăci fără dubluri', async () => {
  const { toPoint, toTiles } = await import('../tools/europa.mjs');
  const f = { id: 'w1', properties: { amenity: 'parking', fee: 'yes', capacity: '12' }, geometry: { type: 'Polygon', coordinates: [[[9.5, 47.1], [9.6, 47.2], [9.5, 47.1]]] } };
  const p = toPoint(f);
  assert.deepStrictEqual(p, ['w1', 47.15, 9.55, '', 12, 1]);
  assert.strictEqual(toPoint({ ...f, properties: { amenity: 'parking', access: 'private' } }), null);
  const { tiles, index } = toTiles([p, p]);
  assert.strictEqual(tiles.get('47_9').length, 1);
  assert.deepStrictEqual(index['47_9'], [1, 47.15, 9.55, 0, 1, 0]);
});
