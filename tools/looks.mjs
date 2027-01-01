// Checks bases/*.json, animals/*.json, the `above` / `always` / `local` fields of regions/*.json and that every place on land has a
// look and animals, against REGIONS.md:
// node tools/looks.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inArea, landCells, ringsOk } from './area.mjs';

let bad = 0;
const report = (file, error) => (bad++, console.log(`${file}: ${error}`));
const read = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    report(path, e.message);
    return {};
  }
};
const ids = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json') && f !== 'common.json')
        .map((f) => f.slice(0, -5))
    : [];

const common = read('regions/common.json');
const shared = read('bases/common.json');
const things = new Set(ids('things'));
const COL = /^#[0-9a-f]{6}$/;
const PROPS = new Set([...['tree', 'shrub', 'street', 'yard', 'crop'].flatMap((g) => common[g]), ...things, ...shared.names.props]);
const ANIMALS = new Set(shared.names.animals);
const ON_ROOFS = new Set(shared.names.roofThings);
const SKINS = ['plaster', 'brick', 'boards', 'stone', 'panel', 'glass', 'mud', 'tiles', 'metal'];
const SHAPES = ['flat', 'court', 'gable', 'hip', 'shed', 'mansard', 'cone', 'dome'];
const COVERS = ['clayTiles', 'metalSheet', 'thatch', 'slate', 'roundTiles', 'earthRoof'];
const CLIMATES = 'RSDWTMCKBNI';
const HABITATS = ['town', 'village', 'farm', 'park', 'wood', 'shore', 'wild'];
/** How many species every place has at least, in each habitat and climate. */
const FEW = 2;

const keys = (file, at, o, allowed) => Object.keys(o).forEach((k) => allowed.includes(k) || report(file, `${at}: unknown field ${k}`));
const colour = (file, at, c) => COL.test(c) || report(file, `${at}: colour ${c} is not #rrggbb`);
const share = (file, at, w) => (w > 0 && w <= 100) || report(file, `${at}: w must be above 0 and at most 100`);
const listed = (file, at, rows, known, what) => {
  if (!Array.isArray(rows)) return report(file, `${at}: not a list`);
  for (const r of rows) {
    keys(file, at, r, ['kind', 'w']);
    if (!known.has(r.kind)) report(file, `${at}: unknown ${what} "${r.kind}"`);
    share(file, at, r.w);
  }
};

function homes(file, at, above) {
  keys(file, at, above, ['town', 'village', 'tower']);
  for (const [place, d] of Object.entries(above)) {
    const where = `${at}.${place}`;
    keys(file, where, d, ['roofs', 'walls', 'things', 'per', 'onSlope', 'rim', 'ridge']);
    for (const r of d.roofs ?? []) {
      keys(file, `${where}.roofs`, r, ['kind', 'w', 'colors', 'cover', 'slope']);
      if (!SHAPES.includes(r.kind)) report(file, `${where}: unknown roof "${r.kind}"`);
      if (r.cover !== undefined && !COVERS.includes(r.cover)) report(file, `${where}: unknown cover "${r.cover}"`);
      share(file, `${where}.roofs`, r.w);
      if (!r.colors?.length) report(file, `${where}: a roof with no colors`);
      for (const c of r.colors ?? []) colour(file, where, c);
    }
    for (const w of d.walls ?? []) {
      keys(file, `${where}.walls`, w, ['color', 'skin']);
      colour(file, where, w.color);
      if (!SKINS.includes(w.skin)) report(file, `${where}: unknown skin "${w.skin}"`);
    }
    if (d.things) listed(file, `${where}.things`, d.things, ON_ROOFS, 'thing on a roof');
    for (const k of ['per', 'onSlope']) if (d[k] !== undefined && !(d[k] >= 0 && d[k] <= 10)) report(file, `${where}: ${k}`);
    for (const k of ['rim', 'ridge']) if (d[k] !== undefined) colour(file, `${where}.${k}`, d[k]);
  }
}
function local(file, l) {
  keys(file, 'local', l, ['street', 'yard', 'park', 'market', 'camp', 'lamp', 'drop']);
  for (const k of ['street', 'yard', 'park', 'camp']) if (l[k]) listed(file, `local.${k}`, l[k], PROPS, 'thing');
  for (const k of ['market', 'drop']) for (const t of l[k] ?? []) PROPS.has(t) || report(file, `local.${k}: unknown thing "${t}"`);
  if (l.lamp && !(PROPS.has(l.lamp.kind) && l.lamp.share > 0 && l.lamp.share <= 1)) report(file, 'local.lamp: a known kind and a share up to 1');
}

keys('bases/common.json', '', shared, ['format', 'localShare', 'riceLands', 'livesIn', 'climates', 'plainAbove', 'names']);
if (!(shared.localShare > 0 && shared.localShare < 1)) report('bases/common.json', 'localShare: between 0 and 1');
homes('bases/common.json', 'plainAbove', shared.plainAbove);
for (const [t, letters] of Object.entries(shared.livesIn)) {
  if (!PROPS.has(t)) report('bases/common.json', `livesIn: unknown thing "${t}"`);
  if (![...letters].every((c) => CLIMATES.includes(c))) report('bases/common.json', `livesIn.${t}: climate letters are ${CLIMATES}`);
}
for (const c of CLIMATES) if (!shared.climates[c]) report('bases/common.json', `climates: ${c} is missing`);
for (const [c, sky] of Object.entries(shared.climates)) for (const k of ['wood', 'wild']) listed('bases/common.json', `climates.${c}.${k}`, sky[k], PROPS, 'plant');
for (const b of shared.riceLands) common.bases.includes(b) || report('bases/common.json', `riceLands: unknown base "${b}"`);

for (const id of common.bases) if (!existsSync(`bases/${id}.json`)) report(`bases/${id}.json`, 'missing (regions/common.json lists it)');
for (const id of ids('bases')) {
  const file = `bases/${id}.json`;
  const b = read(file);
  keys(file, '', b, ['format', 'id', 'above', 'always', 'plants', 'local']);
  if (b.format !== 1 || b.id !== id || !common.bases.includes(id)) report(file, 'format / id / not in the bases of regions/common.json');
  if (b.above) homes(file, 'above', b.above);
  if (b.always) homes(file, 'always', b.always);
  if (b.local) local(file, b.local);
  if (!b.plants) report(file, 'plants are missing');
  else {
    keys(file, 'plants', b.plants, ['trees', 'shrubs', 'street', 'yard', 'crops', 'wild', 'pole']);
    for (const k of ['trees', 'shrubs', 'street', 'yard', 'crops', 'wild']) listed(file, `plants.${k}`, b.plants[k], PROPS, 'thing');
    if (b.plants.pole) listed(file, 'plants.pole', [b.plants.pole], PROPS, 'thing');
  }
}
for (const id of ids('regions')) {
  const file = `regions/${id}.json`;
  const r = read(file);
  if (r.above) homes(file, 'above', r.above);
  if (r.always) homes(file, 'always', r.always);
  if (r.local) local(file, r.local);
}

const animals = [];
for (const id of ids('animals')) {
  const file = `animals/${id}.json`;
  const a = read(file);
  keys(file, '', a, ['format', 'id', 'name', 'vi', 'lives', 'note']);
  if (a.format !== 1 || a.id !== id) report(file, 'format / id');
  if (!ANIMALS.has(id)) report(file, `unknown species "${id}" (bases/common.json names.animals)`);
  if (!a.name || !a.vi) report(file, 'name / vi');
  if (!a.lives?.length) report(file, 'lives');
  for (const [i, l] of (a.lives ?? []).entries()) {
    const at = `lives[${i}]`;
    keys(file, at, l, ['area', 'climates', 'habitats', 'w']);
    if (l.area !== 'everywhere' && !ringsOk(l.area)) report(file, `${at}: area is "everywhere" or rings of 3 to 64 [lat, lon] points`);
    if (l.climates !== undefined && !(l.climates && [...l.climates].every((c) => CLIMATES.includes(c)))) report(file, `${at}: climate letters are ${CLIMATES}`);
    if (!l.habitats?.length || !l.habitats.every((h) => h === 'swamp' || HABITATS.includes(h))) report(file, `${at}: habitats are ${HABITATS.join(' ')} swamp`);
    if (!(l.w >= 0 && l.w <= 100)) report(file, `${at}: w from 0 to 100`);
  }
  animals.push(a);
}
for (const id of ANIMALS) if (!existsSync(`animals/${id}.json`)) report(`animals/${id}.json`, 'missing (bases/common.json lists it)');

// every place on land (centres of a 1 degree grid) has a look, and a few animals in every habitat whatever the climate
if (!bad) {
  const bases = ids('regions')
    .map((id) => read(`regions/${id}.json`))
    .filter((r) => r.base);
  const noLook = [];
  const empty = new Map();
  for (const [lat, lon] of landCells('tools/land.txt')) {
    if (!bases.some((r) => inArea(r.area, lat, lon))) noLook.push(`${lat} ${lon}`);
    const here = animals.map((a) => a.lives.filter((l) => l.area === 'everywhere' || inArea(l.area, lat, lon)));
    for (const h of HABITATS)
      for (const c of CLIMATES) {
        let n = 0;
        for (const rows of here) if (rows.find((l) => l.habitats.includes(h) && (l.climates?.includes(c) ?? true))?.w > 0) n++;
        if (n < FEW && !empty.has(`${h} ${c}`)) empty.set(`${h} ${c}`, `${lat} ${lon}`);
      }
  }
  if (noLook.length) report('regions', `no area with a base at ${noLook.length} places on land: ${noLook.slice(0, 40).join(', ')}`);
  for (const [at, where] of empty) report('animals', `fewer than ${FEW} species for ${at}, first at ${where}`);
}

console.log(`${ids('bases').length} bases, ${animals.length} animals, ${bad} mistakes`);
process.exit(bad ? 1 : 0);
