/** "A street corner here": houses, trees and things built from one look alone, as a model for lib/compile.js and lib/draw.js. */
import { compile } from '../lib/compile.js';
import { draw } from '../lib/draw.js';
import { sizeOf } from './sizes.js';
import { shade } from './drawings.js';

export function rng(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let v = Math.imul(a ^ (a >>> 15), 1 | a);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

const COVER = { clayTiles: 'tiles', roundTiles: 'tiles', slate: 'tiles', metalSheet: 'metal', thatch: 'wood' };
const SKIN = { brick: 'brick', stone: 'stone', boards: 'wood', metal: 'metal', tiles: 'tiles', glass: 'glass' };
const DEFAULT_WALL = [{ color: '#d8cfbd', skin: 'plaster', w: 1 }];

/** look = { lists, above } of lib/look.js; things = Map id -> thing. */
export function buildStreet({ lists, above }, things, seed) {
  const r = rng(seed);
  const between = (a, b) => a + (b - a) * r();
  const pick = (list) => {
    if (!list?.length) return null;
    let v = r() * list.reduce((s, x) => s + (x.w ?? 1), 0);
    return list.find((x) => (v -= x.w ?? 1) <= 0) ?? list.at(-1);
  };
  const parts = [];
  const box = (x, y, z, sx, sy, sz, color, more) => parts.push({ t: 'box', at: [x, y, z], size: [sx, sy, sz], color, ...more });

  // ground: the road, a pavement on both sides, the yards behind
  const paves = lists.paves?.value;
  const paveAt = (...where) => pick(paves?.filter((p) => where.includes(p.where ?? 'walk')));
  const walk = paveAt('walk')?.colors[0] ?? paves?.[0]?.colors[0] ?? '#9a968c';
  const lane = paveAt('lane')?.colors[0] ?? '#4d5257';
  const soil = paveAt('yard')?.colors[0] ?? '#7f8a62';
  const disc = (radius, color, z) => parts.push({ t: 'poly', pts: Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * 6.2832) * radius, Math.sin((i / 40) * 6.2832) * radius]), h: z, color });
  disc(28, '#75805f', 0.02);
  // the yards behind the houses
  for (const side of [-1, 1]) box(0, side * 12, 0.02, 2 * Math.sqrt(27 * 27 - 18 * 18), 12, 0.04, soil);
  const strip = (y, width, color, z) => {
    const half = Math.sqrt(27 * 27 - Math.max(Math.abs(y - width / 2), Math.abs(y + width / 2)) ** 2);
    box(0, y, 0, half * 2, width, z, color);
  };
  strip(0, 6, lane, 0.1);
  strip(-4.5, 3, walk, 0.2);
  strip(4.5, 3, walk, 0.2);
  const kerb = lists.kerb?.value?.color;
  if (kerb) for (const y of [-3.1, 3.1]) strip(y, 0.25, kerb, 0.28);
  const mid = lists.roads?.value?.mid;
  if (mid) for (let x = -23; x <= 23; x += 5) box(x, 0, 0.1, 2.4, 0.18, 0.03, mid);

  const homes = lists.homes?.value ?? [{ kind: 'house', w: 1, lot: [7, 11, 8, 11], floors: [1, 2], gap: 1 }];
  const houses = [];

  const house = (side, x0, limit) => {
    const home = pick(homes);
    const [w0, w1, d0, d1] = home.lot;
    const w = Math.min(14, between(w0, w1));
    const d = Math.min(12, between(d0, d1));
    if (x0 + w > limit) return 0;
    const type = /tower|block|slab|highRise|skyscraper|panel/i.test(home.kind) && home.floors[0] >= 4 ? 'tower' : houses.length % 5 === 4 ? 'village' : 'town';
    const floors = Math.max(1, Math.min(9, Math.round(between(home.floors[0], home.floors[1]))));
    const wall = pick(above[type].walls ?? above.town.walls ?? DEFAULT_WALL);
    const roof = pick(above[type].roofs ?? above.town.roofs);
    const H = floors * 3;
    const [x, y] = [x0 + w / 2, side * (6 + d / 2)];
    const front = y - (side * d) / 2;
    const paint = { mat: SKIN[wall.skin] ?? 'plain' };
    const color = pick((roof.colors ?? ['#a9a498']).map((c) => ({ c }))).c;
    const court = roof.kind === 'court' && w > 6 && d > 6;
    if (court) {
      const e = Math.min(w, d) * 0.3;
      for (const [cx, cy, sx, sy] of [[x, y - d / 2 + e / 2, w, e], [x, y + d / 2 - e / 2, w, e], [x - w / 2 + e / 2, y, e, d - 2 * e], [x + w / 2 - e / 2, y, e, d - 2 * e]]) box(cx, cy, 0, sx, sy, H, wall.color, { ...paint, top: color });
    } else box(x, y, 0, w, d, H, wall.color, paint);
    // windows on both long sides, a door to the street
    const n = Math.max(1, Math.floor(w / 2.4));
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < n; i++) {
        const wx = x - w / 2 + ((i + 0.5) * w) / n;
        if (f || i !== Math.floor(n / 2)) box(wx, front - side * 0.04, f * 3 + 1, 0.9, 0.1, 1.3, '#33424c');
        box(wx, y + (side * d) / 2 + side * 0.04, f * 3 + 1, 0.9, 0.1, 1.3, '#33424c');
      }
    box(x - w / 2 + ((Math.floor(n / 2) + 0.5) * w) / n, front - side * 0.06, 0, 1.1, 0.12, 2.2, shade(color, 0.6));

    const tiles = { color, mat: COVER[roof.cover] ?? 'plain' };
    const slope = roof.slope ?? 0.6;
    const [a, b] = [w + 0.6, d + 0.6];
    const rise = Math.max(0.8, (Math.min(a, b) / 2) * slope);
    const along = a >= b; // the ridge runs along the longer side
    const pitched = (kind) => parts.push({ t: 'roof', at: [x, y, H], size: along ? [a, b] : [b, a], turn: along ? 0 : 90, h: rise, kind, gable: wall.color, ...tiles });
    if (court) return w;
    if (roof.kind === 'gable' || roof.kind === 'hip' || roof.kind === 'sweep') pitched(roof.kind);
    else if (roof.kind === 'pyramid') pitched('pyramid');
    else if (roof.kind === 'mansard') {
      box(x, y, H, a, b, 1.6, color, { taper: 0.72, mat: tiles.mat });
      box(x, y, H + 1.6, a * 0.72, b * 0.72, 0.35, shade(color, 1.12));
    } else if (roof.kind === 'shed') {
      const hi = H + Math.max(0.6, d * slope * 0.5);
      // high at the back, low to the street
      parts.push({ t: 'mesh', at: [x, y, 0], ...tiles, verts: [[-a / 2, (-side * b) / 2, H], [a / 2, (-side * b) / 2, H], [a / 2, (side * b) / 2, hi], [-a / 2, (side * b) / 2, hi], [-a / 2, (side * b) / 2, H], [a / 2, (side * b) / 2, H]], faces: side > 0 ? [[0, 1, 2, 3], [3, 2, 5, 4], [0, 3, 4], [1, 5, 2]] : [[3, 2, 1, 0], [4, 5, 2, 3], [4, 3, 0], [2, 5, 1]] });
    } else if (roof.kind === 'cone') parts.push({ t: 'cyl', at: [x, y, H], r: Math.min(a, b) / 2 + 0.3, r2: 0, h: Math.max(1.5, (Math.min(a, b) / 2) * (roof.slope ?? 1)), sides: 12, ...tiles });
    else if (roof.kind === 'dome') {
      box(x, y, H, w, d, 0.3, wall.color);
      parts.push({ t: 'dome', at: [x, y, H + 0.3], r: Math.min(w, d) * 0.42, h: Math.min(w, d) * 0.34, kind: 'half', sides: 14, color });
    } else {
      box(x, y, H, w + 0.15, d + 0.15, 0.35, above[type].rim ?? shade(color, 0.85));
      box(x, y, H + 0.35, w - 0.4, d - 0.4, 0.04, color);
      const roofThings = above[type].things;
      const count = Math.min(3, Math.round(((above[type].per ?? 1) * w * d) / 100 + r() * 0.5));
      for (let i = 0; i < count; i++) {
        const k = pick(roofThings)?.kind ?? '';
        const [s, hh, c] = /tank/i.test(k) ? [1.3, 1.4, k === 'tankBlack' ? '#2b2f33' : k === 'woodTank' ? '#7a5c40' : k === 'tankBlue' ? '#3d7ab5' : '#b8bec2'] : k === 'stair' ? [2.2, 2.2, wall.color] : /solar/.test(k) ? [2, 0.3, '#26374f'] : k === 'plants' ? [1.4, 0.6, '#4c7a3c'] : k === 'laundry' ? [2.4, 1, '#d4d0c8'] : [0.9, 0.6, '#9aa0a4'];
        box(x + between(-0.5, 0.5) * Math.max(0, w - s - 1), y + between(-0.5, 0.5) * Math.max(0, d - s - 1), H + 0.39, s, Math.min(s, 1.4), hh, c);
      }
    }
    return w;
  };
  // 6 to 10 houses: a row on each side of the road, the far one (seen first) longer
  for (const [side, max, half] of [[-1, 6, 22], [1, 4, 16]]) {
    let x = -half;
    for (let i = 0, miss = 0; i < max && miss < 6; ) {
      const w = house(side, x, half);
      if (!w) {
        miss++;
        continue;
      }
      houses.push(w);
      i++;
      x += w + Math.max(0.6, pick(homes).gap ?? 1);
    }
  }

  const thing = (kind, x, y) => {
    const s = sizeOf(kind, things);
    const [w, d = w, h = 1] = s.size.map((v) => Math.min(v, 14));
    const color = s.colors.at(-1);
    const plant = s.group === 'tree' || s.group === 'shrub' || s.shape === 'round' || s.shape === 'flat' || s.shape === 'palm' || s.shape === 'cone';
    if (!plant) {
      box(x, y, 0.2, Math.min(w, 4), Math.min(d, 2.6), h, s.colors[0]);
      if (s.colors[1]) box(x, y, 0.2 + h, Math.min(w, 4) * 0.9, Math.min(d, 2.6) * 0.9, Math.min(0.3, h * 0.2), s.colors[1]);
      return;
    }
    const R = Math.min(w, 8) / 2;
    const bark = '#6d5138';
    if (s.shape === 'cone') return parts.push({ t: 'cyl', at: [x, y, h * 0.15], r: R, r2: 0, h: h * 0.85, sides: 9, color }, { t: 'cyl', at: [x, y, 0], r: Math.max(0.1, R * 0.15), h: h * 0.2, sides: 6, color: bark });
    const trunk = s.shape === 'palm' ? h * 0.9 : h * 0.5;
    parts.push({ t: 'cyl', at: [x, y, 0], r: Math.max(0.1, R * 0.09), h: trunk, sides: 6, color: bark });
    if (s.shape === 'palm') parts.push({ t: 'cyl', at: [x, y, trunk], r: R, r2: R * 0.2, h: h * 0.1, sides: 7, color });
    else parts.push({ t: 'lathe', at: [x, y, trunk * 0.8], profile: [[0, 0], [R, (h - trunk * 0.8) * (s.shape === 'flat' ? 0.6 : 0.4)], [R * 0.7, (h - trunk * 0.8) * 0.82], [0, h - trunk * 0.8]], sides: 9, color });
  };
  const list = (key) => lists[key]?.value ?? [];
  const local = lists.local?.value;
  const along = (kinds, n, y, spread) => {
    for (let i = 0; i < n; i++) {
      const k = pick(kinds);
      if (k) thing(k.kind, -18 + ((i + between(0.15, 0.85)) * 36) / n, y + between(-spread, spread));
    }
  };
  along(list('trees'), 4, 5.2, 0.3);
  along(list('trees'), 2, -5.2, 0.3);
  along([...list('street'), ...(local?.street ?? [])], 7, -4.2, 0.4);
  along([...list('street'), ...(local?.street ?? [])], 3, 4, 0.3);
  along(list('shrubs'), 5, 5.6, 0.2);
  along([...list('yard'), ...(local?.yard ?? [])], 6, -19, 2);
  along(list('trees'), 3, -20, 2);
  along(list('crops'), 8, 19, 2);

  return { format: 1, id: 'street', name: 'street', size: [42, 38], height: 30, parts };
}

/** Draws the model, turned, into a canvas. `quick` = fewer pixels while it is being dragged. */
export function paintStreet(canvas, model, yaw, quick) {
  const g = (model.compiled ??= compile(model));
  const k = quick ? 0.6 : Math.min(1.5, devicePixelRatio || 1);
  const w = Math.max(80, Math.round(canvas.clientWidth * k));
  const h = Math.max(60, Math.round(canvas.clientHeight * k));
  const rgb = new Uint8ClampedArray(w * h * 3);
  for (let i = 0; i < rgb.length; i += 3) rgb.set([16, 37, 50], i);
  draw(g, model, { yaw, pitch: 40, ground: false }, rgb, w, [0, 0, w, h]);
  const out = new ImageData(w, h);
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) out.data.set([rgb[i], rgb[i + 1], rgb[i + 2], 255], j);
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').putImageData(out, 0, 0);
  return g.tris;
}
