#!/usr/bin/env node
/** Writes models/index.json (what the viewer lists) and WANTED.md (places without a model of their own). */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, load, modelIds, modelPath, scan } from './files.mjs';

const ids = modelIds();
const tree = scan();
const places = [...tree.cells].filter(([, has]) => has).flatMap(([cell]) => load(join(ROOT, cell, 'places.json')).map((r) => ({ ...r, cell })));
const models = ids.map((id) => { const m = load(modelPath(id)); return { id, name: m.name, size: m.size, height: m.height, path: tree.models.get(id) }; });
const wanted = places.filter((p) => !ids.includes(p.model));
const pick = (keys) => (p) => Object.fromEntries(keys.map((k) => [k, p[k]]));
const index = {
  models,
  wanted: wanted.map(pick(['id', 'name', 'cell', 'size', 'h', 'look'])),
  // for the world map: family and open only when the row has them
  places: places.map((p) => ({ ...pick(['id', 'name', 'vi', 'lat', 'lon', 'model', 'family', 'size', 'turn', 'h', 'open'])(p), done: ids.includes(p.model) })),
};
writeFileSync(join(ROOT, 'models', 'index.json'), JSON.stringify(index, null, 1) + '\n');
writeFileSync(join(ROOT, 'WANTED.md'), `# Places that wait for a model (${wanted.length})\n\nThey use a family model for now. Pick one, draw \`world/<folder>/<id>.json\`, open a pull request. This file is written by \`npm run index\`.\n\n| id | place | folder | size (m) | height (m) | what makes it recognisable |\n|---|---|---|---|---|---|\n${wanted.map((p) => `| \`${p.id}\` | ${p.name} | \`${p.cell.slice(6)}\` | ${p.size.join(' x ')} | ${p.h} | ${p.look.replaceAll('|', '/')} |`).join('\n')}\n`);
console.log(`${models.length} models, ${wanted.length} wanted`);
