#!/usr/bin/env node
/** Writes models/index.json (what the viewer lists) and WANTED.md (places without a model of their own). */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, load, modelIds, modelPath, placeFiles } from './files.mjs';

const ids = modelIds();
const places = placeFiles().flatMap((f) => load(join(ROOT, 'places', f)).map((r) => ({ ...r, cc: f.slice(0, 2) })));
const models = ids.map((id) => { const m = load(modelPath(id)); return { id, name: m.name, size: m.size, height: m.height }; });
const wanted = places.filter((p) => !ids.includes(p.model));
writeFileSync(join(ROOT, 'models', 'index.json'), JSON.stringify({ models, wanted: wanted.map(({ id, name, cc, size, h, look }) => ({ id, name, cc, size, h, look })) }, null, 1) + '\n');
writeFileSync(join(ROOT, 'WANTED.md'), `# Places that wait for a model (${wanted.length})\n\nThey use a family model for now. Pick one, draw \`models/<id>.json\`, open a pull request. This file is written by \`npm run index\`.\n\n| id | place | country | size (m) | height (m) | what makes it recognisable |\n|---|---|---|---|---|---|\n${wanted.map((p) => `| \`${p.id}\` | ${p.name} | ${p.cc} | ${p.size.join(' x ')} | ${p.h} | ${p.look.replaceAll('|', '/')} |`).join('\n')}\n`);
console.log(`${models.length} models, ${wanted.length} wanted`);
