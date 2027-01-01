/** The rules for structures/ (FORMAT.md "Structures"), part of `npm run check`. */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { compile } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { KEBAB, load, structureNames, structurePath } from './files.mjs';

const [PARTS, TRIS, GZIP] = [250, 4000, 3072];
const copies = (p) => (p.repeat?.ring ?? (p.repeat?.grid ? p.repeat.grid.reduce((a, b) => a * b, 1) : 1)) * (p.mirror ? 2 ** p.mirror.length : 1);
const count = (parts) => parts.reduce((a, p) => a + copies(p) * (p.t === 'group' ? count(p.parts) : 1), 0);
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Checks all of them, or those of `only`; returns the ids in the folder. */
export function checkStructures(only, modelIds, say) {
  const ids = new Set();
  for (const name of structureNames()) {
    const file = `structures/${name}`;
    const id = name.slice(0, -5);
    if (!name.endsWith('.json') || !KEBAB.test(id)) { say(file, ['structures/ holds only <id>.json files']); continue; }
    ids.add(id);
    if (only.length && !only.includes(id)) continue;
    try {
      const m = load(structurePath(id));
      const e = validate(m, id);
      if (modelIds.has(id)) e.push('a model has the same id');
      if (!e.length) {
        if (!m.prop || kebab(m.prop) !== id) e.push(`"prop" must be the id in camel case`);
        if (m.facts !== undefined) e.push('a structure has no facts');
        const g = compile(m);
        const n = count(m.parts);
        const gz = gzipSync(readFileSync(structurePath(id))).length;
        if (n > PARTS) e.push(`${n} parts, at most ${PARTS}`);
        if (g.tris > TRIS) e.push(`${g.tris} triangles, at most ${TRIS}`);
        if (gz > GZIP) e.push(`${gz} bytes gzipped, at most ${GZIP}`);
        for (const k of [0, 1]) {
          const v = g.pos.filter((_, i) => i % 3 === k);
          const span = Math.max(...v) - Math.min(...v);
          if (Math.abs(span - m.size[k]) > Math.max(0.4, m.size[k] * 0.1)) e.push(`the parts are ${span.toFixed(2)} m along ${'xy'[k]}, size says ${m.size[k]}`);
        }
        if (only.length && !e.length) console.log(`ok   ${file}  ${n} parts, ${g.tris} triangles, ${gz} bytes gzipped`);
      }
      say(file, e);
    } catch (err) { say(file, [err.message]); }
  }
  return ids;
}
