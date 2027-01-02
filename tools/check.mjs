#!/usr/bin/env node
/** node tools/check.mjs [id...]: every rule a model and a place must follow. Exit code 1 = something is wrong. */
import { existsSync, readFileSync } from 'node:fs';
import { atlasIndex } from './atlas.mjs';
import { join } from 'node:path';
import { factsError, validate } from '../lib/validate.js';
import { checkStructures } from './structures.mjs';
import { compile, MAX_BYTES } from '../lib/compile.js';
import { ROOT, bytes, load, modelIds, modelPath, scan } from './files.mjs';
import { cellOf } from '../lib/cell.js';
import { SLAB_MAX, ownGround } from './ownground.mjs';

const only = process.argv.slice(2);
let bad = 0;
const say = (f, e) => { bad += e.length; for (const x of e) console.log(`FAIL ${f}  ${x}`); };
const tree = scan();
say('layout', tree.errors);
const ids = new Set(modelIds());
// models from before the rule that bring their own ground along: this list only gets shorter
const slabs = new Set(readFileSync(join(ROOT, 'tools/ground-known.txt'), 'utf8').split(/\s+/).filter(Boolean));
const built = checkStructures(only, ids, say);
for (const id of only.length ? only.filter((i) => !built.has(i)) : ids) {
  const f = tree.models.get(id) ?? `models/${id}.json`;
  try {
    const m = load(modelPath(id));
    const e = validate(m, id);
    if (bytes(modelPath(id)) > MAX_BYTES) e.push(`the file is over ${MAX_BYTES / 1000} kB`);
    if (!e.length) {
      const own = ownGround(m).slab;
      if (own > SLAB_MAX && !slabs.has(id)) e.push(`${Math.round(own * 100)} % of the footprint is its own flat ground (${SLAB_MAX * 100} % at most): leave it out, the map draws it`);
      if (own <= SLAB_MAX && slabs.has(id)) e.push('has no ground of its own any more: take it out of tools/ground-known.txt');
    }
    say(f, e);
    if (only.length && !e.length) console.log(`ok   ${f}  ${compile(m).tris} triangles`);
  } catch (err) { say(f, [err.message]); }
}
const USES = ['worship', 'museum', 'office', 'civic', 'hotel'];
const KEYS = { id: 's', name: 's', vi: 's', lat: 'n', lon: 'n', model: 's', family: 's', size: 'v', turn: 'n', use: 'u', h: 'n', wall: 'c', roof: 'c', bare: 'b', open: 'b', globe: 'b', look: 's', facts: 'f' };
const NEED = ['id', 'name', 'lat', 'lon', 'model', 'size', 'turn', 'h', 'look', 'use'];
const seen = new Map();
const usedIn = new Map(); // model id -> the cells whose places name it
const byModel = new Map(); // model id -> the rows before this one that name it
const metres = (a, b) => Math.hypot(a.lat - b.lat, (((a.lon - b.lon + 540) % 360) - 180) * Math.cos((a.lat * Math.PI) / 180)) * 111200;
const openModel = (id) => { try { return load(modelPath(id)).open === true; } catch { return true; } };
let wanted = 0;
for (const [dir, hasPlaces] of tree.cells) {
  const file = `${dir}/places.json`;
  const e = [];
  let rows = [];
  if (!hasPlaces) e.push('the folder has no places.json');
  else try { rows = load(join(ROOT, file)); } catch (err) { e.push(err.message); }
  if (!Array.isArray(rows)) { e.push('must be a list'); rows = []; }
  rows.forEach((r, i) => {
    const at = r?.id ?? `row ${i}`;
    const no = (w) => e.push(`${at}: ${w}`);
    if (!r || typeof r !== 'object') return no('not an object');
    for (const k of Object.keys(r)) if (!Object.hasOwn(KEYS, k)) no(`unknown field ${k}`);
    for (const k of NEED) if (r[k] === undefined) no(`${k} is missing`);
    for (const [k, t] of Object.entries(KEYS)) {
      const v = r[k];
      if (v === undefined) continue;
      const ok = t === 'f' ? !factsError(v) : t === 's' ? typeof v === 'string' && v.length <= 300 && !/[<>{}\\]/.test(v) : t === 'n' ? Number.isFinite(v) : t === 'b' ? typeof v === 'boolean' : t === 'c' ? /^#[0-9a-f]{6}$/i.test(v) : t === 'u' ? USES.includes(v) : Array.isArray(v) && v.length === 2 && v.every((q) => q > 0 && q <= 600);
      if (!ok) no(`${k} is not valid`);
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) no('id: lower case letters, digits, single dashes');
    if (seen.has(r.id)) no(`the id is also in ${seen.get(r.id)}`);
    seen.set(r.id, file);
    if (Math.abs(r.lat) > 85 || Math.abs(r.lon) > 180) no('lat / lon out of range');
    else if (Number.isFinite(r.lat) && Number.isFinite(r.lon)) {
      const home = `world/${cellOf(r.lat, r.lon)}`;
      if (home !== dir) no(`lat / lon belongs in ${home}/places.json (wrong folder, or lat and lon swapped?)`);
      const near = byModel.get(r.model)?.find((o) => metres(o, r) < 1000);
      if (near) no(`the same place as ${near.id}? it has the same model and is within 1 km`);
      byModel.set(r.model, [...(byModel.get(r.model) ?? []), r]);
    }
    if (r.family && !r.family.startsWith('family-')) no('family must be a model named family-...');
    if (r.family && !ids.has(r.family)) no(`there is no family model "${r.family}"`);
    if (!usedIn.has(r.model)) usedIn.set(r.model, new Set());
    usedIn.get(r.model).add(dir);
    if (r.open && ids.has(r.model) && !openModel(r.model)) no(`"open" here, but the model "${r.model}" is not: give the model "open" and "solids", or drop it here`);
    if (!ids.has(r.model)) { wanted++; if (!r.family) no(`no model "${r.model}" yet: give a family to use until then`); }
  });
  say(file, e);
}
for (const [id, path] of tree.models) {
  const cells = [...(usedIn.get(id) ?? [])];
  const shared = path.startsWith('models/');
  if (id.startsWith('family-')) { if (!shared) say(path, ['family models live in models/']); }
  else if (!cells.length) say(path, ['no place uses this model: add a row to the places.json of its cell']);
  else if (cells.length > 1) { if (!shared) say(path, [`used in several cells (${cells.join(', ')}): move it to models/`]); }
  else if (path !== `${cells[0]}/${id}.json`) say(path, [`only ${cells[0]} uses it: move it to ${cells[0]}/`]);
}
if (!only.length) {
  const listed = existsSync(join(ROOT, 'index', 'places.json')) ? Object.entries(load(join(ROOT, 'index', 'places.json')).cells).flatMap(([c, rows]) => rows.map((r) => `world/${c}/places.json ${r[0]} ${r[3]} ${r[4]}`)) : [];
  const real = [...tree.cells].filter(([, has]) => has).flatMap(([c]) => load(join(ROOT, c, 'places.json')).map((r) => `${c}/places.json ${r.id} ${r.lat} ${r.lon}`));
  if (listed.sort().join() !== real.sort().join()) say('index/places.json', ['is not up to date: npm run index']);
}
if (!only.length)
  try {
    for (const [file, text] of Object.entries(atlasIndex())) if (!existsSync(join(ROOT, file)) || readFileSync(join(ROOT, file), 'utf8') !== text) say(file, ['is not up to date: npm run index']);
  } catch (e) { say('index', [`cannot be built: ${e.message}`]); }
if (!only.length) console.log(`${built.size} structures, ${ids.size} models, ${seen.size} places, ${wanted} places still wait for a model of their own`);
process.exit(bad ? 1 : 0);
