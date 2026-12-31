/** One model in 3D: the camera, walking, the pointer and the keys, and the file read again while it is edited. */
import { compile, liftOf, solidsOf } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { countryOf } from './countries.js';
import { canvas, gl, prog, U, upload, free, ground, hero } from './gl.js';
import { countryName, lang, nameOf, otherName, t } from './i18n.js';
import { icon } from './icons.js';
import { list, loadModels, paths } from './data.js';
import { $ } from './ui.js';

let home = null; // the first page: map and pictures
let model = null;
let mesh = null;
let points = null; // the vertices, to frame the model
let solids = [];
let mode = 'orbit';
let zoom = 24;
let yaw = 0.6;
let pitch = 0.55;
let alpha = 1;
const me = { x: 0, y: 0 }; // the hero (Walk)
const eye = { x: 0, y: 0 }; // the camera (Pan)
const FOCAL = 1 / Math.tan((38 * Math.PI) / 360); // 38 degrees from top to bottom
let fit = null; // { at: [x, y, z], dist } of the orbit camera; null = frame the model again
let shift = [0, 0, 0]; // how far the look-at point was dragged from there
// ?thumbs: the page only draws pictures for the grid (tools/thumbs.mjs calls window.thumbnail)
const thumbs = new URLSearchParams(location.search).has('thumbs');
const keys = new Set(); // e.code of the keys that are held
let goal = null;

/** Screen right and screen down of the orbit camera, as directions in the model. */
const axes = () => {
  const [c, s, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return { right: [c, -s, 0], down: [s * sp, c * sp, -cp], back: [s * cp, c * cp, sp] };
};
const dot = (a, b, c, v) => a * v[0] + b * v[1] + c * v[2];

/** Look-at point and distance that put every vertex inside the picture, in the middle. */
function frameModel(w, h) {
  const { right, down, back } = axes();
  const at = [0, 0, model.height / 2];
  const M = thumbs ? 0.94 : 0.86; // part of the picture that may be used
  let dist = 1;
  for (let pass = 0; pass < 4; pass++) {
    dist = 1;
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, z] = [points[i] - at[0], points[i + 1] - at[1], points[i + 2] - at[2]];
      dist = Math.max(dist, dot(x, y, z, back) + (FOCAL * Math.max(Math.abs(dot(x, y, z, down)), (Math.abs(dot(x, y, z, right)) * h) / w)) / M);
    }
    if (pass === 3) break;
    let [top, low] = [Infinity, -Infinity];
    for (let i = 0; i < points.length; i += 3) {
      const [x, y, z] = [points[i] - at[0], points[i + 1] - at[1], points[i + 2] - at[2]];
      const v = dot(x, y, z, down) / (dist - dot(x, y, z, back));
      [top, low] = [Math.min(top, v), Math.max(low, v)];
    }
    for (let k = 0; k < 3; k++) at[k] += down[k] * ((top + low) / 2) * dist;
  }
  if (!thumbs) {
    // the dock (camera buttons and hint) covers the bottom of the picture: frame the model in what is left above it
    const pad = $('dock').offsetHeight + 16;
    const far = (dist * h) / Math.max(h / 2, h - pad);
    for (let k = 0; k < 3; k++) at[k] += (down[k] * pad * far) / (FOCAL * h);
    dist = far;
  }
  return { at, dist, size: `${w}x${h}` };
}

/** The place a model stands at: its own, else the first that uses it. */
export const placeOf = () => model && (home?.places.find((p) => p.id === model.id) ?? home?.places.find((p) => p.model === model.id));
function show(m, name) {
  const e = validate(m);
  $('errors').textContent = e.join('\n');
  if (e.length) return;
  const g = compile(m, { wall: $('wall').value, roof: $('roof').value });
  free(mesh);
  mesh = upload(g, m.height);
  points = g.pos;
  const fresh = model?.id !== m.id;
  model = m;
  solids = solidsOf(m);
  $('onmap').hidden = !placeOf();
  describe(m, name, g.tris);
  if (fresh) {
    Object.assign(me, { x: 0, y: m.size[1] / 2 + 8 });
    // models walked under or through ("open") have no rooms
    $('rooms').checked = !m.open;
    setMode(mode);
  }
}
/** The name, place and numbers of the shown model in the side panel. */
function describe(m, file, tris) {
  const place = placeOf();
  $('title').textContent = nameOf(place?.model === place?.id && place?.id === m.id ? place : m);
  $('sub').textContent = [file, place && place.id === m.id && otherName(place), place && countryName(countryOf(place.id)?.[0])].filter(Boolean).join(' · ');
  $('info').replaceChildren(...[['ruler', t('Footprint'), `${m.size[0]} x ${m.size[1]} m`], ['height', t('Height'), `${m.height} m`], ['mesh', t('Triangles'), tris.toLocaleString(lang)]].map(([i, label, value]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.append(icon(i), label);
    row.append(dt, Object.assign(document.createElement('dd'), { textContent: value }));
    return row;
  }));
}
const inside = (p, x, y) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
};
const blocked = (x, y) => solids.some((s) => [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => inside(s, x + a, y + b)));

/** Moves the hero by (dx, dy) metres. With walls on he slides along them; a hero already inside one walks freely until he is out. */
function walk(dx, dy) {
  const steps = Math.ceil(Math.hypot(dx, dy) / 0.25);
  for (let n = 0; n < steps; n++) {
    const [x, y] = [dx / steps, dy / steps];
    if (!$('walls').checked || blocked(me.x, me.y)) {
      me.x += x;
      me.y += y;
      continue;
    }
    // straight on, else turned away from the wall little by little (shorter the more it turns)
    for (const t of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.45, -1.45]) {
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const [nx, ny] = [me.x + (x * c - y * s) * c, me.y + (x * s + y * c) * c];
      if (blocked(nx, ny)) continue;
      [me.x, me.y] = [nx, ny];
      break;
    }
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  // a pause (hidden tab, slow frame) must not turn into one long step
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (gl && canvas.clientWidth) render(dt);
}
function render(dt) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) [canvas.width, canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (mode !== 'orbit') {
    const who = mode === 'walk' ? me : eye;
    let dx = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
    let dy = (keys.has('KeyS') || keys.has('ArrowDown')) - (keys.has('KeyW') || keys.has('ArrowUp'));
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (dx || dy) goal = null;
    else if (goal) {
      [dx, dy] = [goal.x - me.x, goal.y - me.y];
      if (Math.hypot(dx, dy) < 0.3) goal = null;
    }
    const l = Math.hypot(dx, dy);
    if (l > 0.01) {
      // Pan crosses the same number of pixels a second at every zoom
      const v = ((mode === 'walk' ? (fast ? 30 : 8) : (fast ? 1200 : 400) / zoom) * dt) / l;
      if (mode === 'walk') walk(dx * v, dy * v);
      else [who.x, who.y] = [who.x + dx * v, who.y + dy * v];
    }
  }
  draw(dt);
}
function draw(dt) {
  const dpr = canvas.width / canvas.clientWidth;
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  const [a, b] = model ? [model.size[0] / 2, model.size[1] / 2] : [0, 0];
  const orbit = mode === 'orbit';
  const rooms = $('rooms').checked;
  // with rooms the whole roof goes when the hero is at the building; without, only a soft circle around him
  const under = mode === 'walk' && model && Math.abs(me.x) < a + 1 && Math.abs(me.y) < b + 1;
  alpha += ((rooms && under ? 0.28 : 1) - alpha) * Math.min(1, dt * 8);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(...(thumbs || orbit ? [0, 0, 0, 0] : [0.49, 0.555, 0.42, 1]));
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);
  gl.uniform1f(U.uOrbit, orbit ? 1 : 0);
  gl.uniform1f(U.uYaw, yaw);
  gl.uniform1f(U.uPitch, pitch);
  if (orbit) {
    if (model && fit?.size !== `${w}x${h}`) fit = frameModel(w, h);
    const dist = ((fit?.dist ?? 100) * 24) / zoom;
    const target = [0, 1, 2].map((k) => (fit?.at[k] ?? 0) + shift[k]);
    target[2] = Math.max(target[2], 3 - dist * Math.sin(pitch)); // the camera stays 3 m above the ground
    gl.uniform3f(U.uTarget, ...target);
    gl.uniform4f(U.uLens, dist, FOCAL, Math.min(2, dist * 0.05), dist + 8000); // near is closer than the ground can be
    gl.uniform2f(U.uScale, h / w, 1);
  } else gl.uniform2f(U.uScale, (2 * zoom) / w, (2 * zoom) / h);
  const cam = mode === 'walk' ? me : eye;
  gl.uniform2f(U.uCam, cam.x, cam.y);
  gl.uniform2f(U.uSize, a * 2, b * 2);
  gl.uniform1f(U.uFade, Math.max(a, b, (model?.height ?? 0) / 4) * 2.2 + 26);
  gl.uniform2f(U.uMid, canvas.width / 2, canvas.height / 2);
  // about 9 m clear and solid again at 16 m, but never more than a part of a small screen
  const clear = mode === 'walk' && !rooms ? Math.min(9 * zoom, Math.min(w, h) * 0.25) * dpr : 0;
  const put = (m, al, g = 0, pass = 0) => {
    gl.uniform1f(U.uAlpha, al);
    gl.uniform1f(U.uGround, g);
    gl.uniform3f(U.uHole, clear, (clear * 16) / 9, pass);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  };
  // the ground writes no depth, so floors at z = 0 do not flicker against it
  gl.depthMask(false);
  if (!thumbs) put(ground, 1, 1);
  gl.depthMask(true);
  const al = clear ? 0.18 : alpha;
  if (mesh && al > 0.99) put(mesh, 1);
  else if (mesh) {
    // the solid part first; then see-through as one piece: its depth, then only the nearest surface
    put(mesh, al, 0, 1);
    gl.colorMask(false, false, false, false);
    put(mesh, al, 0, 2);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    put(mesh, al, 0, 2);
    gl.disable(gl.BLEND);
    gl.depthFunc(gl.LESS);
  }
  if (mode === 'walk') {
    gl.disable(gl.DEPTH_TEST);
    gl.uniform2f(U.uAt, me.x, me.y);
    put(hero, 1);
    gl.uniform2f(U.uAt, 0, 0);
  }
}

const HINT = {
  orbit: 'Drag to turn. Right-drag, Shift+drag or two fingers to move. Wheel or pinch to zoom.',
  walk: 'The game camera. Click to walk there, or WASD / arrows (Shift = fast). Wheel or pinch to zoom.',
  pan: 'The game camera, no hero. Drag, or WASD / arrows (Shift = fast). Wheel or pinch to zoom.',
};
function setMode(m) {
  mode = m;
  zoom = 24;
  goal = null;
  keys.clear();
  fit = null;
  shift = [0, 0, 0];
  Object.assign(eye, { x: 0, y: 0 });
  // Pan starts with the whole footprint on the screen
  if (m === 'pan' && model) zoom = Math.max(2, Math.min(24, Math.min(canvas.clientWidth, canvas.clientHeight) / (Math.max(...model.size) * 1.5)));
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  $('walking').hidden = m !== 'walk';
  document.body.dataset.cam = m;
  $('hint').textContent = t(HINT[m]);
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => { setMode(b.dataset.mode); canvas.focus(); };
// Keys are read from the whole window, by their place on the keyboard (e.code): an input method (Vietnamese Telex turns W into "ư")
// gives keydown and keyup different e.key, and the key would stay held for ever.
const MOVE = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/;
const typing = (t) => t?.matches?.('select, textarea, input:not([type=checkbox], [type=color], [type=file], [type=range], [type=button])');
const release = () => keys.clear();
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') document.body.classList.add('tabbing');
  // macOS sends no keyup for a key released while Cmd is down, so shortcuts are never held
  if (e.ctrlKey || e.metaKey || e.altKey) return release();
  if (!MOVE.test(e.code) || typing(e.target) || mode === 'orbit' || document.body.classList.contains('gallery')) return;
  keys.add(e.code);
  goal = null;
  e.preventDefault();
});
addEventListener('keyup', (e) => (/^(Meta|Control|Alt)/.test(e.code) ? release() : keys.delete(e.code)));
addEventListener('blur', release);
addEventListener('focusin', (e) => typing(e.target) && release());
document.addEventListener('visibilitychange', () => {
  release();
  goal = null;
  fingers.clear();
});
const zoomBy = (k) => (zoom = Math.max(mode === 'orbit' ? 8 : 2, Math.min(200, zoom * k)));
$('zin').onclick = () => zoomBy(1.3);
$('zout').onclick = () => zoomBy(1 / 1.3);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
/** Drags the picture by (dx, dy) screen pixels: what was under the pointer stays under it. */
function drag(dx, dy) {
  if (mode === 'pan') {
    eye.x -= dx / zoom;
    eye.y -= dy / zoom;
  } else if (mode === 'orbit' && fit) {
    const { right, down } = axes();
    const m = (2 * ((fit.dist * 24) / zoom)) / (FOCAL * canvas.clientHeight); // metres a pixel at the look-at point
    for (let k = 0; k < 3; k++) shift[k] -= (right[k] * dx + down[k] * dy) * m;
  }
}
const fingers = new Map();
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  document.body.classList.remove('tabbing');
  canvas.focus();
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, e);
  if (mode === 'walk' && fingers.size === 1) walkTo(e);
});
const walkTo = (e) => { const r = canvas.getBoundingClientRect(); goal = { x: me.x + (e.clientX - r.left - r.width / 2) / zoom, y: me.y + (e.clientY - r.top - r.height / 2) / zoom }; };
/** Middle of the two fingers and the gap between them. */
const pair = () => {
  const [p, q] = [...fingers.values()];
  return [(p.clientX + q.clientX) / 2, (p.clientY + q.clientY) / 2, Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY)];
};
canvas.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  // a button released where the page could not see it: do not keep following the mouse
  if (e.pointerType === 'mouse' && !e.buttons) return fingers.delete(e.pointerId);
  const before = fingers.size === 2 && pair();
  fingers.set(e.pointerId, e);
  const [dx, dy] = [e.clientX - was.clientX, e.clientY - was.clientY];
  if (before) {
    const [x, y, gap] = pair();
    if (before[2] && gap) zoomBy(gap / before[2]);
    drag(x - before[0], y - before[1]);
    goal = null;
  } else if (mode === 'walk') walkTo(e);
  else if (mode === 'pan' || e.shiftKey || e.buttons & 6) drag(dx, dy);
  else {
    yaw -= dx * 0.008;
    pitch = Math.max(0.05, Math.min(1.55, pitch + dy * 0.006));
  }
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => fingers.delete(e.pointerId));

// the chosen file is read again every second: edit it (or let an AI edit it) and watch
let current = '';
let text = '';
async function poll(force) {
  if (!current) return;
  const id = current;
  try {
    const file = paths.get(id) ?? `models/${encodeURIComponent(id)}.json`;
    const r = await fetch(`../${file}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(t('{file} was not found', { file }));
    const body = await r.text();
    if (id !== current || (body === text && !force)) return;
    text = body;
    show(JSON.parse(body));
  } catch (e) { $('errors').textContent = e.message; }
  if (id !== current) return;
  $('busy').hidden = true;
  if (!model) $('title').textContent = t('Model not shown');
}
const local = /^(localhost|127\.|\[::1)/.test(location.hostname);
if (local) setInterval(() => document.hidden || document.body.classList.contains('gallery') || poll(false), 1000);
for (const id of ['wall', 'roof']) $(id).oninput = () => model && show(model);
/** The grid and the model are two pages of one document. */
function page(grid) {
  document.body.classList.toggle('gallery', grid);
  $('busy').hidden = true;
  keys.clear();
  goal = null;
  fingers.clear();
  if (grid) document.title = t('Globe atlas');
}
function forget() {
  free(mesh);
  [mesh, model, fit, text] = [null, null, null, ''];
  $('info').replaceChildren();
  $('errors').textContent = $('sub').textContent = '';
  $('title').textContent = t('Model');
  $('onmap').hidden = true;
}
async function open(file) {
  if (!file) return;
  current = '';
  forget();
  page(false);
  try { show(JSON.parse(await file.text()), file.name); } catch (e) { $('errors').textContent = `${file.name}: ${e.message}`; }
  canvas.focus();
}
export { open as openFile };


let asking = '';
/** "#/landmarks/<id>": that model. */
export async function openModel(id) {
  asking = id;
  await loadModels();
  if (asking !== id) return; // gone on while it loaded
  page(false);
  if (id !== current) {
    forget();
    current = id;
    setMode('orbit');
    $('busy').hidden = false;
    poll(true);
  }
  document.title = `${list.models.find((m) => m.id === id)?.name ?? id} · ${t('Globe atlas')}`;
  canvas.focus();
}
/** Back to the first page. Returns the model that was open. */
export function closeModel() {
  const back = current;
  asking = current = '';
  keys.clear();
  goal = null;
  fingers.clear();
  return back;
}

export function init(places) {
  home = places;
  requestAnimationFrame(frame);
}

/** ?thumbs: the page only draws pictures for the grid (tools/thumbs.mjs calls window.thumbnail). */
export async function thumbnails() {
  await loadModels();
  page(false);
  document.body.classList.add('thumbs');
  /** A webp of one model, at most `max` bytes, as a data URL. */
  window.thumbnail = async (id, w, h, max) => {
    const m = await (await fetch(`../${paths.get(id) ?? `models/${id}.json`}`, { cache: 'no-store' })).json();
    forget();
    mode = 'orbit';
    show(m);
    if (!mesh) throw new Error($('errors').textContent);
    // 3/4 view of the front
    [yaw, pitch, zoom] = [m.front === '+x' ? 0.97 : 0.6, 0.42, 24];
    fit = null;
    // a fixed size: with the size left to the page, every picture made the canvas twice as big, and after eight it was out of frame
    Object.assign(canvas.style, { width: '800px', height: '600px' });
    [canvas.width, canvas.height] = [1600, 1200];
    draw(0);
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const pen = small.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(canvas, 0, 0, w, h);
    let url = '';
    for (let q = 0.85; q > 0.2; q -= 0.08) {
      url = small.toDataURL('image/webp', q);
      if ((url.length - url.indexOf(',') - 1) * 0.75 <= max) break;
    }
    return url;
  };
}
