#!/usr/bin/env node
/**
 * npm run osm -- <place id> [...]: compares rows with the building outlines of OpenStreetMap (Overpass).
 * It only reports. A tower on a podium or a palace mapped in pieces may differ for a good reason: look before you change a row.
 */
import { join } from 'node:path';
import { ROOT, load, scan } from './files.mjs';

const HOSTS = ['overpass-api.de', 'overpass.private.coffee', 'overpass.kumi.systems'];
const want = process.argv.slice(2);
if (!want.length) { console.error('usage: npm run osm -- <place id> [...]'); process.exit(1); }
const rows = [...scan().cells].filter(([, has]) => has).flatMap(([dir]) => load(join(ROOT, dir, 'places.json')));
const todo = want.map((id) => rows.find((r) => r.id === id) ?? (console.log(`${id}: no such place`), null)).filter(Boolean);

/** Smallest box round the points: middle, long side, short side, direction of the long side in degrees (clockwise, 0 = east). */
function box(p) {
  let best = null;
  for (let i = 1; i < p.length; i++) {
    const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), c = Math.cos(a), s = Math.sin(a);
    const u = p.map(([x, y]) => x * c + y * s), v = p.map(([x, y]) => y * c - x * s);
    const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v), w = u1 - u0, d = v1 - v0;
    if (best && best.area <= w * d) continue;
    const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
    best = { area: w * d, x: mu * c - mv * s, y: mu * s + mv * c, l: Math.max(w, d), s: Math.min(w, d), turn: (a * 180) / Math.PI + (w >= d ? 0 : 90) };
  }
  return best;
}
const inside = (p) => p.reduce((q, [x, y], i) => { const [a, b] = p[(i || p.length) - 1]; return y > 0 !== b > 0 && 0 < ((a - x) * -y) / (b - y) + x ? !q : q; }, false);
const off = (a, b, m) => Math.abs(((((a - b) % m) + m * 1.5) % m) - m / 2);

for (let i = 0; i < todo.length; i += 8) {
  const part = todo.slice(i, i + 8);
  const q = `[out:json][timeout:90];(${part.map((r) => { const a = `(around:${Math.round(Math.max(...r.size) / 2 + 40)},${r.lat},${r.lon})`; return `way${a}[building];relation${a}[building];way${a}[man_made];`; }).join('')});out tags geom;`;
  let els = null;
  for (let t = 0; t < 6 && !els; t++) {
    if (t || i) await new Promise((ok) => setTimeout(ok, t ? 15000 : 6000));
    const res = await fetch(`https://${HOSTS[t % HOSTS.length]}/api/interpreter`, { method: 'POST', headers: { 'User-Agent': 'landmark-check/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(q)}` }).catch(() => null);
    if (res?.ok) els = (await res.json()).elements;
  }
  if (!els) { console.log(`no answer from Overpass for ${part.map((r) => r.id).join(' ')}`); continue; }
  for (const r of part) {
    const m = 111320, k = m * Math.cos((r.lat * Math.PI) / 180), L = Math.max(...r.size), S = Math.min(...r.size);
    const near = els.map((e) => {
      const g = e.geometry ?? (e.members ?? []).filter((w) => w.role !== 'inner').flatMap((w) => w.geometry ?? []);
      const p = g.filter(Boolean).map((n) => [(n.lon - r.lon) * k, (r.lat - n.lat) * m]);
      if (p.length < 4) return null;
      const b = box(p), d = Math.hypot(b.x, b.y);
      // the outline this row means: near its middle and of about its size
      return b.s > 1 && { ...b, d, name: e.tags?.['name:en'] ?? e.tags?.name ?? '', cost: d / L + Math.abs(Math.log(b.l / L)) + Math.abs(Math.log(b.s / S)) - (inside(p) ? 0.3 : 0) };
    }).filter((b) => b && b.d < L * 0.6 + 40).sort((a, b) => a.cost - b.cost);
    const b = near[0];
    if (!b) { console.log(`?    ${r.id}: no building outline there`); continue; }
    const own = r.turn + (r.size[0] >= r.size[1] ? 0 : 90), sq = b.l / b.s < 1.15 || L / S < 1.15;
    const e = [];
    if (b.d > Math.max(8, S * 0.25)) e.push(`${b.d.toFixed(0)} m off: middle at ${(r.lat - b.y / m).toFixed(6)}, ${(r.lon + b.x / k).toFixed(6)}`);
    if (Math.max(b.l / L, L / b.l) > 1.3 || Math.max(b.s / S, S / b.s) > 1.4) e.push(`size ${r.size.join('x')}, outline ${b.l.toFixed(0)}x${b.s.toFixed(0)}`);
    if (off(own, b.turn, sq ? 90 : 180) > 8 && b.l > 12) e.push(`long side at ${own}, outline ${(((b.turn % 180) + 180) % 180).toFixed(0)}${sq ? ' (or a quarter more)' : ''}`);
    console.log(`${e.length ? 'LOOK' : 'ok  '} ${r.id}${b.name ? ` [${b.name}]` : ''}  ${e.join('; ')}`);
  }
}
