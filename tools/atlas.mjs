/** The short lists the page loads first: index/regions.json, index/animals.json, index/things.json. index.mjs writes them, check.mjs compares. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DETAIL, kindOf } from '../lib/look.js';
import { ROOT, load } from './files.mjs';

const all = (dir) =>
  readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith('.json') && f !== 'common.json')
    .sort()
    .map((f) => ({ ...load(join(ROOT, dir, f)), id: f.slice(0, -5) }));

const lines = (rows) => rows.map((r) => JSON.stringify(r)).join(',\n');

/** file name -> its text */
export function atlasIndex() {
  const regions = all('regions');
  const bases = all('bases');
  const animals = all('animals');
  const things = all('things');
  const used = new Map(things.map((t) => [t.id, { regions: [], bases: [] }]));
  // every `kind` or name in a list of a file counts as a use of that thing
  const kinds = (v, found) => {
    if (typeof v === 'string') found.add(v);
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => !['area', 'sources', 'tell', 'name', 'vi', 'id', 'base', 'note', 'look', 'skin'].includes(k) && kinds(x, found));
    return found;
  };
  for (const [dir, list] of [['regions', regions], ['bases', bases]])
    for (const f of list) for (const k of kinds(f, new Set())) used.get(k)?.[dir].push(f.id);
  const rows = regions.map((r) => [r.id, r.name, r.vi, kindOf(r), r.above || r.roads ? 1 : 0, r.base ?? '', r.area]);
  return {
    'index/regions.json': `{"columns":["id","name","vi","kind","over","base","area"],"detail":${JSON.stringify(DETAIL)},"bases":${JSON.stringify(bases.map((b) => b.id))},"rows":[\n${lines(rows)}\n]}\n`,
    'index/animals.json': `{"columns":["id","name","vi","everywhere"],"rows":[\n${lines(animals.map((a) => [a.id, a.name, a.vi, a.lives.some((l) => l.area === 'everywhere') ? 1 : 0]))}\n]}\n`,
    'index/things.json': `{"things":[\n${lines(things.map((t) => ({ ...t, used: used.get(t.id).regions, bases: used.get(t.id).bases })))}\n]}\n`,
  };
}
