/**
 * Landmark model (JSON, docs in FORMAT.md) -> triangles. No dependencies: the viewer, the command line tools and the game run this same file.
 * Metres. x = along the building, y = across it (+y points down the screen), z = up. A ring of points with a positive shoelace area turns
 * clockwise on the screen; faces are built so that the right-hand normal looks outwards.
 */
export const FORMAT = 1;
export const MATS = ['plain', 'stone', 'brick', 'tiles', 'windows', 'glass', 'metal', 'gold', 'wood', 'grass', 'water'];
/** Hard limits of one model: it has to run on a phone. */
export const MAX_TRIS = 9000;
export const MAX_BYTES = 64000;

const RAD = Math.PI / 180;
const num = (v, d) => (v === undefined ? d : v);

/** Signed area, positive = clockwise on the screen. */
export function area(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}
const clockwise = (p) => (area(p) < 0 ? [...p].reverse() : p);

/** Ear clipping of a simple polygon with positive area; triples of indices. */
export function triangulate(p) {
  const idx = p.map((_, i) => i);
  const out = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = p.length * p.length + 8;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const [ia, ib, ic] = [idx[(i + idx.length - 1) % idx.length], idx[i], idx[(i + 1) % idx.length]];
      const [a, b, c] = [p[ia], p[ib], p[ic]];
      const k = cross(a, b, c);
      if (k < 0) continue;
      if (k > 1e-9 && idx.some((j) => j !== ia && j !== ib && j !== ic && cross(a, b, p[j]) > 1e-9 && cross(b, c, p[j]) > 1e-9 && cross(c, a, p[j]) > 1e-9)) continue;
      if (k > 1e-9) out.push([ia, ib, ic]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

/** Profiles [radius, height], both 0..1, bottom to top. */
export const DOMES = {
  half: [[1, 0], [0.98, 0.2], [0.92, 0.39], [0.83, 0.56], [0.71, 0.71], [0.56, 0.83], [0.38, 0.92], [0.2, 0.98], [0, 1]],
  onion: [[0.72, 0], [0.92, 0.1], [1, 0.23], [0.97, 0.36], [0.82, 0.5], [0.56, 0.63], [0.3, 0.74], [0.12, 0.86], [0, 1]],
  pointed: [[1, 0], [1, 0.14], [0.95, 0.33], [0.83, 0.53], [0.62, 0.72], [0.34, 0.88], [0, 1]],
  bell: [[1, 0], [0.9, 0.1], [0.82, 0.25], [0.76, 0.4], [0.62, 0.54], [0.34, 0.63], [0.2, 0.68], [0.13, 0.82], [0, 1]],
};

/**
 * `colors` replaces the names "$wall" / "$roof" (a family model is painted by the place that uses it).
 * Returns flat arrays, 3 vertices a triangle are shared through `idx`:
 * pos xyz (m) | uv (m: along the face, up / across) | nrm xyz | col 0xrrggbb | mat index in MATS | ext (length of the wall, storey height, top)
 */
export function compile(model, colors = {}) {
  const out = { pos: [], uv: [], nrm: [], col: [], mat: [], ext: [], idx: [], tris: 0 };
  const H = model.height || 1;
  const rowM = Math.max(5, H / 14);
  let M = { a: 1, b: 0, c: 0, d: 1, x: 0, y: 0, z: 0, k: 1 };
  let flip = false;
  let paint = { col: 0xffffff, mat: 0, storey: 3.5 };

  const color = (c, d) => {
    if (c === undefined) return d;
    if (typeof c === 'string' && c[0] === '$') c = colors[c.slice(1)] ?? model.colors?.[c.slice(1)] ?? '#b0aca0';
    return typeof c === 'number' ? c : parseInt(c.slice(1), 16);
  };
  const at = (x, y, z) => [M.a * x + M.c * y + M.x, M.b * x + M.d * y + M.y, M.k * z + M.z];
  /** Convex polygon of [x, y, z, u, v] in local space. */
  const face = (pts, col = paint.col, mat = paint.mat, ext = [0, paint.storey, 0]) => {
    let q = pts.map((p) => [...at(p[0], p[1], p[2]), p[3] ?? 0, p[4] ?? 0]);
    if (flip) q = q.reverse();
    let [nx, ny, nz] = [0, 0, 0];
    for (let i = 0; i < q.length; i++) {
      const [a, b] = [q[i], q[(i + 1) % q.length]];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) return;
    const base = out.pos.length / 3;
    for (const p of q) {
      out.pos.push(p[0], p[1], p[2]);
      out.uv.push(p[3], p[4]);
      out.nrm.push(nx / l, ny / l, nz / l);
      out.col.push(col);
      out.mat.push(mat);
      out.ext.push(ext[0], ext[1], ext[2]);
    }
    for (let i = 1; i + 1 < q.length; i++) {
      out.idx.push(base, base + i, base + i + 1);
      out.tris++;
    }
  };
  /** Wall strips between two rings of the same length; long ones in rows (heights are squeezed on screen, a single quad would bend). */
  const wall = (lo, hi, z0, z1, closed = true) => {
    const rows = Math.min(8, Math.max(1, Math.ceil(((Math.abs(z1 - z0) * M.k) / rowM) * 0.999)));
    const n = lo.length;
    let run = 0;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      const l = Math.hypot(lo[j][0] - lo[i][0], lo[j][1] - lo[i][1]);
      const ext = [l, paint.storey, Math.max(z0, z1)];
      const p = (k, r) => {
        const t = r / rows;
        return [lo[k][0] + (hi[k][0] - lo[k][0]) * t, lo[k][1] + (hi[k][1] - lo[k][1]) * t, z0 + (z1 - z0) * t];
      };
      const u0 = paint.mat === 4 || paint.mat === 5 ? 0 : run;
      for (let r = 0; r < rows; r++) {
        const [a, b, c, d] = [p(i, r), p(j, r), p(j, r + 1), p(i, r + 1)];
        face([[...a, u0, a[2]], [...b, u0 + l, b[2]], [...c, u0 + l, c[2]], [...d, u0, d[2]]], undefined, undefined, ext);
      }
      run += l;
    }
  };
  const cap = (ring, z, col, mat, down = false) => {
    const r = clockwise(ring);
    for (const t of triangulate(r)) {
      const f = t.map((i) => [r[i][0], r[i][1], z, r[i][0], r[i][1]]);
      face(down ? f.reverse() : f, col, mat);
    }
  };
  const rect = (sx, sy, cx = 0, cy = 0) => [[cx - sx / 2, cy - sy / 2], [cx + sx / 2, cy - sy / 2], [cx + sx / 2, cy + sy / 2], [cx - sx / 2, cy + sy / 2]];
  const shrink = (ring, k) => {
    const [kx, ky] = Array.isArray(k) ? k : [k, k];
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of ring) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    return ring.map(([x, y]) => [cx + (x - cx) * kx, cy + (y - cy) * ky]);
  };
  const prism = (p, ring) => {
    ring = clockwise(ring);
    const [h, z] = [num(p.h, 0), 0];
    const top = p.taper === undefined ? ring : shrink(ring, p.taper);
    if (h > 0) wall(ring, top, z, h);
    const flat = Array.isArray(p.taper) ? Math.min(...p.taper) : num(p.taper, 1);
    if (flat > 0.001) cap(top, h, color(p.top, paint.col), paint.mat === 4 || paint.mat === 5 ? 0 : paint.mat);
    if (p.at?.[2] > 0.5) cap(ring, z, paint.col, 0, true);
  };
  const lathe = (profile, sides, closedTop = true) => {
    const ring = (r) => Array.from({ length: sides }, (_, i) => [Math.cos(((i + 0.5) / sides) * 2 * Math.PI) * r, Math.sin(((i + 0.5) / sides) * 2 * Math.PI) * r]);
    for (let i = 0; i + 1 < profile.length; i++) {
      const [[r0, z0], [r1, z1]] = [profile[i], profile[i + 1]];
      if (z0 === z1) {
        // a flat ring: looks up when it goes inwards, down when it goes outwards
        const [a, b] = [ring(r0), ring(r1)];
        for (let k = 0; k < sides; k++) {
          const n = (k + 1) % sides;
          face([[...a[k], z0, ...a[k]], [...a[n], z0, ...a[n]], [...b[n], z0, ...b[n]], [...b[k], z0, ...b[k]]]);
        }
      } else wall(ring(r0), ring(r1), z0, z1);
    }
    const [first, last] = [profile[0], profile[profile.length - 1]];
    if (closedTop && last[0] > 0.001 && !(first[0] === last[0] && first[1] === last[1])) cap(ring(last[0]), last[1], paint.col, paint.mat === 4 || paint.mat === 5 ? 0 : paint.mat);
  };
  /** An outline standing upright in x / z, pushed d metres along y. */
  const slab = (pts, d) => {
    const r = clockwise(pts); // positive in (x, z): the right-hand normal of the face looks to -y
    const back = r.map(([x, z]) => [x, -d / 2, z, x, z]);
    const front = r.map(([x, z]) => [x, d / 2, z, x, z]);
    let [w0, w1, top] = [Infinity, -Infinity, 0];
    for (const [x, z] of r) [w0, w1, top] = [Math.min(w0, x), Math.max(w1, x), Math.max(top, z)];
    const ext = [w1 - w0, paint.storey, top];
    const shift = (v) => [v[0], v[1], v[2], v[3] - w0, v[4]];
    for (const t of triangulate(r)) {
      face(t.map((i) => shift(front[i])).reverse(), undefined, undefined, ext);
      face(t.map((i) => shift(back[i])), undefined, undefined, ext);
    }
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      const l = Math.hypot(r[j][0] - r[i][0], r[j][1] - r[i][1]);
      const m = paint.mat === 4 || paint.mat === 5 ? 0 : paint.mat;
      if (r[i][1] <= 0.001 && r[j][1] <= 0.001) continue;
      face([[r[i][0], d / 2, r[i][1], 0, d], [r[j][0], d / 2, r[j][1], l, d], [r[j][0], -d / 2, r[j][1], l, 0], [r[i][0], -d / 2, r[i][1], 0, 0]], undefined, m);
    }
  };
  const roof = (p) => {
    const [a, b] = [p.size[0] / 2, p.size[1] / 2];
    const h = p.h;
    const kind = p.kind ?? 'hip';
    if (kind === 'gable') {
      // the ridge runs along x
      const len = Math.hypot(b, h);
      face([[-a, b, 0, 0, 0], [-a, 0, h, 0, len], [a, 0, h, 2 * a, len], [a, b, 0, 2 * a, 0]]);
      face([[a, -b, 0, 0, 0], [a, 0, h, 0, len], [-a, 0, h, 2 * a, len], [-a, -b, 0, 2 * a, 0]]);
      const g = color(p.gable, paint.col);
      face([[a, -b, 0, 0, 0], [a, b, 0, 2 * b, 0], [a, 0, h, b, h]], g, 0);
      face([[-a, b, 0, 0, 0], [-a, -b, 0, 2 * b, 0], [-a, 0, h, b, h]], g, 0);
      return;
    }
    // rings that move in from the eaves to the ridge; `sweep` bends the slope and lifts the corners (East Asia)
    const ridge = kind === 'pyramid' ? 0 : num(p.ridge, Math.max(0, a - b) / a);
    const steps = kind === 'sweep' ? 5 : 1;
    const up = kind === 'sweep' ? num(p.up, h * 0.22) : 0;
    const level = (t) => {
      const x = a + (a * ridge - a) * t;
      const y = b * (1 - t);
      const z = h * (kind === 'sweep' ? t ** 1.55 : t);
      const c = z + up * (1 - t) ** 3;
      const [kx, ky] = [x * 0.62, y * 0.62];
      return kind === 'sweep'
        ? [[-x, -y, c], [-kx, -y, z], [kx, -y, z], [x, -y, c], [x, -ky, z], [x, ky, z], [x, y, c], [kx, y, z], [-kx, y, z], [-x, y, c], [-x, ky, z], [-x, -ky, z]]
        : [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
    };
    for (let s = 0; s < steps; s++) {
      const [lo, hi] = [level(s / steps), level((s + 1) / steps)];
      const [v0, v1] = [(s / steps) * Math.hypot(b, h), ((s + 1) / steps) * Math.hypot(b, h)];
      for (let i = 0; i < lo.length; i++) {
        const j = (i + 1) % lo.length;
        const long = Math.abs(lo[j][0] - lo[i][0]) > Math.abs(lo[j][1] - lo[i][1]);
        const u = (q) => (long ? q[0] : q[1]);
        const f = [[...lo[i], u(lo[i]), v0], [...lo[j], u(lo[j]), v0], [...hi[j], u(hi[j]), v1], [...hi[i], u(hi[i]), v1]];
        face(f.filter((q, k) => k < 2 || k === 2 || Math.hypot(q[0] - f[2][0], q[1] - f[2][1], q[2] - f[2][2]) > 1e-6));
      }
    }
  };
  const beam = (a, b, w, w2) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    const n = d.map((v) => v / l);
    let s = Math.abs(n[2]) > 0.99 ? [1, 0, 0] : [-n[1], n[0], 0];
    const sl = Math.hypot(...s);
    s = s.map((v) => v / sl);
    const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
    const ring = (p, r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1, 2].map((k) => p[k] + (s[k] * i + t[k] * j) * (r / 2)));
    const rows = Math.min(6, Math.max(1, Math.ceil((Math.abs(d[2]) * M.k) / rowM)));
    for (let r = 0; r < rows; r++) {
      const p = (k) => a.map((v, i) => v + d[i] * k);
      const [k0, k1] = [r / rows, (r + 1) / rows];
      const [lo, hi] = [ring(p(k0), w + (w2 - w) * k0), ring(p(k1), w + (w2 - w) * k1)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face([[...lo[i], 0, k0 * l], [...lo[j], w, k0 * l], [...hi[j], w, k1 * l], [...hi[i], 0, k1 * l]]);
      }
      if (r === rows - 1) face(hi.map((q) => [...q, 0, 0]));
      if (!r) face(lo.map((q) => [...q, 0, 0]).reverse());
    }
  };

  /** A round pipe through points: necks, tails, cables, slides. `r` = one radius, or one per point; `smooth` = pieces between two points. */
  const tube = (p) => {
    const n = p.path.length;
    const sides = Math.max(3, Math.min(24, Math.round(num(p.sides, 10))));
    const cut = Math.max(1, Math.min(12, Math.round(num(p.smooth, 4))));
    const rad = p.path.map((_, i) => (Array.isArray(p.r) ? (p.r[i] ?? p.r[p.r.length - 1]) : p.r));
    const pts = p.path.map((q, i) => [...q, rad[i]]);
    const line = [];
    for (let i = 0; i + 1 < n; i++) {
      const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]];
      for (let k = 0; k < cut; k++) {
        const t = k / cut;
        line.push(b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * t + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * t * t + (3 * v - a[j] - 3 * c[j] + d[j]) * t ** 3)));
      }
    }
    line.push(pts[n - 1]);
    let run = 0;
    let was = null;
    const rings = line.map((q, i) => {
      const [f, g] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const l = Math.hypot(g[0] - f[0], g[1] - f[1], g[2] - f[2]) || 1;
      const d = [0, 1, 2].map((k) => (g[k] - f[k]) / l);
      // the side direction is carried along, so the pipe never twists, not even where it stands upright
      let s = was ?? (Math.abs(d[2]) > 0.99 ? [1, 0, 0] : [-d[1], d[0], 0]);
      const o = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
      s = s.map((v, k) => v - o * d[k]);
      const sl = Math.hypot(...s) || 1;
      was = s = s.map((v) => v / sl);
      const t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
      if (i) run += Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1], q[2] - line[i - 1][2]);
      const r = Math.max(0, q[3]);
      const a = (k) => ((k + 0.5) / sides) * 2 * Math.PI;
      return { run, r, ring: Array.from({ length: sides }, (_, k) => [0, 1, 2].map((j) => q[j] + (s[j] * Math.cos(a(k)) + t[j] * Math.sin(a(k))) * r)) };
    });
    for (let i = 0; i + 1 < rings.length; i++) {
      const [lo, hi] = [rings[i], rings[i + 1]];
      for (let k = 0; k < sides; k++) {
        const m = (k + 1) % sides;
        const w = (2 * Math.PI * Math.max(lo.r, hi.r)) / sides;
        const q = [[...lo.ring[k], k * w, lo.run], [...lo.ring[m], (k + 1) * w, lo.run], [...hi.ring[m], (k + 1) * w, hi.run], [...hi.ring[k], k * w, hi.run]];
        if (lo.r < 0.01) q.splice(1, 1);
        else if (hi.r < 0.01) q.splice(2, 1);
        // two flat halves: a bent quad would show gaps
        if (q.length === 4) { face([q[0], q[1], q[2]]); face([q[0], q[2], q[3]]); } else face(q);
      }
    }
    const end = rings[rings.length - 1];
    if (end.r >= 0.01) face(end.ring.map((q) => [...q, 0, 0]));
    if (rings[0].r >= 0.01) face(rings[0].ring.map((q) => [...q, 0, 0]).reverse());
  };

  const SHAPES = {
    tube,
    box: (p) => prism({ ...p, h: p.size[2] }, rect(p.size[0], p.size[1])),
    poly: (p) => prism(p, p.pts),
    cyl: (p) => lathe([[p.r, 0], [num(p.r2, p.r), p.h]], num(p.sides, 14)),
    dome: (p) => lathe(DOMES[p.kind ?? 'half'].map(([r, z]) => [r * p.r, z * num(p.h, p.r)]), num(p.sides, 16)),
    lathe: (p) => lathe(p.profile, num(p.sides, 16)),
    roof,
    beam: (p) => beam(p.a, p.b, p.w, num(p.w2, p.w)),
    slab: (p) => slab(p.pts, p.d),
    arch: (p) => {
      const [w, d, h] = p.size;
      const [ow, oh] = p.open;
      const n = Math.max(1, num(p.count, 1));
      const pitch = w / n;
      const pts = [[-w / 2, 0]];
      for (let i = 0; i < n; i++) {
        const c = -w / 2 + pitch * (i + 0.5);
        const r = Math.min(ow / 2, oh);
        pts.push([c - ow / 2, 0]);
        if (p.flat) pts.push([c - ow / 2, oh], [c + ow / 2, oh]);
        else for (let k = 0; k <= 8; k++) pts.push([c - Math.cos((k / 8) * Math.PI) * (ow / 2), oh - r + Math.sin((k / 8) * Math.PI) * r]);
        pts.push([c + ow / 2, 0]);
      }
      pts.push([w / 2, 0], [w / 2, h], [-w / 2, h]);
      slab(pts, d);
    },
    mesh: (p) => {
      for (const f of p.faces) {
        const v = f.map((i) => p.verts[i]);
        const flat = v.every((q) => Math.abs(q[2] - v[0][2]) < 0.01);
        const [o, q] = [v[0], v[1]];
        const l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
        face(v.map((s) => [...s, flat ? s[0] : ((s[0] - o[0]) * (q[0] - o[0]) + (s[1] - o[1]) * (q[1] - o[1])) / l, flat ? s[1] : s[2]]));
      }
    },
    group: (p) => p.parts.forEach(part),
  };

  const move = (dx, dy, dz, turn = 0, sx = 1, sy = 1, sz = 1) => {
    const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
    const [x, y, z] = at(dx, dy, dz);
    M = { a: (M.a * c + M.c * s) * sx, b: (M.b * c + M.d * s) * sx, c: (M.c * c - M.a * s) * sy, d: (M.d * c - M.b * s) * sy, x, y, z, k: M.k * sz };
    if (sx * sy < 0) flip = !flip;
  };
  function one(p) {
    const keep = [M, flip, paint];
    const s = p.scale === undefined ? [1, 1, 1] : typeof p.scale === 'number' ? [p.scale, p.scale, p.scale] : p.scale;
    move(...(p.at ?? [0, 0, 0]), p.turn, ...s);
    paint = { col: color(p.color, paint.col), mat: p.mat === undefined ? (p.color === undefined ? paint.mat : 0) : MATS.indexOf(p.mat), storey: num(p.storey, paint.storey) };
    SHAPES[p.t](p);
    [M, flip, paint] = keep;
  }
  function part(p) {
    const r = p.repeat;
    const keep = [M, flip];
    const spots = [];
    if (r?.ring) for (let i = 0; i < r.ring; i++) spots.push([0, 0, 0, num(r.from, 0) + (i * num(r.arc, 360)) / (r.arc === undefined ? r.ring : Math.max(1, r.ring - 1)), 1, 1]);
    else if (r?.grid) {
      const [nx, ny, nz = 1] = r.grid;
      const [sx, sy, sz = 0] = r.step;
      for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            if (r.hollow && i && j && i < nx - 1 && j < ny - 1) continue;
            spots.push([(i - (nx - 1) / 2) * sx, (j - (ny - 1) / 2) * sy, k * sz, 0, 1, 1]);
          }
    } else spots.push([0, 0, 0, 0, 1, 1]);
    const mx = p.mirror?.includes('x') ? [1, -1] : [1];
    const my = p.mirror?.includes('y') ? [1, -1] : [1];
    for (const s of spots)
      for (const i of mx)
        for (const j of my) {
          if (i !== 1 || j !== 1) move(0, 0, 0, 0, i, j);
          move(...s);
          one(p);
          [M, flip] = keep;
        }
  }
  model.parts.forEach(part);
  return {
    pos: Float32Array.from(out.pos),
    uv: Float32Array.from(out.uv),
    nrm: Float32Array.from(out.nrm),
    col: Uint32Array.from(out.col),
    mat: Uint8Array.from(out.mat),
    ext: Float32Array.from(out.ext),
    idx: Uint32Array.from(out.idx),
    tris: out.tris,
  };
}

/**
 * The game looks straight down from a fixed height: a point is pushed away from the middle of the screen by its "lift" (screen px at 24 px a
 * metre). Tall landmarks are squeezed, so their upper half still shows. The viewer and the game share this function.
 */
export const LIFT_K = 0.0017;
export function liftOf(z, height) {
  const top = 270 + 1300 * (1 - Math.exp(-Math.max(0, height - 40) / 250));
  const s = Math.max(top / 11.8, height / 2.2);
  return z <= 0 ? 0 : top * (1 - Math.exp(-z / s));
}

/** What a hero bumps into: list of polygons [[x, y]...] in metres. */
export function solidsOf(model) {
  if (model.solids) return model.solids.map((s) => (s.pts ? clockwise(s.pts) : Array.from({ length: 10 }, (_, i) => [s.at[0] + Math.cos((i / 10) * 2 * Math.PI) * s.r, s.at[1] + Math.sin((i / 10) * 2 * Math.PI) * s.r])));
  if (model.open) return [];
  if (model.footprint) return [clockwise(model.footprint)];
  const [a, b] = [model.size[0] / 2, model.size[1] / 2];
  return [[[-a, -b], [a, -b], [a, b], [-a, b]]];
}
