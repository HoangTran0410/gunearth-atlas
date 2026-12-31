/** Areas are lists of rings of [lat, lon]; no ring crosses the 180th meridian. The tools and the page use this same file. */
export const inRing = (ring, lat, lon) => {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (ring[i][0] > lat !== ring[j][0] > lat && lon < ((ring[j][1] - ring[i][1]) * (lat - ring[i][0])) / (ring[j][0] - ring[i][0]) + ring[i][1]) on = !on;
  return on;
};
export const inArea = (area, lat, lon) => area.some((r) => inRing(r, lat, lon));
export const ringSize = (r) => Math.abs(r.reduce((s, p, i) => s + p[1] * r[(i + 1) % r.length][0] - r[(i + 1) % r.length][1] * p[0], 0)) / 2;
export const areaSize = (area) => area.reduce((s, r) => s + ringSize(r), 0);
/** The text of tools/land.txt -> [lat, lon] of the middle of every 1 degree square of land. */
export function* landSquares(text) {
  for (const [y, row] of text.trim().split('\n').entries()) {
    const line = row.replace(/(\d+)(\D)/g, (_, n, c) => c.repeat(Number(n)));
    for (let x = 0; x < line.length; x++) if (line[x] === '#') yield [y - 89.5, x - 179.5];
  }
}
