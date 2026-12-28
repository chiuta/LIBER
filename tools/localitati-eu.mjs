// LIBER — orașele din SEE și Elveția pentru căutare. Apache-2.0 — Alexio.
// Date: GeoNames (https://www.geonames.org/), cities5000, licență CC BY 4.0.
//   node tools/localitati-eu.mjs <ieșire.json> [cities5000.zip | cities5000.txt]
// Fără al doilea argument, descarcă arhiva de pe download.geonames.org.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL_DATA = 'https://download.geonames.org/export/dump/cities5000.zip';
const EEA_CH = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE CH'.split(' '));
const RO_MIN = 50000;    // România are lista ei; aici doar orașele mari, pentru numele în alte limbi („Bucharest”)
const ALT_MIN = 50000;   // numele alternative („Wien”, „München”) doar pentru orașele mari

const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const LATIN = /^[\p{Script=Latin}\p{M} .'’-]+$/u;
const EXTRA = { GR: /^[\p{Script=Greek}\p{M} .'’-]+$/u, CY: /^[\p{Script=Greek}\p{M} .'’-]+$/u, BG: /^[\p{Script=Cyrillic}\p{M} .'’-]+$/u };

/* liniile GeoNames → [nume, țară, lat, lon, "alt|alt"?], descrescător după populație */
export function toLocalities(lines) {
  const out = [];
  for (const line of lines) {
    const f = line.split('\t');
    const [, name, , alt, lat, lon, cls, code, cc] = f, pop = Number(f[14]) || 0;
    if (cls !== 'P' || /^PPL[XHQW]$/.test(code) || !EEA_CH.has(cc) || !name) continue;
    if (cc === 'RO' && pop < RO_MIN) continue;
    const row = [name, cc, +(+lat).toFixed(3), +(+lon).toFixed(3)];
    if (pop >= ALT_MIN) {
      const seen = new Set([fold(name)]), names = [];
      for (const a of alt.split(',')) {
        if (a.length < 3 || /^[A-Z]{3,5}$/.test(a) || !(LATIN.test(a) || EXTRA[cc]?.test(a))) continue;
        const k = fold(a); if (seen.has(k)) continue; seen.add(k); names.push(a);
      }
      if (names.length) row.push(names.join('|'));
    }
    out.push([pop, row]);
  }
  return out.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

/* primul fișier dintr-un zip (fără dependențe) */
export function unzipFirst(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error('zip invalid');
  const dir = buf.readUInt32LE(end + 16);
  const method = buf.readUInt16LE(dir + 10), size = buf.readUInt32LE(dir + 20), head = buf.readUInt32LE(dir + 42);
  const start = head + 30 + buf.readUInt16LE(head + 26) + buf.readUInt16LE(head + 28);
  const data = buf.subarray(start, start + size);
  return method === 8 ? inflateRawSync(data) : data;
}

async function main(out, src) {
  if (!out) throw new Error('Utilizare: node tools/localitati-eu.mjs <ieșire.json> [cities5000.zip|.txt]');
  let buf;
  if (src) buf = readFileSync(src);
  else {
    const r = await fetch(URL_DATA, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`${URL_DATA}: HTTP ${r.status}`);
    buf = Buffer.from(await r.arrayBuffer());
  }
  if (buf[0] === 0x50 && buf[1] === 0x4b) buf = unzipFirst(buf);
  const p = toLocalities(buf.toString('utf8').split('\n'));
  if (!src && p.length < 5000) throw new Error(`prea puține orașe: ${p.length}`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ source: 'GeoNames (https://www.geonames.org/), CC BY 4.0', p }));
  console.log(`${p.length} orașe`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(...process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
