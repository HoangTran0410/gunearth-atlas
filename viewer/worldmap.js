/**
 * A light flat map of the world on a 2D canvas (longitude and latitude as x and y): land as dots from tools/land.txt, areas on top.
 * No tiles and no library, so that the region and animal pages start at once.
 */
import { landSquares } from '../lib/area.js';
import { t } from './i18n.js';
import { el, json } from './ui.js';

const TILE = 30; // degrees: the dots are kept in pieces, so that only what is seen is drawn
const DOT = 0.74;
const tileOf = (lat, lon) => `${Math.floor(lon / TILE)},${Math.floor(lat / TILE)}`;
let squares = null;

export async function worldMap(host, { label, onPick, tip }) {
  squares ??= [...landSquares(await json('tools/land.txt'))];
  const canvas = el('canvas', { tabIndex: 0 });
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', `${label}. ${t('Arrows move, plus and minus zoom, Enter picks the middle.')}`);
  const bubble = el('div', { className: 'tip', hidden: true });
  const button = (text, name, run) => {
    const b = el('button', { type: 'button', className: 'tool', textContent: text, title: name, onclick: run });
    b.setAttribute('aria-label', name);
    return b;
  };
  const buttons = el('div', { className: 'mapbuttons' }, button('+', t('Zoom in'), () => zoom(1.6)), button('−', t('Zoom out'), () => zoom(1 / 1.6)), button('⊙', t('Show the whole world'), () => reset()));
  host.append(canvas, bubble, buttons);
  const g = canvas.getContext('2d');

  /** x, y = degrees at the left and top edge (x = longitude, y = -latitude), k = pixels per degree. */
  const view = { x: -180, y: -80, k: 1 };
  let shapes = [];
  let cells = null; // [[colour, Map tile -> Path2D]]
  let pin = null;
  let size = [0, 0];
  let waiting = 0;
  let framed = false;
  const land = new Map();
  const dot = (map, lat, lon) => {
    const key = tileOf(lat, lon);
    let p = map.get(key);
    if (!p) map.set(key, (p = new Path2D()));
    p.rect(lon - DOT / 2, -lat - DOT / 2, DOT, DOT);
  };
  for (const [lat, lon] of squares) dot(land, lat, lon);

  const least = () => Math.min(size[0] / 360, size[1] / 150);
  function clamp() {
    view.k = Math.max(least(), Math.min(48, view.k));
    const [w, h] = [size[0] / view.k, size[1] / view.k];
    view.x = w >= 360 ? -w / 2 : Math.max(-180, Math.min(180 - w, view.x));
    view.y = h >= 180 ? -h / 2 : Math.max(-90, Math.min(90 - h, view.y));
  }
  const redraw = () => (waiting ||= requestAnimationFrame(draw));
  function draw() {
    waiting = 0;
    if (!size[0]) return;
    const t0 = performance.now();
    const dpr = Math.min(2, devicePixelRatio || 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(dpr * view.k, 0, 0, dpr * view.k, -view.x * view.k * dpr, -view.y * view.k * dpr);
    const [x1, y1] = [view.x + size[0] / view.k, view.y + size[1] / view.k];
    const seen = (tiles) => {
      for (const [key, path] of tiles) {
        const [i, j] = key.split(',').map(Number);
        if ((i + 1) * TILE > view.x && i * TILE < x1 && -j * TILE > view.y && -(j + 1) * TILE < y1) g.fill(path);
      }
    };
    g.fillStyle = '#31545c';
    seen(land);
    for (const [colour, tiles] of cells ?? []) {
      g.fillStyle = colour;
      seen(tiles);
    }
    g.lineJoin = 'round';
    for (const s of shapes) {
      if (s.box[0] > x1 || s.box[2] < view.x || s.box[1] > y1 || s.box[3] < view.y) continue;
      if (s.fill) {
        g.fillStyle = s.fill;
        g.fill(s.path);
      }
      g.strokeStyle = s.stroke;
      g.lineWidth = (s.width ?? 1) / view.k;
      g.stroke(s.path);
    }
    const mark = (x, y, r) => {
      g.beginPath();
      g.arc(x, y, r / view.k, 0, 2 * Math.PI);
      g.lineWidth = 3 / view.k;
      g.strokeStyle = '#07131d';
      g.stroke();
      g.lineWidth = 1.5 / view.k;
      g.strokeStyle = '#fff';
      g.stroke();
    };
    if (pin) mark(pin[1], -pin[0], 7);
    if (document.activeElement === canvas && canvas.matches(':focus-visible')) mark(view.x + size[0] / view.k / 2, view.y + size[1] / view.k / 2, 4);
    api.lastDrawMs = performance.now() - t0;
  }

  const shapeOf = (s) => {
    const path = new Path2D();
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of s.area) {
      ring.forEach(([lat, lon], i) => {
        path[i ? 'lineTo' : 'moveTo'](lon, -lat);
        [box[0], box[1], box[2], box[3]] = [Math.min(box[0], lon), Math.min(box[1], -lat), Math.max(box[2], lon), Math.max(box[3], -lat)];
      });
      path.closePath();
    }
    return { ...s, path, box };
  };
  const at = (px, py) => [-(view.y + py / view.k), view.x + px / view.k]; // [lat, lon]
  const valid = ([lat, lon]) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  function zoom(f, px = size[0] / 2, py = size[1] / 2) {
    const [x, y] = [view.x + px / view.k, view.y + py / view.k];
    view.k = Math.max(least(), Math.min(48, view.k * f));
    [view.x, view.y] = [x - px / view.k, y - py / view.k];
    clamp();
    redraw();
  }
  function reset() {
    // wide screens show the whole world; a tall narrow one fills its height and can be dragged
    view.k = Math.max(least(), Math.min(size[0] / 220, size[1] / 140));
    [view.x, view.y] = [15 - size[0] / view.k / 2, -12 - size[1] / view.k / 2];
    clamp();
    redraw();
  }
  function move(dx, dy) {
    view.x -= dx / view.k;
    view.y -= dy / view.k;
    clamp();
    redraw();
  }

  new ResizeObserver(() => {
    const [w, h] = [host.clientWidth, host.clientHeight];
    if (!w || !h) return;
    const middle = size[0] && [view.x + size[0] / view.k / 2, view.y + size[1] / view.k / 2];
    size = [w, h];
    const dpr = Math.min(2, devicePixelRatio || 1);
    [canvas.width, canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
    if (!framed) {
      framed = true;
      reset();
      if (api.wanted) api.fit(api.wanted);
    } else if (middle) {
      [view.x, view.y] = [middle[0] - w / view.k / 2, middle[1] - h / view.k / 2];
      clamp();
      redraw();
    }
  }).observe(host);

  const fingers = new Map();
  let travel = 0;
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const say = (px, py) => {
    const where = at(px, py);
    const text = valid(where) ? tip?.(...where) : '';
    bubble.hidden = !text;
    if (!text) return;
    bubble.textContent = text;
    bubble.style.left = `${Math.min(px + 14, size[0] - bubble.offsetWidth - 6)}px`;
    bubble.style.top = `${Math.max(4, py - bubble.offsetHeight - 10)}px`;
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (!fingers.size) travel = 0;
    fingers.set(e.pointerId, local(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    const now = local(e);
    if (!was) return e.pointerType === 'mouse' && say(...now);
    const pair = () => {
      const [a, b] = [...fingers.values()];
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])];
    };
    const before = fingers.size === 2 && pair();
    fingers.set(e.pointerId, now);
    travel += Math.hypot(now[0] - was[0], now[1] - was[1]) + (before ? 10 : 0);
    bubble.hidden = true;
    if (before) {
      const after = pair();
      if (before[2] && after[2]) zoom(after[2] / before[2], after[0], after[1]);
      move(after[0] - before[0], after[1] - before[1]);
    } else move(now[0] - was[0], now[1] - was[1]);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (fingers.delete(e.pointerId) && !fingers.size && travel < 8) {
      const where = at(...local(e));
      if (!valid(where)) return;
      say(...local(e));
      onPick(...where);
    }
  });
  canvas.addEventListener('pointercancel', (e) => fingers.delete(e.pointerId));
  canvas.addEventListener('pointerleave', () => (bubble.hidden = true));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.0015), ...local(e));
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) move(...step);
    else if (e.key === '+' || e.key === '=') zoom(1.5);
    else if (e.key === '-') zoom(1 / 1.5);
    else if (e.key === 'Enter') onPick(...at(size[0] / 2, size[1] / 2));
    else return;
    e.preventDefault();
  });
  canvas.addEventListener('focus', redraw);
  canvas.addEventListener('blur', redraw);

  const api = {
    lastDrawMs: 0,
    wanted: null,
    setShapes(list) {
      shapes = list.map(shapeOf);
      redraw();
    },
    /** colour(lat, lon) -> the colour of that square of land, or nothing. */
    setCells(colour) {
      if (!colour) cells = null;
      else {
        const by = new Map();
        for (const [lat, lon] of squares) {
          const c = colour(lat, lon);
          if (!c) continue;
          if (!by.has(c)) by.set(c, new Map());
          dot(by.get(c), lat, lon);
        }
        cells = [...by];
      }
      redraw();
    },
    setPin(where) {
      pin = where;
      redraw();
    },
    /** Shows an area. */
    fit(area) {
      api.wanted = area;
      if (!size[0]) return;
      const pts = area.flat();
      const lats = pts.map((p) => p[0]);
      const lons = pts.map((p) => p[1]);
      const [w, e, s, n] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
      view.k = Math.max(least(), Math.min(24, (size[0] * 0.55) / Math.max(1, e - w), (size[1] * 0.55) / Math.max(1, n - s)));
      [view.x, view.y] = [(w + e) / 2 - size[0] / view.k / 2, -(s + n) / 2 - size[1] / view.k / 2];
      clamp();
      redraw();
    },
    reset,
    canvas,
  };
  return api;
}
