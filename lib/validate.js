import { FORMAT, MATS, DOMES, MAX_TRIS, compile, area } from './compile.js';

/** Checks a model without trusting anything in it. Returns a list of plain messages; empty = good. */
const REPEAT = { ring: 'n', from: 'n', arc: 'n', grid: 'v', step: 'v', hollow: 'b' };
const COMMON = { t: 's', note: 's', at: 'v3', turn: 'n', scale: '*', color: 'c', mat: 'm', storey: 'n', repeat: 'r', mirror: ['x', 'y', 'xy'] };
const PART = {
  box: { size: 'v3!', taper: '*', top: 'c' },
  poly: { pts: 'p2!', h: 'n', taper: '*', top: 'c' },
  cyl: { r: 'n!', r2: 'n', h: 'n!', sides: 'n' },
  dome: { r: 'n!', h: 'n', kind: Object.keys(DOMES), sides: 'n' },
  lathe: { profile: 'p2!', sides: 'n' },
  roof: { size: 'v2!', h: 'n!', kind: ['gable', 'hip', 'pyramid', 'sweep'], ridge: 'n', up: 'n', gable: 'c' },
  beam: { a: 'v3!', b: 'v3!', w: 'n!', w2: 'n' },
  tube: { path: 'p3!', r: '*', sides: 'n', smooth: 'n' },
  slab: { pts: 'p2!', d: 'n!' },
  arch: { size: 'v3!', open: 'v2!', count: 'n', flat: 'b' },
  mesh: { verts: 'p3!', faces: 'f!' },
  group: { parts: 'g!' },
};
const TOP = ['format', 'id', 'prop', 'name', 'author', 'source', 'note', 'facts', 'size', 'height', 'front', 'open', 'footprint', 'solids', 'level', 'tall', 'face', 'colors', 'parts'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 2000;
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(isNum);
const text = (v, max) => typeof v === 'string' && v.length <= max && !/[<>{}\\\u0000-\u001f]/.test(v);

/** Things worth knowing: { "en": [...], "vi": [...] }, the same facts in both languages. Returns what is wrong, or ''. */
export const factsError = (f) => {
  const list = (l) => Array.isArray(l) && l.length > 0 && l.length <= 6 && l.every((s) => text(s, 200) && s.length > 0);
  if (!f || typeof f !== 'object' || Object.keys(f).some((k) => k !== 'en' && k !== 'vi') || !list(f.en) || !list(f.vi)) return '{ "en": [...], "vi": [...] }, 1 to 6 plain sentences each, at most 200 characters';
  return f.en.length === f.vi.length ? '' : 'as many in "vi" as in "en"';
};

export function validate(m, id) {
  const e = [];
  const bad = (at, why) => void (e.length < 30 && e.push(`${at}: ${why}`));
  const isColor = (v) => typeof v === 'string' && (/^#[0-9a-f]{6}$/i.test(v) || (/^\$[a-z]+$/.test(v) && (v === '$wall' || v === '$roof' || (m.colors && Object.hasOwn(m.colors, v.slice(1))))));
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['the file is not a JSON object'];
  for (const k of Object.keys(m)) if (!TOP.includes(k)) bad(k, `unknown field (allowed: ${TOP.join(', ')})`);
  if (m.format !== FORMAT) bad('format', `must be ${FORMAT}`);
  if (typeof m.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(m.id) || m.id.length > 48) bad('id', 'lower case letters, digits and single dashes, at most 48');
  if (id !== undefined && m.id !== id) bad('id', `must be the file name "${id}"`);
  if (!text(m.name, 60) || !m.name) bad('name', '1 to 60 characters, no < > { }');
  if (m.prop !== undefined && !/^[a-zA-Z0-9]{1,40}$/.test(m.prop)) bad('prop', 'the name of the game prop: letters and digits');
  for (const k of ['author', 'source', 'note']) if (m[k] !== undefined && !text(m[k], 300)) bad(k, 'plain text, at most 300 characters');
  if (m.facts !== undefined && factsError(m.facts)) bad('facts', factsError(m.facts));
  if (!vec(m.size, 2) || m.size.some((v) => v <= 0 || v > 600)) bad('size', '[length, width] in metres, up to 600');
  if (!isNum(m.height) || m.height <= 0 || m.height > 1000) bad('height', 'metres, 0 to 1000');
  if (m.front !== undefined && m.front !== '+x' && m.front !== '+y') bad('front', '"+x" or "+y"');
  if (m.open !== undefined && typeof m.open !== 'boolean') bad('open', 'true or false');
  if (m.colors !== undefined && (typeof m.colors !== 'object' || Object.entries(m.colors ?? {}).some(([k, v]) => !/^[a-z]+$/.test(k) || !/^#[0-9a-f]{6}$/i.test(v)))) bad('colors', '{ "wall": "#rrggbb", ... }');
  const ring = (r, at) => {
    if (!Array.isArray(r) || r.length < 3 || r.length > 80 || !r.every((p) => vec(p, 2))) return bad(at, '3 to 80 points [x, y]');
    if (Math.abs(area(r)) < 0.01) bad(at, 'has no area');
  };
  if (m.footprint !== undefined) ring(m.footprint, 'footprint');
  if (m.level !== undefined && !(isNum(m.level) && m.level > 0 && m.level < m.height)) bad('level', 'a height of the model, metres');
  if (m.face !== undefined && m.face !== true) bad('face', 'true, or leave it out');
  if (m.tall !== undefined && !(isNum(m.tall) && m.tall > 0)) bad('tall', 'the real height where the model is higher or lower, metres');
  if (m.solids !== undefined) {
    if (!Array.isArray(m.solids) || m.solids.length > 200) bad('solids', 'a list of { "pts": [...] } or { "at": [x, y], "r": n }');
    else m.solids.forEach((s, i) => (s?.pts ? ring(s.pts, `solids[${i}].pts`) : vec(s?.at, 2) && isNum(s.r) && s.r > 0) || s?.pts || bad(`solids[${i}]`, '{ "pts": [...] } or { "at": [x, y], "r": n }'));
    // what blocks a person further out than the declared size is not known to be there (15 m: feet and steps)
    const far = (k) => Math.max(0, ...(Array.isArray(m.solids) ? m.solids : []).flatMap((s) => (Array.isArray(s?.pts) ? s.pts.map((p) => Math.abs(p?.[k])) : [Math.abs(s?.at?.[k]) + s?.r])));
    if (vec(m.size, 2) && [0, 1].some((k) => far(k) > m.size[k] / 2 + 15)) bad('solids', 'reach out of "size"');
  }
  let count = 0;
  const type = (v, t, at) => {
    if (Array.isArray(t)) return t.includes(v) || bad(at, `one of ${t.join(', ')}`);
    const k = t.replace('!', '');
    if (k === 'n') return isNum(v) || bad(at, 'a number');
    if (k === 'b') return typeof v === 'boolean' || bad(at, 'true or false');
    if (k === 's') return text(v, 200) || bad(at, 'plain text');
    if (k === 'c') return isColor(v) || bad(at, 'a colour "#rrggbb", "$wall", "$roof" or a name from "colors"');
    if (k === 'm') return MATS.includes(v) || bad(at, `a material: ${MATS.join(', ')}`);
    if (k === 'v') return (Array.isArray(v) && v.length >= 2 && v.length <= 3 && v.every(isNum)) || bad(at, '2 or 3 numbers');
    if (/^v\d/.test(k)) return vec(v, +k[1]) || bad(at, `${k[1]} numbers`);
    if (/^p\d/.test(k)) return (Array.isArray(v) && v.length >= 2 && v.length <= 400 && v.every((q) => vec(q, +k[1]))) || bad(at, `a list of points with ${k[1]} numbers`);
    if (k === 'f') return (Array.isArray(v) && v.length <= 2000 && v.every((f) => Array.isArray(f) && f.length >= 3 && f.length <= 12 && f.every((i) => Number.isInteger(i) && i >= 0))) || bad(at, 'a list of faces (3 to 12 point numbers each)');
    if (k === 'r') {
      if (!v || typeof v !== 'object') return bad(at, '{ "ring": n } or { "grid": [nx, ny], "step": [dx, dy] }');
      for (const q of Object.keys(v)) REPEAT[q] ? type(v[q], REPEAT[q], `${at}.${q}`) : bad(`${at}.${q}`, 'unknown field');
      if (v.grid && !v.step) bad(at, 'grid needs step');
      const n = v.ring ?? (Array.isArray(v.grid) ? v.grid.reduce((a, b) => a * b, 1) : 0);
      if (!(n >= 1 && n <= 400) || !Number.isInteger(n)) bad(at, '1 to 400 whole copies');
    }
  };
  const part = (p, at, depth) => {
    if (++count > 1500) return;
    if (!p || typeof p !== 'object' || !Object.hasOwn(PART, p.t)) return bad(at, `"t" must be one of ${Object.keys(PART).join(', ')}`);
    const own = PART[p.t];
    for (const k of Object.keys(p)) Object.hasOwn(own, k) || Object.hasOwn(COMMON, k) || bad(`${at}.${k}`, `unknown field for ${p.t} (allowed: ${[...Object.keys(own), ...Object.keys(COMMON)].join(', ')})`);
    for (const [k, t] of Object.entries({ ...COMMON, ...own })) {
      if (p[k] === undefined) {
        if (typeof t === 'string' && t.endsWith('!')) bad(`${at}.${k}`, 'missing');
      } else if (k === 'scale') vec(p.scale, 3) || isNum(p.scale) || bad(`${at}.scale`, 'a number or [x, y, z]');
      else if (k === 'taper') ((isNum(p.taper) && p.taper >= 0) || (vec(p.taper, 2) && p.taper.every((v) => v >= 0))) || bad(`${at}.taper`, '0 (a point) to 1 (straight), or [x, y]');
      else if (t === 'g!') {
        if (!Array.isArray(p.parts) || depth > 6) bad(`${at}.parts`, 'a list of parts, nested at most 6 deep');
        else p.parts.forEach((q, i) => part(q, `${at}.parts[${i}]`, depth + 1));
      } else type(p[k], t, `${at}.${k}`);
    }
    // the map draws its own trees, lawns and water: a model is the landmark alone
    if (p.mat === 'grass' && !/pitch/.test(p.note ?? '')) bad(`${at}.mat`, 'grass is only for the pitch of a stadium ("note": "pitch"): no lawns or plants in a model');
    if (/^\$(tree|leaf|leaves|hedge|bush|flower|lawn|plant|palm|shrub)/i.test(p.color ?? '')) bad(`${at}.color`, 'no plants in a model: only the landmark itself');
    if (p.sides !== undefined && !(Number.isInteger(p.sides) && p.sides >= 3 && p.sides <= 48)) bad(`${at}.sides`, '3 to 48');
    if (p.t === 'tube') {
      const r = Array.isArray(p.r) ? p.r : [p.r];
      if (!r.length || r.length > 400 || !r.every((v) => isNum(v) && v >= 0) || !r.some((v) => v > 0)) bad(`${at}.r`, 'a radius, or a list with one per point');
      else if (Array.isArray(p.r) && Array.isArray(p.path) && r.length !== p.path.length) bad(`${at}.r`, `${r.length} radii for ${p.path.length} points`);
      if (p.sides !== undefined && p.sides > 24) bad(`${at}.sides`, '3 to 24');
      if (p.smooth !== undefined && !(Number.isInteger(p.smooth) && p.smooth >= 1 && p.smooth <= 12)) bad(`${at}.smooth`, '1 to 12');
    }
    if (p.count !== undefined && !(Number.isInteger(p.count) && p.count >= 1 && p.count <= 40)) bad(`${at}.count`, '1 to 40');
    if (p.t === 'mesh' && Array.isArray(p.faces) && Array.isArray(p.verts) && p.faces.some((f) => Array.isArray(f) && f.some((i) => i >= p.verts.length))) bad(`${at}.faces`, 'points past the end of verts');
    if (p.t === 'arch' && vec(p.size, 3) && vec(p.open, 2) && (p.open[0] >= p.size[0] / (p.count ?? 1) || p.open[1] >= p.size[2])) bad(`${at}.open`, 'the opening must be smaller than the wall');
  };
  if (!Array.isArray(m.parts) || !m.parts.length) bad('parts', 'a list of parts');
  else m.parts.forEach((p, i) => part(p, `parts[${i}]`, 0));
  if (count > 1500) bad('parts', 'more than 1500 parts');
  if (e.length) return e;
  // copies of copies can explode: count before building
  const weigh = (p) => {
    const r = p.repeat;
    const n = (r?.ring ?? (r?.grid ? r.grid.reduce((a, b) => a * b, 1) : 1)) * (p.mirror ? 2 ** p.mirror.length : 1);
    return n * (p.t === 'group' ? p.parts.reduce((a, q) => a + weigh(q), 0) : 2);
  };
  const w = m.parts.reduce((a, p) => a + weigh(p), 0);
  if (w > MAX_TRIS * 2) return [`parts: about ${w} triangles or more, at most ${MAX_TRIS}`];
  const g = compile(m);
  if (g.tris > MAX_TRIS) bad('parts', `${g.tris} triangles, at most ${MAX_TRIS}`);
  if (g.pos.some((v) => !Number.isFinite(v))) bad('parts', 'a shape has no size (NaN)');
  let [x, y, top] = [0, 0, 0];
  for (let i = 0; i < g.pos.length; i += 3) [x, y, top] = [Math.max(x, Math.abs(g.pos[i])), Math.max(y, Math.abs(g.pos[i + 1])), Math.max(top, g.pos[i + 2])];
  if (x > m.size[0] * 0.65 + 2 || y > m.size[1] * 0.65 + 2) bad('size', `the parts reach ${(2 * x).toFixed(1)} x ${(2 * y).toFixed(1)} m, size says ${m.size.join(' x ')}`);
  if (Math.abs(top - m.height) > Math.max(1, m.height * 0.06)) bad('height', `the parts are ${top.toFixed(1)} m high, height says ${m.height}`);
  return e;
}
