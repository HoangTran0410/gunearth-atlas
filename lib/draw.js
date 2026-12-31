/** A small software renderer (no browser, no GPU), so that a person or an AI can look at a model from the command line. */
import { liftOf, LIFT_K } from './compile.js';

const LIGHT = [-0.48, -0.56, 0.68];
const frac = (v) => v - Math.floor(v);
const near = (v, w) => Math.min(frac(v), 1 - frac(v)) < w;

/** Colour multiplier (or own colour) of a material at (u, v) metres. `fine` = metres per pixel: patterns fade out when they get too small. */
function paint(mat, u, v, ext, up, fine) {
  if (mat === 1) return fine > 0.35 ? 0.97 : near(v / 0.9, 0.05) || near(u / 1.8 + (Math.floor(v / 0.9) % 2) * 0.5, 0.025) ? 0.86 : 1;
  if (mat === 2) return fine > 0.2 ? 0.95 : near(v / 0.35, 0.09) || near(u / 0.8 + (Math.floor(v / 0.35) % 2) * 0.5, 0.05) ? 0.84 : 1;
  if (mat === 3) return fine > 0.4 ? 0.95 : near(v / 0.7, 0.12) ? 0.8 : near(u / 0.7, 0.1) ? 0.9 : 1;
  if (mat === 4 && !up) {
    const n = Math.max(1, Math.round(ext[0] / 3.2));
    const [a, b] = [frac((u / Math.max(ext[0], 0.1)) * n), frac(v / ext[1])];
    return a > 0.28 && a < 0.72 && b > 0.28 && b < 0.78 ? 0.42 : b < 0.05 ? 0.88 : 1;
  }
  if (mat === 5) return near(u / 2, 0.04) || near(v / ext[1], 0.05) ? 0.72 : 1.04 + 0.1 * Math.sin(v * 0.35 + u * 0.2);
  if (mat === 8) return fine > 0.2 ? 0.95 : near(u / 0.5, 0.08) ? 0.8 : 1;
  if (mat === 9) return 0.92 + 0.08 * Math.sin(u * 2.1) * Math.sin(v * 1.7);
  if (mat === 10) return 0.96 + 0.05 * Math.sin(u * 0.9 + v * 1.3);
  return 1;
}

/**
 * view: { cam: [x, y] } = the game camera above that point, or { yaw, pitch } = a slanted look from outside (degrees).
 * ground: false = no ground of 10 m squares (the model brings its own).
 * Draws into `img` (w * h * 3 bytes) inside the box [x0, y0, w, h].
 */
export function draw(g, model, view, img, W, box) {
  const [bx, by, w, h] = box;
  const n = g.pos.length / 3;
  const P = new Float32Array(n * 3);
  const put = (x, y, z) => {
    if (view.cam) {
      const l = liftOf(z, model.height);
      const k = 1 + l * LIFT_K;
      return [view.cam[0] + (x - view.cam[0]) * k, view.cam[1] + (y - view.cam[1]) * k, l];
    }
    const [c, s] = [Math.cos((view.yaw * Math.PI) / 180), Math.sin((view.yaw * Math.PI) / 180)];
    const [cp, sp] = [Math.cos((view.pitch * Math.PI) / 180), Math.sin((view.pitch * Math.PI) / 180)];
    const [X, Y] = [x * c - y * s, x * s + y * c];
    return [X, Y * sp - z * cp, Y * cp + z * sp];
  };
  const [a, b] = [model.size[0] / 2, model.size[1] / 2];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (p) => ([x0, y0, x1, y1] = [Math.min(x0, p[0]), Math.min(y0, p[1]), Math.max(x1, p[0]), Math.max(y1, p[1])]);
  if (view.ground !== false) for (const c of [[-a, -b], [a, -b], [a, b], [-a, b]]) grow(put(c[0], c[1], 0));
  for (let i = 0; i < n; i++) {
    const p = put(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]);
    P.set(p, i * 3);
    grow(p);
  }
  const S = Math.min((w * 0.92) / (x1 - x0), (h * 0.92) / (y1 - y0));
  const [ox, oy] = [bx + w / 2 - ((x0 + x1) / 2) * S, by + h / 2 - ((y0 + y1) / 2) * S];
  const Z = new Float32Array(w * h).fill(-Infinity);
  const tri = (A, B, C, shade) => {
    const [ax, ay, az] = [ox + A[0] * S, oy + A[1] * S, A[2]];
    const [px, py, pz] = [ox + B[0] * S, oy + B[1] * S, B[2]];
    const [qx, qy, qz] = [ox + C[0] * S, oy + C[1] * S, C[2]];
    const d = (px - ax) * (qy - ay) - (py - ay) * (qx - ax);
    if (d <= 1e-6) return; // seen from behind
    const [l, r] = [Math.max(bx, Math.floor(Math.min(ax, px, qx))), Math.min(bx + w - 1, Math.ceil(Math.max(ax, px, qx)))];
    const [t, m] = [Math.max(by, Math.floor(Math.min(ay, py, qy))), Math.min(by + h - 1, Math.ceil(Math.max(ay, py, qy)))];
    for (let y = t; y <= m; y++)
      for (let x = l; x <= r; x++) {
        const [fx, fy] = [x + 0.5, y + 0.5];
        const k1 = ((fx - ax) * (qy - ay) - (fy - ay) * (qx - ax)) / d;
        const k2 = ((px - ax) * (fy - ay) - (py - ay) * (fx - ax)) / d;
        if (k1 < 0 || k2 < 0 || k1 + k2 > 1) continue;
        const z = az + (pz - az) * k1 + (qz - az) * k2;
        const at = (y - by) * w + (x - bx);
        if (z <= Z[at]) continue;
        Z[at] = z;
        shade((y * W + x) * 3, k1, k2);
      }
  };
  // the ground: 10 m squares
  const G = Math.ceil(Math.max(x1 - x0, y1 - y0, a * 2, b * 2) / 10) * 10 + 20;
  const gp = [[-G, -G], [G, -G], [G, G], [-G, G]];
  const gr = gp.map((p) => { const q = put(p[0], p[1], 0); return [q[0], q[1], q[2] - 0.05]; });
  for (const [i, j, k] of view.ground === false ? [] : [[0, 1, 2], [0, 2, 3]])
    tri(gr[i], gr[j], gr[k], (o, k1, k2) => {
      const [u, v] = [0, 1].map((c) => gp[i][c] + (gp[j][c] - gp[i][c]) * k1 + (gp[k][c] - gp[i][c]) * k2);
      const inside = Math.abs(u) < a && Math.abs(v) < b;
      const c = (Math.floor(u / 10) + Math.floor(v / 10)) & 1 ? 0.97 : 1;
      img.set(inside ? [178 * c, 172 * c, 160 * c] : [126 * c, 142 * c, 108 * c], o);
    });
  for (let i = 0; i < g.idx.length; i += 3) {
    const [A, B, C] = [g.idx[i], g.idx[i + 1], g.idx[i + 2]];
    const N = [g.nrm[A * 3], g.nrm[A * 3 + 1], g.nrm[A * 3 + 2]];
    const lit = 0.58 + 0.46 * Math.max(0, N[0] * LIGHT[0] + N[1] * LIGHT[1] + N[2] * LIGHT[2]);
    const [col, mat] = [g.col[A], g.mat[A]];
    const ext = [g.ext[A * 3], g.ext[A * 3 + 1]];
    const rgb = [col >> 16, (col >> 8) & 255, col & 255];
    const uv = (V, c) => g.uv[V * 2 + c];
    const z0 = [A, B, C].map((V) => g.pos[V * 3 + 2]);
    tri(P.subarray(A * 3, A * 3 + 3), P.subarray(B * 3, B * 3 + 3), P.subarray(C * 3, C * 3 + 3), (o, k1, k2) => {
      const u = uv(A, 0) + (uv(B, 0) - uv(A, 0)) * k1 + (uv(C, 0) - uv(A, 0)) * k2;
      const v = uv(A, 1) + (uv(B, 1) - uv(A, 1)) * k1 + (uv(C, 1) - uv(A, 1)) * k2;
      const z = z0[0] + (z0[1] - z0[0]) * k1 + (z0[2] - z0[0]) * k2;
      const low = 0.86 + 0.14 * Math.min(1, z / 6);
      const f = lit * low * paint(mat, u, v, ext, N[2] > 0.9, 1 / S);
      for (let c = 0; c < 3; c++) img[o + c] = Math.min(255, rgb[c] * f);
    });
  }
}

/** Four looks at once: the game camera from the south and from the middle, and two slanted looks. */
export function sheet(g, model, w = 1200, h = 900) {
  const img = new Uint8ClampedArray(w * h * 3).fill(24);
  const [hw, hh] = [(w >> 1) - 2, (h >> 1) - 2];
  const views = [{ cam: [0, model.size[1] * 0.75 + 12] }, { cam: [0, 0] }, { yaw: 215, pitch: 32 }, { yaw: 120, pitch: 32 }];
  views.forEach((v, i) => draw(g, model, v, img, w, [(i % 2) * (hw + 4), (i >> 1) * (hh + 4), hw, hh]));
  return { img, w, h };
}
