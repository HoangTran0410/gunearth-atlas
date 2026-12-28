#!/usr/bin/env node
/** node tools/check.mjs [id...]: every rule a model and a place must follow. Exit code 1 = something is wrong. */
import { join } from 'node:path';
import { validate } from '../lib/validate.js';
import { compile, MAX_BYTES } from '../lib/compile.js';
import { ROOT, bytes, load, modelIds, modelPath, placeFiles } from './files.mjs';

const only = process.argv.slice(2);
let bad = 0;
const say = (f, e) => { bad += e.length; for (const x of e) console.log(`FAIL ${f}  ${x}`); };
const ids = new Set(modelIds());
for (const id of only.length ? only : ids) {
  const f = `models/${id}.json`;
  try {
    const m = load(modelPath(id));
    const e = validate(m, id);
    if (bytes(modelPath(id)) > MAX_BYTES) e.push(`the file is over ${MAX_BYTES / 1000} kB`);
    say(f, e);
    if (only.length && !e.length) console.log(`ok   ${f}  ${compile(m).tris} triangles`);
  } catch (err) { say(f, [err.message]); }
}
const USES = ['worship', 'museum', 'office', 'civic', 'hotel'];
const KEYS = { id: 's', name: 's', vi: 's', lat: 'n', lon: 'n', model: 's', family: 's', size: 'v', turn: 'n', use: 'u', h: 'n', wall: 'c', roof: 'c', bare: 'b', open: 'b', look: 's' };
const NEED = ['id', 'name', 'lat', 'lon', 'model', 'size', 'turn', 'h', 'look', 'use'];
const seen = new Map();
let wanted = 0;
for (const file of placeFiles()) {
  const e = [];
  let rows = [];
  try { rows = load(join(ROOT, 'places', file)); } catch (err) { e.push(err.message); }
  if (!/^[a-z]{2}\.json$/.test(file)) e.push('the file name must be a two-letter country code');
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
      const ok = t === 's' ? typeof v === 'string' && v.length <= 300 && !/[<>{}\\]/.test(v) : t === 'n' ? Number.isFinite(v) : t === 'b' ? typeof v === 'boolean' : t === 'c' ? /^#[0-9a-f]{6}$/i.test(v) : t === 'u' ? USES.includes(v) : Array.isArray(v) && v.length === 2 && v.every((q) => q > 0 && q <= 600);
      if (!ok) no(`${k} is not valid`);
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) no('id: lower case letters, digits, single dashes');
    if (seen.has(r.id)) no(`the id is also in ${seen.get(r.id)}`);
    seen.set(r.id, file);
    if (Math.abs(r.lat) > 85 || Math.abs(r.lon) > 180) no('lat / lon out of range');
    if (r.family && !r.family.startsWith('family-')) no('family must be a model named family-...');
    if (!ids.has(r.model)) { wanted++; if (!r.family) no(`no model "${r.model}" yet: give a family to use until then`); }
  });
  say(`places/${file}`, e);
}
if (!only.length) console.log(`${ids.size} models, ${seen.size} places, ${wanted} places still wait for a model of their own`);
process.exit(bad ? 1 : 0);
