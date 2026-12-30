/** Numbers for a new landmark, from a building outline on the map. No page access: runs in node too. */
import { cellOf } from '../lib/cell.js';

export { cellOf };
const LAT_M = 111132; // metres in one degree of latitude
const lonM = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** Convex hull of [x, y] points (monotone chain). */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}

/**
 * Smallest turned box round rings of [lon, lat]. Returns the middle, the sides (length = the longer one) and `turn`:
 * the direction of the long side (the model's x axis), degrees clockwise from east, picked so that the front (+y) looks south.
 */
export function measure(rings) {
  const all = rings.flat();
  const [lon0, lat0] = all[0];
  const h = hull(all.map(([lon, lat]) => [(lon - lon0) * lonM(lat0), (lat - lat0) * LAT_M]));
  let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    const [c, s] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of h) {
      const [u, v] = [x * c + y * s, y * c - x * s];
      [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
    }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) best = { area, c, s, u0, u1, v0, v1 };
  }
  if (!best) return null;
  const { c, s, u0, u1, v0, v1 } = best;
  const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2];
  let [length, width, angle] = [u1 - u0, v1 - v0, Math.atan2(s, c)];
  if (width > length) [length, width, angle] = [width, length, angle + Math.PI / 2];
  let turn = (-angle * 180) / Math.PI; // maths turns anticlockwise, the map clockwise
  turn = ((((turn + 90) % 180) + 180) % 180) - 90;
  return {
    lat: round(lat0 + (um * s + vm * c) / LAT_M, 6),
    lon: round(lon0 + (um * c - vm * s) / lonM(lat0), 6),
    length: round(length),
    width: round(width),
    turn: round((turn + 360) % 360),
  };
}

/** The four corners [lon, lat] of a place's box, `grow` times as big. */
export function corners(p, grow = 1) {
  const [c, s] = [Math.cos((p.turn * Math.PI) / 180), Math.sin((p.turn * Math.PI) / 180)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const [x, y] = [(i * p.size[0] * grow) / 2, (j * p.size[1] * grow) / 2];
    return [p.lon + (x * c - y * s) / lonM(p.lat), p.lat - (x * s + y * c) / LAT_M];
  });
}

export const cleanName = (t) => String(t).replace(/[<>{}\\\u0000-\u001f]/g, '').trim().slice(0, 60);
export const slug = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, '');
const within = (v, max) => Math.min(max, Math.max(1, Number(v) || 1));

/** b = { id, name, lat, lon, length, width, turn, h } */
export const placesRow = (b) => ({ id: b.id, name: b.name, lat: b.lat, lon: b.lon, model: b.id, size: [within(b.length, 600), within(b.width, 600)], turn: b.turn, h: within(b.h, 1000), use: 'civic', look: 'TODO: what makes it recognisable' });

export function starterModel(b) {
  const size = [within(b.length, 600), within(b.width, 600)];
  const height = within(b.h, 1000);
  return { format: 1, id: b.id, name: b.name, size, height, colors: { wall: '#d8cfbd' }, parts: [{ t: 'box', size: [...size, height], color: '$wall', mat: 'windows' }] };
}

export function aiPrompt(b) {
  const folder = `world/${cellOf(b.lat, b.lon)}`;
  return `Use the new-landmark skill of this repo (.claude/skills/new-landmark/SKILL.md) to draw "${b.name}".
Model file: ${folder}/${b.id}.json
Row for ${folder}/places.json (fill in "look" and "use", skip it if the row is there already):
${JSON.stringify(placesRow(b))}
Measured from the OpenStreetMap outline: middle ${b.lat}, ${b.lon}; ${b.length} x ${b.width} m; the long side (model x) points ${b.turn} degrees clockwise from east; height ${b.h} m.
The map's outline and height can be rough: check them, and which side is the front, before drawing.`;
}
