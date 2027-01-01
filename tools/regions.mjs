// Checks regions/*.json and things/*.json against REGIONS.md: node tools/regions.mjs [id ...]
import { readdirSync, readFileSync } from 'node:fs';
import { ringsOk } from './area.mjs';
const common = JSON.parse(readFileSync('regions/common.json', 'utf8'));
const load = (dir) =>
  new Map(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json') && f !== 'common.json')
      .map((f) => {
        try {
          return [f.slice(0, -5), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))];
        } catch (e) {
          return [f.slice(0, -5), { broken: e.message }];
        }
      }),
  );
const regions = load('regions');
const things = load('things');
// an area with one of these says what its streets look like; without any it only gives a base, or what is seen from above
const DETAIL = 'paves kerb walls roofs homes windows trees shrubs street yard crops home'.split(' ');
const only = new Set(process.argv.slice(2));
const COL = /^#[0-9a-f]{6}$/;
const GROUPS = ['pave', 'roof', 'homes', 'window', 'tree', 'shrub', 'street', 'yard', 'crop', 'home'];
const SKINS = ['plaster', 'brick', 'boards', 'stone', 'panel', 'glass', 'mud', 'metal', 'tiles'];
const SHAPES = ['gable', 'hip', 'pyramid', 'sweep', 'mansard', 'flat', 'shed', 'cone', 'vault', 'dome'];
const WHERE = ['walk', 'lane', 'square', 'seafront', 'yard'];
const ROOMS = ['living', 'bed', 'kitchen', 'bath', 'any'];
const KEYS = 'format id name vi base area tell paves kerb roads walls roofs homes windows trees shrubs street yard crops home above always local ice sources note'.split(' ');
const used = new Set();
let bad = 0;
const report = (kind, id, errs) => {
  if (only.size && !only.has(id)) return;
  if (errs.length) bad++;
  for (const e of errs) console.log(`${kind}/${id}: ${e}`);
};
for (const [id, t] of things) {
  const e = [];
  if (t.broken) e.push(t.broken);
  else {
    if (t.id !== id) e.push('id is not the file name');
    if (!/^[a-z][A-Za-z0-9]+$/.test(id)) e.push('id must be camelCase');
    if (!GROUPS.includes(t.group)) e.push(`group ${t.group}`);
    else if (GROUPS.some((g) => common[g].includes(id))) e.push('is on the list of common things already');
    if (!(Array.isArray(t.size) && t.size.length >= 2 && t.size.every((n) => n > 0 && n < 60))) e.push('size');
    if (!(t.colors?.length && t.colors.every((c) => COL.test(c)))) e.push('colors');
    for (const k of ['name', 'vi', 'look', 'above']) if (!t[k] || t[k].length > 300) e.push(`${k}: missing or over 300 characters`);
    if (![1, 2, 3].includes(t.rank)) e.push('rank');
  }
  report('things', id, e);
}
for (const [id, r] of regions) {
  const e = [];
  if (r.broken) {
    report('regions', id, [r.broken]);
    continue;
  }
  const kind = (k, group, at) => {
    used.add(k);
    const ok = common[group].includes(k) || things.get(k)?.group === group || (['street', 'yard', 'shrub', 'tree', 'crop'].includes(group) && (['street', 'yard', 'shrub', 'tree', 'crop'].some((g) => common[g].includes(k) || things.get(k)?.group === g)));
    if (!ok) e.push(`${at}: "${k}" is neither common nor in things/`);
  };
  for (const k of Object.keys(r)) if (!KEYS.includes(k)) e.push(`unknown field ${k}`);
  if (r.format !== 1 || r.id !== id) e.push('format / id');
  if (!r.name || !r.vi) e.push('name / vi');
  if (r.base && !common.bases.includes(r.base) && !regions.has(r.base)) e.push(`base ${r.base}`);
  if (!ringsOk(r.area)) e.push('area: rings of 3 to 64 [lat, lon] points that enclose something');
  if (DETAIL.some((k) => r[k])) {
    if (!(r.tell?.length >= 3 && r.tell.length <= 6)) e.push('tell: 3 to 6');
    if (!r.sources?.length) e.push('sources');
  } else if (!r.base && !r.above && !r.roads && !r.local && !r.always) e.push('an area that says nothing');
  const g = r.roads?.gutter;
  if (g && !(COL.test(g.color) && g.width > 0 && (g.lines === 1 || g.lines === 2))) e.push('roads.gutter: color, width, lines 1 or 2');
  for (const k of ['tint', 'mid']) if (r.roads?.[k] && !COL.test(r.roads[k])) e.push(`roads.${k}: colour`);
  const w = (x, at) => x.w >= 0.2 && x.w <= 10 || e.push(`${at}: w`);
  const cols = (c, at) => (Array.isArray(c) && c.length && c.every((x) => COL.test(x))) || e.push(`${at}: colors`);
  for (const p of r.paves ?? []) (kind(p.kind, 'pave', 'paves'), w(p, 'paves'), cols(p.colors, 'paves'), p.where && !WHERE.includes(p.where) && e.push(`where ${p.where}`));
  for (const p of r.walls ?? []) (cols([p.color], 'walls'), w(p, 'walls'), SKINS.includes(p.skin) || e.push(`skin ${p.skin}`));
  for (const p of r.roofs ?? []) (kind(p.cover, 'roof', 'roofs'), cols(p.colors, 'roofs'), w(p, 'roofs'), SHAPES.includes(p.kind) || e.push(`roof ${p.kind}`));
  for (const p of r.homes ?? []) (kind(p.kind, 'homes', 'homes'), w(p, 'homes'), (p.lot?.length === 4 && p.floors?.length === 2) || e.push('homes: lot / floors'));
  for (const p of r.windows ?? []) kind(p, 'window', 'windows');
  for (const [k, g] of [['trees', 'tree'], ['shrubs', 'shrub'], ['street', 'street'], ['yard', 'yard'], ['crops', 'crop'], ['home', 'home']])
    for (const p of r[k] ?? []) (kind(p.kind, g, k), w(p, k), k === 'home' && !ROOMS.includes(p.room) && e.push(`room ${p.room}`));
  report('regions', id, e);
}
const idle = [...things.keys()].filter((k) => !used.has(k));
if (idle.length && !only.size) console.log(`in no region: ${idle.join(' ')}`);
console.log(`${regions.size} regions, ${things.size} things, ${bad} with mistakes`);
process.exit(bad ? 1 : 0);
