const test = require('node:test'), assert = require('node:assert');
test('regiuni: continente desfăcute, SUA pe state, fără reuniuni și fără România', async () => {
  const { regions, batches } = await import('../tools/regiuni.mjs');
  const p = (id, parent) => ({ properties: { id, parent, urls: { pbf: `https://x/${id}.pbf` } } });
  const list = regions({ features: [p('europe'), p('france', 'europe'), p('romania', 'europe'), p('dach', 'europe'), p('russia'),
    p('north-america'), p('us', 'north-america'), p('us/ohio', 'us'), p('canada', 'north-america'), p('bayern', 'france')] });
  assert.deepStrictEqual(list.map(r => r.id), ['canada', 'france', 'russia', 'us/ohio']);
  assert.deepStrictEqual(batches(list, 3).map(b => b.length), [2, 1, 1]);
});
