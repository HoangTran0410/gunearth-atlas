#!/usr/bin/env node
/**
 * Writes what a page or a game loads first, so that it never has to load every place file and model:
 *   index/places.json   every place as one short row, grouped by cell: names, coordinates, height, the id of its own model
 *   models/index.json   every model: name, size, path
 *   index/regions.json, index/animals.json, index/things.json   the short lists of the other pages (tools/atlas.mjs)
 * and WANTED.md, the places without a model of their own. FORMAT.md, "The lists", says how to use them.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, bytes, load, modelIds, modelPath, scan } from './files.mjs';
import { atlasIndex } from './atlas.mjs';

const ids = modelIds();
const tree = scan();
const places = [...tree.cells].filter(([, has]) => has).flatMap(([cell]) => load(join(ROOT, cell, 'places.json')).map((r) => ({ ...r, cell })));
const models = ids.map((id) => { const m = load(modelPath(id)); return { id, name: m.name, size: m.size, height: m.height, path: tree.models.get(id) }; });
const wanted = places.filter((p) => !ids.includes(p.model));
const cells = {};
for (const p of places) (cells[p.cell.slice(6)] ??= []).push([p.id, p.name, p.vi && p.vi !== p.name ? p.vi : '', p.lat, p.lon, p.h, ids.includes(p.model) ? p.model : 0]);
const rows = Object.keys(cells).sort().map((c) => `${JSON.stringify(c)}:[\n${cells[c].map((r) => JSON.stringify(r)).join(',\n')}\n]`);
mkdirSync(join(ROOT, 'index'), { recursive: true });
writeFileSync(join(ROOT, 'index', 'places.json'), `{"columns":["id","name","vi","lat","lon","height","model"],"cells":{\n${rows.join(',\n')}\n}}\n`);
writeFileSync(join(ROOT, 'models', 'index.json'), `{"models":[\n${models.map((m) => JSON.stringify(m)).join(',\n')}\n]}\n`);
writeFileSync(join(ROOT, 'WANTED.md'), `# Places that wait for a model (${wanted.length})\n\nThey use a family model for now. Pick one, draw \`world/<folder>/<id>.json\`, open a pull request. This file is written by \`npm run index\`.\n\n| id | place | folder | size (m) | height (m) | what makes it recognisable |\n|---|---|---|---|---|---|\n${wanted.map((p) => `| \`${p.id}\` | ${p.name} | \`${p.cell.slice(6)}\` | ${p.size.join(' x ')} | ${p.h} | ${p.look.replaceAll('|', '/')} |`).join('\n')}\n`);
for (const [file, text] of Object.entries(atlasIndex())) writeFileSync(join(ROOT, file), text);
console.log(`${models.length} models, ${wanted.length} wanted; index/places.json ${bytes(join(ROOT, 'index', 'places.json'))} bytes, models/index.json ${bytes(join(ROOT, 'models', 'index.json'))} bytes`);
