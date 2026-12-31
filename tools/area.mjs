// The area rules live in lib/area.js (the page uses them too); here is what needs the disk.
import { readFileSync } from 'node:fs';
import { inArea, landSquares, ringSize } from '../lib/area.js';

export { inArea };
export const ringsOk = (area) =>
  Array.isArray(area) &&
  area.length > 0 &&
  area.every((r) => r.length >= 3 && r.length <= 64 && r.every((p) => p.length === 2 && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) && ringSize(r) > 0);

/**
 * Centres of the 1 degree squares that are land: tools/land.txt, one line per degree of latitude from the south, "#" land and "." water,
 * run-length packed. Made from Natural Earth 1:50m land (public domain).
 */
export const landCells = (path) => landSquares(readFileSync(path, 'utf8'));
