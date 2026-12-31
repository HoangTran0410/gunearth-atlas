// Areas are lists of rings of [lat, lon]. No ring crosses the 180th meridian.
import { readFileSync } from 'node:fs';

const inRing = (ring, lat, lon) => {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (ring[i][0] > lat !== ring[j][0] > lat && lon < ((ring[j][1] - ring[i][1]) * (lat - ring[i][0])) / (ring[j][0] - ring[i][0]) + ring[i][1]) on = !on;
  return on;
};
export const inArea = (area, lat, lon) => area.some((r) => inRing(r, lat, lon));
const size = (r) => Math.abs(r.reduce((s, p, i) => s + p[1] * r[(i + 1) % r.length][0] - r[(i + 1) % r.length][1] * p[0], 0)) / 2;
export const ringsOk = (area) =>
  Array.isArray(area) &&
  area.length > 0 &&
  area.every((r) => r.length >= 3 && r.length <= 64 && r.every((p) => p.length === 2 && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) && size(r) > 0);

/**
 * Centres of the 1 degree squares that are land: tools/land.txt, one line per degree of latitude from the south, "#" land and "." water,
 * run-length packed. Made from Natural Earth 1:50m land (public domain).
 */
export function* landCells(path) {
  const rows = readFileSync(path, 'utf8').trim().split('\n');
  for (const [y, row] of rows.entries()) {
    const line = row.replace(/(\d+)(\D)/g, (_, n, c) => c.repeat(Number(n)));
    for (let x = 0; x < line.length; x++) if (line[x] === '#') yield [y - 89.5, x - 179.5];
  }
}
