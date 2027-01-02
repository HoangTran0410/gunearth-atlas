#!/usr/bin/env node
/**
 * npm run ground -- <place id> [...]: the real land under and round a place, and whether its model fits it. Run it BEFORE drawing (the model may
 * still be missing) and again when it is drawn. Heights: the open Terrain Tiles (terrarium, zoom 13, 10-19 m a pixel), kept in .shots/heights.
 * LOOK = something does not fit: change the model, or say in its `note` why it is right. Exit code 1 when there is a LOOK.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { ROOT, load, modelIds, modelPath, scan } from './files.mjs';
import { SLAB_MAX, ownGround } from './ownground.mjs';

const Z = 13, PX = 256, M = 111320;
const DIR = join(ROOT, '.shots/heights');
mkdirSync(DIR, { recursive: true });

/** Heights of a terrarium PNG (8 bit RGB or RGBA, not interlaced). */
function heights(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), bpp = buf[25] === 6 ? 4 : 3, data = [];
  for (let p = 8; p < buf.length; ) {
    const n = buf.readUInt32BE(p);
    if (buf.toString('latin1', p + 4, p + 8) === 'IDAT') data.push(buf.subarray(p + 8, p + 8 + n));
    p += n + 12;
  }
  const raw = inflateSync(Buffer.concat(data)), row = w * bpp, out = new Float32Array(w * h);
  let up = new Uint8Array(row);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], cur = Uint8Array.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let i = 0; i < row; i++) {
      const a = i < bpp ? 0 : cur[i - bpp], b = up[i], c = i < bpp ? 0 : up[i - bpp], e = a + b - c;
      const [pa, pb, pc] = [Math.abs(e - a), Math.abs(e - b), Math.abs(e - c)];
      cur[i] += f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
    }
    for (let x = 0; x < w; x++) out[y * w + x] = cur[x * bpp] * 256 + cur[x * bpp + 1] + cur[x * bpp + 2] / 256 - 32768;
    up = cur;
  }
  return out;
}
const tiles = new Map();
async function tile(x, y) {
  const key = `${Z}-${x}-${y}`, file = join(DIR, `${key}.png`);
  if (tiles.has(key)) return tiles.get(key);
  if (!existsSync(file)) {
    const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`, { headers: { 'User-Agent': 'landmark-check/1.0' } });
    if (!r.ok) throw new Error(`no heights (${r.status})`);
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const v = heights(readFileSync(file));
  tiles.set(key, v);
  return v;
}
async function heightAt(lat, lon) {
  const n = 2 ** Z * PX, r = (lat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n - 0.5, y = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n - 0.5;
  const at = async (i, j) => (await tile(Math.floor(i / PX), Math.floor(j / PX)))[(j % PX) * PX + (i % PX)];
  const [i, j] = [Math.floor(x), Math.floor(y)], [u, v] = [x - i, y - j];
  return Math.max(0, ((await at(i, j)) * (1 - u) + (await at(i + 1, j)) * u) * (1 - v) + ((await at(i, j + 1)) * (1 - u) + (await at(i + 1, j + 1)) * u) * v);
}

const want = process.argv.slice(2);
if (!want.length) { console.error('usage: npm run ground -- <place id> [...]'); process.exit(1); }
const rows = [...scan().cells].filter(([, has]) => has).flatMap(([dir]) => load(join(ROOT, dir, 'places.json')));
const drawn = new Set(modelIds());
let looks = 0;
for (const id of want) {
  const r = rows.find((v) => v.id === id);
  if (!r) { console.log(`${id}: no such place`); looks++; continue; }
  const [L, D] = r.size, c = Math.cos((r.turn * Math.PI) / 180), s = Math.sin((r.turn * Math.PI) / 180), k = M * Math.cos((r.lat * Math.PI) / 180);
  /** Land at (x, y) of the model, metres. */
  const land = (x, y) => heightAt(r.lat - (x * s + y * c) / M, r.lon + (x * c - y * s) / k);
  const grid = [];
  try {
    for (let j = -2; j <= 2; j++) { const line = []; for (let i = -3; i <= 3; i++) line.push(await land((i / 6) * L, (j / 4) * D)); grid.push(line); }
  } catch (e) { console.log(`?    ${id}: ${e.message}`); looks++; continue; }
  const all = grid.flat(), lo = Math.min(...all), hi = Math.max(...all), fall = hi - lo, grade = fall / Math.hypot(L, D);
  const R = Math.max(L, D) / 2 + 150, ring = [];
  for (let a = 0; a < 16; a++) ring.push(await land(R * Math.cos((a * Math.PI) / 8), R * Math.sin((a * Math.PI) / 8)));
  const foot = [...ring].sort((a, b) => a - b)[4], stands = hi - foot;
  const ends = Math.min(Math.max(...grid.map((g) => g[0])), Math.max(...grid.map((g) => g[6]))), sag = ends - Math.min(...grid.map((g) => g[3]));
  const look = [], m = drawn.has(r.model) ? load(modelPath(r.model)) : null;
  if (fall > 12 && grade > 0.1 && m?.level === undefined) look.push(`the land falls ${fall.toFixed(0)} m under it. Flat in reality (the heights hold roofs)? Then fine, the game levels the plot: say so in "note". A real slope? Step the parts down it`);
  if (m) {
    const g = ownGround(m);
    if (g.slab > SLAB_MAX) look.push(`${Math.round(g.slab * 100)} % of the footprint is its own flat ground: leave it out, the map draws it`);
    if (g.rock > 3 && stands > g.rock * 0.4 && m.level === undefined) look.push(`its own rock is ${g.rock.toFixed(0)} m high, and the real land already stands ${stands.toFixed(0)} m over what is round it: the hill is there twice. Cut it, or set "level" so that the top ends at the true summit`);
    if (sag > m.height * 0.3 && sag > 8 && m.level === undefined) look.push(`the middle lies ${sag.toFixed(0)} m under both ends: it fills or spans a valley, give it "level" (FORMAT.md)`);
  }
  looks += look.length ? 1 : 0;
  console.log(`${look.length ? 'LOOK' : 'ok  '} ${id}  ${L}x${D} m, land ${lo.toFixed(0)}..${hi.toFixed(0)} m over the sea, falls ${fall.toFixed(1)} m, stands ${stands.toFixed(0)} m over what is round it`);
  for (const t of look) console.log(`     - ${t}`);
  if (fall > 3) {
    console.log(`     land under it, m over its lowest point (left to right = the model's x, top = back, bottom = +y):`);
    for (const line of grid) console.log('     ' + line.map((v) => (v - lo).toFixed(0).padStart(5)).join(''));
  }
}
process.exit(looks ? 1 : 0);
