/**
 * The folder of a place: the 1 x 1 degree cell it is in, named after the cell's south-west corner like SRTM tiles.
 * (16.06, 108.22) -> "n16e108", (-33.8, -0.12) -> "s34w001". Runs in node and in the browser.
 */
export function cellOf(lat, lon) {
  const y = Math.min(89, Math.max(-90, Math.floor(lat)));
  const x = ((((Math.floor(lon) + 180) % 360) + 360) % 360) - 180; // 180 is the same meridian as -180
  const two = (v, n) => String(Math.abs(v)).padStart(n, '0');
  return `${y < 0 ? 's' : 'n'}${two(y, 2)}${x < 0 ? 'w' : 'e'}${two(x, 3)}`;
}

/** Is this the name of a cell? */
export const isCell = (name) => {
  const m = /^([ns])(\d\d)([ew])(\d{3})$/.exec(name);
  return !!m && cellOf((m[1] === 's' ? -1 : 1) * m[2], (m[3] === 'w' ? -1 : 1) * m[4]) === name;
};
