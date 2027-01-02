/**
 * Does a model bring its own ground along? Looked at from straight above, on a grid of 120 cells along the longer side.
 * slab = share of the footprint where nothing but a low flat top (a plaza, a lawn, a base plate) is seen; rock = height of what is coloured
 * as rock or earth and carries the building.
 */
import { compile } from '../lib/compile.js';

/** From this share on the slab is ground, not a doorstep. */
export const SLAB_MAX = 0.35;
const ROCKY = /rock|cliff|hill|mount|crag|earth|soil|boulder|scree/i;

export function ownGround(model) {
  const [w, d] = model.size;
  const c = compile(model, {});
  const rocky = new Set(Object.entries(model.colors ?? {}).filter(([n]) => ROCKY.test(n)).map(([, v]) => parseInt(v.slice(1), 16)));
  const low = Math.min(6, Math.max(1.5, 0.06 * model.height));
  const cell = Math.max(w, d) / 120, nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(d / cell));
  const top = new Float32Array(nx * ny).fill(-1), flat = new Uint8Array(nx * ny);
  let rock = 0;
  for (let t = 0; t < c.idx.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map((k) => { const i = c.idx[t + k] * 3; return [c.pos[i], c.pos[i + 1], c.pos[i + 2]]; });
    const i0 = c.idx[t];
    if (rocky.has(c.col[i0])) rock = Math.max(rock, A[2], B[2], C[2]);
    const up = c.nrm[i0 * 3 + 2];
    const den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
    if (up < 0.25 || Math.abs(den) < 1e-9) continue;
    const at = (v, size, n) => Math.floor(((v + size / 2) / size) * n);
    const lim = (v, n) => Math.min(n - 1, Math.max(0, v));
    for (let gy = lim(at(Math.min(A[1], B[1], C[1]), d, ny), ny); gy <= lim(at(Math.max(A[1], B[1], C[1]), d, ny), ny); gy++)
      for (let gx = lim(at(Math.min(A[0], B[0], C[0]), w, nx), nx); gx <= lim(at(Math.max(A[0], B[0], C[0]), w, nx), nx); gx++) {
        const x = ((gx + 0.5) / nx - 0.5) * w, y = ((gy + 0.5) / ny - 0.5) * d;
        const a = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den;
        const b = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / den;
        if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue;
        const z = a * A[2] + b * B[2] + (1 - a - b) * C[2], k = gy * nx + gx;
        if (z > top[k]) { top[k] = z; flat[k] = z <= low && up > 0.9 ? 1 : 0; }
      }
  }
  return { slab: flat.reduce((s, v) => s + v, 0) / flat.length, rock };
}
