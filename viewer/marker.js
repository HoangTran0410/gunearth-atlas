/** The pictures of the markers on the map. */
/** The building alone, as large as fits, standing on the lower edge (`base`), with a thin warm rim so that a dark one shows on the night map. */
function drawTrimmed(g, img, w, h, base) {
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const p = c.getContext('2d', { willReadFrequently: true });
  p.drawImage(img, 0, 0);
  const d = p.getImageData(0, 0, c.width, c.height).data;
  let [x0, y0, x1, y1] = [c.width, c.height, 0, 0];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 40) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  if (x1 <= x0) return;
  const k = Math.min((w - 16) / (x1 - x0), (base - 4) / (y1 - y0));
  const [tw, th] = [(x1 - x0) * k, (y1 - y0) * k];
  g.shadowColor = '#ffedc4';
  g.shadowBlur = 3;
  for (let i = 0; i < 3; i++) g.drawImage(img, x0, y0, x1 - x0, y1 - y0, (w - tw) / 2, base - th, tw, th);
  g.shadowBlur = 0;
}

/**
 * The picture of a marker: the building on a lit plot of ground, or (name 'wanted') the empty dashed plot with a flag of a place
 * that waits for a model. `img` = null while the picture loads.
 */
export function markerCanvas(name, img) {
  const [w, h] = name === 'wanted' ? [64, 64] : [128, 116];
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true }); // read back below: a canvas on the GPU would stall a frame
  const plot = (cy, rx, ry) => {
    g.beginPath();
    g.ellipse(w / 2, cy, rx, ry, 0, 0, 2 * Math.PI);
  };
  if (name === 'wanted') {
    plot(52, 26, 10);
    g.fillStyle = 'rgba(8, 21, 29, 0.85)';
    g.fill();
    g.setLineDash([7, 5]);
    g.lineWidth = 3;
    g.strokeStyle = '#ff8a66';
    g.stroke();
    g.setLineDash([]);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(26, 52);
    g.lineTo(26, 8);
    g.lineWidth = 8;
    g.strokeStyle = '#08151d';
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = '#fff';
    g.stroke();
    g.beginPath();
    g.moveTo(28, 8);
    g.lineTo(52, 15);
    g.lineTo(28, 27);
    g.closePath();
    g.lineWidth = 4;
    g.strokeStyle = '#08151d';
    g.stroke();
    g.fillStyle = '#ff8a66';
    g.fill();
  } else {
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, 'rgba(255, 196, 84, 0.95)');
    glow.addColorStop(0.6, 'rgba(244, 185, 66, 0.55)');
    glow.addColorStop(1, 'rgba(244, 185, 66, 0)');
    g.save();
    g.translate(w / 2, 100);
    g.scale(62, 16);
    g.fillStyle = glow;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    plot(100, 40, 9);
    g.fillStyle = 'rgba(8, 21, 29, 0.55)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#ffd37a';
    g.stroke();
    if (img) drawTrimmed(g, img, w, h, 103);
  }
  return g.getImageData(0, 0, w, h);
}

/** The best known first: a cluster shows the best of the buildings inside it, the others follow by height. */
export const FAMOUS = ['eiffel-tower', 'taj-mahal', 'colosseum', 'statue-of-liberty', 'sydney-opera-house', 'sagrada-familia', 'saint-basils-cathedral', 'christ-the-redeemer', 'angkor-wat', 'burj-khalifa', 'big-ben', 'chichen-itza-castillo', 'temple-of-heaven', 'great-sphinx', 'petronas-towers', 'kinkaku-ji', 'chua-mot-cot', 'leaning-tower-of-pisa', 'hagia-sophia', 'golden-temple', 'shwedagon', 'wat-arun', 'potala-palace', 'space-needle', 'us-capitol'];
