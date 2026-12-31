/** Building outlines of the map, rings of [lon, lat]. */
export const inRing = (ring, [x, y]) => {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) r = !r;
  return r;
};
export const outers = (g) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
const boxOf = (ring) => ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** True when a corner of one ring lies on an edge of the other (within half a metre): pieces of one building, not neighbours across a yard. */
export function touch(a, b) {
  const k = Math.cos((a[0][1] * Math.PI) / 180);
  const near = (pts, ring) =>
    pts.some(([x, y]) =>
      ring.some(([x1, y1], i) => {
        const [x2, y2] = ring[(i + 1) % ring.length];
        const [dx, dy, px, py] = [(x2 - x1) * k, y2 - y1, (x - x1) * k, y - y1];
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(px - t * dx, py - t * dy) < 5e-6;
      }),
    );
  return near(a, b) || near(b, a);
}
export const middle = (ring) => { const [a, b, c, d] = boxOf(ring); return [(a + c) / 2, (b + d) / 2]; };

