#!/usr/bin/env node
/** node tools/shot.mjs <id> [out.png]: four views of a model in one picture. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compile } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { sheet } from '../lib/draw.js';
import { existsSync } from 'node:fs';
import { ROOT, load, modelPath, structurePath } from './files.mjs';

const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(img, w, h) {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) Buffer.from(img.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const [id, to] = process.argv.slice(2);
if (!id || !/^[a-z0-9-]+$/.test(id)) { console.error('usage: node tools/shot.mjs <id> [out.png]'); process.exit(1); }
const m = load(existsSync(structurePath(id)) ? structurePath(id) : modelPath(id));
const e = validate(m, id);
if (e.length) { console.error(e.join('\n')); process.exit(1); }
const g = compile(m, { wall: '#d8cfbd', roof: '#a5533c' });
const { img, w, h } = sheet(g, m);
const out = to ?? join(ROOT, '.shots', id + '.png');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png(img, w, h));
console.log(`${out}  ${g.tris} triangles  (top: the game camera from the south / from above the middle; bottom: two slanted looks)`);
