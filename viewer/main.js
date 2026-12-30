import { compile, liftOf, solidsOf, LIFT_K } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { gallery } from './gallery.js';
import { countryOf } from './countries.js';
import { icon, paintIcons } from './icons.js';

const $ = (id) => document.getElementById(id);
paintIcons();
const canvas = $('c');
// see-through: the pictures need it, and in Orbit the page's backdrop shows round the ground
const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
if (!gl) $('errors').textContent = 'This browser has no WebGL 2.'; // the pictures still work

const VERT = `#version 300 es
in vec3 aPos; in vec2 aUV; in vec3 aNrm; in vec4 aCol; in vec3 aExt; in float aLift;
uniform vec2 uCam, uScale, uAt; uniform float uOrbit, uYaw, uPitch;
uniform vec3 uTarget; uniform vec4 uLens; // uLens: distance to the look-at point, focal length, near, far
out vec2 vUV; out vec3 vCol; flat out vec3 vN; flat out vec3 vExt; flat out float vMat; out float vZ; out vec2 vG;
void main() {
  if (uOrbit > 0.5) {
    // a real perspective camera that turns around uTarget: the far side is smaller
    float c = cos(uYaw), s = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
    vec3 r = aPos - uTarget;
    vec2 q = vec2(r.x * c - r.y * s, r.x * s + r.y * c);
    float w = uLens.x - (q.y * cp + r.z * sp), n = uLens.z, f = uLens.w;
    gl_Position = vec4(q.x * uLens.y * uScale.x, -(q.y * sp - r.z * cp) * uLens.y * uScale.y, (w * (f + n) - 2.0 * f * n) / (f - n), w);
  } else {
    // the game camera
    gl_Position = vec4((aPos.xy + uAt - uCam) * (1.0 + aLift * ${LIFT_K}) * uScale * vec2(1.0, -1.0), -aLift / 500.0, 1.0);
  }
  vUV = aUV; vCol = aCol.rgb; vMat = aCol.a * 255.0; vN = aNrm; vExt = aExt; vZ = aPos.z; vG = aPos.xy;
}`;
// the patterns are the ones of lib/draw.js
const FRAG = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vCol; flat in vec3 vN; flat in vec3 vExt; flat in float vMat; in float vZ; in vec2 vG;
uniform float uAlpha, uGround, uOrbit, uFade; uniform vec2 uSize; out vec4 o;
uniform vec3 uHole; uniform vec2 uMid; // uHole: clear radius, solid radius (px; 0 = fade everywhere), pass (0 all, 1 solid only, 2 see-through only)
float near(float v, float w) { float f = fract(v), e = fwidth(v); return (1.0 - smoothstep(w, w + e, min(f, 1.0 - f))) * clamp(1.4 - e * 2.0, 0.0, 1.0); }
void main() {
  if (uGround > 0.5) {
    bool in1 = abs(vG.x) < uSize.x * 0.5 && abs(vG.y) < uSize.y * 0.5;
    vec2 g = floor(vG / 10.0), e = fwidth(vG / 10.0);
    o = vec4((in1 ? vec3(0.7, 0.675, 0.63) : vec3(0.49, 0.555, 0.42)) * (mod(g.x + g.y, 2.0) > 0.5 && max(e.x, e.y) < 0.4 ? 0.97 : 1.0), 1.0);
    // Orbit: the ground is a round table that fades into the backdrop (colour times alpha, as the canvas wants it)
    if (uOrbit > 0.5) o *= 1.0 - smoothstep(uFade * 0.55, uFade, length(vG));
    return;
  }
  // only what is above the hero's head can be seen through
  float fade = uHole.y > 0.0 ? smoothstep(2.0, 3.0, vZ) * (1.0 - smoothstep(uHole.x, uHole.y, distance(gl_FragCoord.xy, uMid))) : smoothstep(2.0, 5.0, vZ);
  float al = mix(1.0, uAlpha, fade);
  if ((uHole.z == 1.0 && al < 0.995) || (uHole.z == 2.0 && al >= 0.995)) discard;
  float m = floor(vMat + 0.5), u = vUV.x, v = vUV.y, f = 1.0;
  if (m == 1.0) f = 1.0 - 0.14 * max(near(v / 0.9, 0.05), near(u / 1.8 + mod(floor(v / 0.9), 2.0) * 0.5, 0.025));
  else if (m == 2.0) f = 1.0 - 0.16 * max(near(v / 0.35, 0.09), near(u / 0.8 + mod(floor(v / 0.35), 2.0) * 0.5, 0.05));
  else if (m == 3.0) f = 1.0 - 0.2 * near(v / 0.7, 0.12) - 0.08 * near(u / 0.7, 0.1);
  else if (m == 4.0 && vN.z < 0.9) {
    float n = max(1.0, floor(vExt.x / 3.2 + 0.5)); vec2 w = fract(vec2(u / max(vExt.x, 0.1) * n, v / vExt.y));
    f = w.x > 0.28 && w.x < 0.72 && w.y > 0.28 && w.y < 0.78 ? 0.42 : w.y < 0.05 ? 0.88 : 1.0;
  } else if (m == 5.0) f = max(near(u / 2.0, 0.04), near(v / vExt.y, 0.05)) > 0.5 ? 0.72 : 1.04 + 0.1 * sin(v * 0.35 + u * 0.2);
  else if (m == 8.0) f = 1.0 - 0.2 * near(u / 0.5, 0.08);
  else if (m == 9.0) f = 0.92 + 0.08 * sin(u * 2.1) * sin(v * 1.7);
  float lit = 0.58 + 0.46 * max(0.0, dot(vN, vec3(-0.48, -0.56, 0.68)));
  o = vec4(vCol * f * lit * (0.86 + 0.14 * min(1.0, vZ / 6.0)), al);
}`;
function program() {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const h = gl.createShader(t);
    gl.shaderSource(h, s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  return p;
}
const prog = gl && program();
const U = gl && Object.fromEntries(['uCam', 'uScale', 'uOrbit', 'uYaw', 'uPitch', 'uAlpha', 'uGround', 'uSize', 'uTarget', 'uLens', 'uHole', 'uMid', 'uAt', 'uFade'].map((n) => [n, gl.getUniformLocation(prog, n)]));

/** Triangles -> one vertex array. */
function upload(g, height) {
  if (!gl) return null;
  const n = g.pos.length / 3;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bufs = [];
  const attr = (name, data, size, type = gl.FLOAT, norm = false) => {
    const b = gl.createBuffer();
    bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const l = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, size, type, norm, 0, 0);
  };
  const col = new Uint8Array(n * 4);
  const lift = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    col.set([g.col[i] >> 16, (g.col[i] >> 8) & 255, g.col[i] & 255, g.mat[i]], i * 4);
    lift[i] = liftOf(g.pos[i * 3 + 2], height);
  }
  attr('aPos', g.pos, 3);
  attr('aUV', g.uv, 2);
  attr('aNrm', g.nrm, 3);
  attr('aExt', g.ext, 3);
  attr('aCol', col, 4, gl.UNSIGNED_BYTE, true);
  attr('aLift', lift, 1);
  const e = gl.createBuffer();
  bufs.push(e);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
  return { vao, bufs, count: g.idx.length };
}
const free = (m) => { if (m) { gl.deleteVertexArray(m.vao); m.bufs.forEach((b) => gl.deleteBuffer(b)); } };
const flat = (pts, z, c) => ({ pos: Float32Array.from(pts.flatMap((p) => [...p, z])), uv: new Float32Array(pts.length * 2), nrm: Float32Array.from(pts.flatMap(() => [0, 0, 1])), ext: new Float32Array(pts.length * 3), col: new Uint32Array(pts.length).fill(c), mat: new Uint8Array(pts.length), idx: Uint32Array.from(pts.slice(2).flatMap((_, i) => [0, i + 1, i + 2])) });
const ground = upload(flat([[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]], 0, 0), 10);

const hero = upload(flat(Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * 6.2832) * 0.45, Math.sin((i / 14) * 6.2832) * 0.45]), 0.05, 0xe8792b), 10);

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
const placeOf = () => model && (home?.places.find((p) => p.id === model.id) ?? home?.places.find((p) => p.model === model.id));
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
  $('title').textContent = m.name;
  $('sub').textContent = [file, place?.vi, place && countryOf(place.id)?.[0]].filter(Boolean).join(' · ');
  $('info').replaceChildren(...[['ruler', 'Footprint', `${m.size[0]} x ${m.size[1]} m`], ['height', 'Height', `${m.height} m`], ['mesh', 'Triangles', tris.toLocaleString('en')]].map(([i, label, value]) => {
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
  $('hint').textContent = HINT[m];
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
const paths = new Map(); // id -> file, when the index says where it is
let current = '';
let text = '';
async function poll(force) {
  if (!current) return;
  const id = current;
  try {
    const file = paths.get(id) ?? `models/${encodeURIComponent(id)}.json`;
    const r = await fetch(`../${file}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${file} was not found`);
    const t = await r.text();
    if (id !== current || (t === text && !force)) return;
    text = t;
    show(JSON.parse(t));
  } catch (e) { $('errors').textContent = e.message; }
  if (id !== current) return;
  $('busy').hidden = true;
  if (!model) $('title').textContent = 'Model not shown';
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
  if (grid) document.title = 'Tessrift landmarks';
}
function forget() {
  free(mesh);
  [mesh, model, fit, text] = [null, null, null, ''];
  $('info').replaceChildren();
  $('errors').textContent = $('sub').textContent = '';
  $('title').textContent = 'Model';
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
$('file').onchange = (e) => { open(e.target.files[0]); e.target.value = ''; };
$('browse').onclick = () => $('file').click();
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });

/** index/places.json: one short row a place, by cell. Everything else of a place is read when it is opened (map.js). */
const loadPlaces = () =>
  fetch('../index/places.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then(({ cells }) => Object.entries(cells).flatMap(([cell, rows]) => rows.map(([id, name, vi, lat, lon, h, model]) => ({ id, name, vi, lat, lon, h, model: model || id, done: !!model, cell }))))
    .catch(() => []);
const list = { models: [] };
let asked = null;
/** The list of the models: asked for when a model or the pictures are shown, not by the map. */
const loadModels = () =>
  (asked ??= fetch('../models/index.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((l) => {
      list.models = l.models;
      for (const m of l.models) paths.set(m.id, m.path);
      return l.models;
    })
    .catch(() => ((asked = null), [])));

/** "#<id>" = that model, nothing = the grid. */
async function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!/^[a-z0-9-]+$/.test(id)) {
    const back = current;
    current = '';
    page(true);
    home.enter();
    document.querySelector(`#grid a[href="#${back}"]`)?.focus();
    return;
  }
  await loadModels();
  if (decodeURIComponent(location.hash.slice(1)) !== id) return; // gone on while it loaded
  page(false);
  if (id !== current) {
    forget();
    current = id;
    setMode('orbit');
    $('busy').hidden = false;
    poll(true);
  }
  document.title = `${list.models.find((m) => m.id === id)?.name ?? id} · Tessrift landmarks`;
  canvas.focus();
}
// a file opened from the first page leaves the address as it was: no hashchange would bring the page back
$('all').onclick = () => (location.hash ? (location.hash = '') : route());

if (thumbs) {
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
} else {
  home = gallery(loadPlaces, loadModels);
  await home.ready;
  $('onmap').onclick = async () => {
    const place = placeOf();
    location.hash = '';
    await new Promise((done) => addEventListener('hashchange', done, { once: true }));
    home.compare(place);
  };
  addEventListener('hashchange', route);
  route();
  requestAnimationFrame(frame);
}
