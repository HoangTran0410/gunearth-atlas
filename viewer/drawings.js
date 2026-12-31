/** Small pictures made from the data alone: roof kinds, swatches and things to scale beside a person. */
import { sizeOf } from './sizes.js';
import { svgEl } from './ui.js';

/** Darker (k < 1) or lighter (k > 1). */
export const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(Math.max(0, Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')}`;
const poly = (points, fill) => svgEl('polygon', { points, fill, stroke: '#07131d', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
const path = (d, fill) => svgEl('path', { d, fill, stroke: '#07131d', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });

/** A little house with that kind of roof, seen at a slant. 64 x 46. */
export function roofDrawing(kind, color) {
  const [wall, side, dark, lit] = ['#d9d0bd', '#b3a994', shade(color, 0.72), shade(color, 1.12)];
  const walls = [poly('8,28 40,28 40,43 8,43', wall), poly('40,28 56,20 56,35 40,43', side)];
  const roofs = {
    gable: [poly('40,29 48,9 56,20', side), poly('5,29 40,29 48,9 17,9', color), poly('41,29 48,9 58,20', dark)],
    hip: [poly('5,29 41,29 36,12 18,12', color), poly('41,29 58,20 36,12', dark)],
    pyramid: [poly('5,29 41,29 32,5', color), poly('41,29 58,20 32,5', dark)],
    sweep: [path('M2,25 Q10,30 22,28 L40,29 Q36,18 34,12 L22,12 Q20,22 2,25Z', color), path('M40,29 Q52,26 62,14 Q46,16 34,12 Q36,20 40,29Z', dark)],
    flat: [poly('8,28 40,28 56,20 24,20', color), poly('12,27 39,27 51,21 24,21', lit)],
    court: [poly('8,28 40,28 56,20 24,20', color), poly('18,26 36,26 45,22 27,22', '#07131d')],
    shed: [poly('6,29 42,29 57,13 21,13', color), poly('40,29 56,13 56,20', side)],
    mansard: [poly('5,29 42,29 38,17 12,17', color), poly('42,29 58,20 50,11 38,17', dark), poly('12,17 38,17 50,11 24,11', lit)],
    cone: [path('M6,29 Q24,37 46,29 L27,4Z', color), path('M46,29 Q56,24 56,20 L27,4Z', dark)],
    dome: [path('M10,28 Q10,8 28,8 Q46,8 46,26 Q30,33 10,28Z', color), path('M28,8 Q52,6 56,20 L46,26 Q46,8 28,8Z', dark)],
    vault: [path('M8,28 Q8,10 24,10 Q40,10 40,28Z', color), path('M24,10 L40,4 Q56,4 56,20 L40,28 Q40,10 24,10Z', dark)],
  };
  return svgEl('svg', { viewBox: '0 0 64 46', width: 64, height: 46, 'aria-hidden': 'true' }, ...walls, ...(roofs[kind] ?? roofs.flat));
}

const PERSON = 1.7;
function person(x, ground, k) {
  const h = PERSON * k;
  return svgEl('g', { fill: '#a9bfc7' },
    svgEl('circle', { cx: x, cy: ground - h * 0.9, r: h * 0.1 }),
    svgEl('path', { d: `M${x - h * 0.13},${ground} L${x - h * 0.1},${ground - h * 0.72} Q${x},${ground - h * 0.82} ${x + h * 0.1},${ground - h * 0.72} L${x + h * 0.13},${ground} L${x + h * 0.03},${ground} L${x},${ground - h * 0.38} L${x - h * 0.03},${ground} Z` }));
}
/** The front of a thing at true size beside a person of 1.7 m. A paving stone or roof tile is drawn as a patch seen from above, 1 x 1 m. */
export function thingDrawing(t, W = 160, H = 110) {
  const [w, d = w, h = 0] = t.size;
  const [c1, c2 = shade(t.colors[0], 0.75)] = t.colors;
  const ground = H - 6;
  const parts = [svgEl('path', { d: `M4,${ground}H${W - 4}`, stroke: '#56788d', 'stroke-width': 1 })];
  if (t.group === 'pave' || t.group === 'roof') {
    const patch = Math.max(1, Math.ceil(Math.max(w, d)));
    const k = Math.min((H - 16) / Math.max(patch, PERSON), (W - 40) / (patch + 0.8));
    const [x0, y0] = [W - patch * k - 8, ground - patch * k];
    parts.push(person(18, ground, k), svgEl('rect', { x: x0, y: y0, width: patch * k, height: patch * k, fill: c1 }));
    // joints at the true size of one stone or tile (none when they would be closer than 3 px)
    let lines = '';
    if (w * k >= 3) for (let x = w; x < patch; x += w) lines += `M${x0 + x * k},${y0}v${patch * k}`;
    if (d * k >= 3) for (let y = d; y < patch; y += d) lines += `M${x0},${y0 + y * k}h${patch * k}`;
    parts.push(svgEl('path', { d: lines, stroke: c2, 'stroke-width': 1, fill: 'none' }));
  } else {
    const top = h || d;
    const k = Math.min((H - 16) / Math.max(top, PERSON), (W - 44) / Math.max(w, 0.3));
    const [bw, bh] = [Math.max(2, w * k), Math.max(2, top * k)];
    const [cx, x, y] = [32 + (W - 40) / 2, 32 + (W - 40) / 2 - bw / 2, ground - bh];
    parts.push(person(18, ground, k));
    const rect = (rx, ry, rw, rh, fill) => svgEl('rect', { x: rx, y: ry, width: rw, height: rh, fill });
    if (t.group === 'tree' || t.shape === 'round' || t.shape === 'palm' || t.group === 'shrub') {
      parts.push(rect(cx - Math.max(1, bw * 0.05), ground - bh * 0.55, Math.max(2, bw * 0.1), bh * 0.55, '#6d5138'));
      parts.push(svgEl('ellipse', { cx, cy: y + bh * 0.32, rx: bw / 2, ry: bh * 0.32, fill: t.colors.at(-1) }));
    } else if (t.group === 'homes') {
      parts.push(rect(x, y + bh * 0.22, bw, bh * 0.78, c1), poly(`${x - 2},${y + bh * 0.23} ${x + bw + 2},${y + bh * 0.23} ${x + bw * 0.8},${y} ${x + bw * 0.2},${y}`, c2));
      for (let fy = y + bh * 0.3; fy < ground - 6; fy += 3 * k) for (let fx = x + bw * 0.12; fx < x + bw * 0.85; fx += Math.max(6, bw / 5)) parts.push(rect(fx, fy, Math.min(4, bw / 12), Math.min(1.4 * k, 6), '#07131d99'));
    } else {
      parts.push(rect(x, y, bw, bh, c1), rect(x, y, bw, Math.max(2, bh * 0.2), c2));
      if (t.colors[2]) parts.push(rect(x + bw * 0.25, y + bh * 0.45, bw * 0.5, Math.max(1.5, bh * 0.2), t.colors[2]));
    }
  }
  return svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'thing', 'aria-hidden': 'true' }, ...parts);
}
export const drawingOf = (kind, things) => thingDrawing({ group: '', ...sizeOf(kind, things) });
