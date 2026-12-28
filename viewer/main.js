import { compile, liftOf, solidsOf, LIFT_K } from '../lib/compile.js';
import { validate } from '../lib/validate.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
if (!gl) $('errors').textContent = 'This browser has no WebGL 2.';

const VERT = `#version 300 es
in vec3 aPos; in vec2 aUV; in vec3 aNrm; in vec4 aCol; in vec3 aExt; in float aLift;
uniform vec2 uCam, uScale; uniform float uOrbit, uYaw, uPitch;
out vec2 vUV; out vec3 vCol; flat out vec3 vN; flat out vec3 vExt; flat out float vMat; out float vZ; out vec2 vG;
void main() {
  vec2 p; float d;
  if (uOrbit > 0.5) {
    float c = cos(uYaw), s = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
    vec2 q = vec2(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c);
    p = vec2(q.x, q.y * sp - aPos.z * cp) - uCam;
    d = (q.y * cp + aPos.z * sp) / 3000.0;
  } else {
    p = (aPos.xy - uCam) * (1.0 + aLift * ${LIFT_K});
    d = aLift / 500.0;
  }
  gl_Position = vec4(p * uScale * vec2(1.0, -1.0), -d, 1.0);
  vUV = aUV; vCol = aCol.rgb; vMat = aCol.a * 255.0; vN = aNrm; vExt = aExt; vZ = aPos.z; vG = aPos.xy;
}`;
// the patterns are the ones of lib/draw.js
const FRAG = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vCol; flat in vec3 vN; flat in vec3 vExt; flat in float vMat; in float vZ; in vec2 vG;
uniform float uAlpha, uGround; uniform vec2 uSize; out vec4 o;
float near(float v, float w) { float f = fract(v), e = fwidth(v); return (1.0 - smoothstep(w, w + e, min(f, 1.0 - f))) * clamp(1.4 - e * 2.0, 0.0, 1.0); }
void main() {
  if (uGround > 0.5) {
    bool in1 = abs(vG.x) < uSize.x * 0.5 && abs(vG.y) < uSize.y * 0.5;
    vec2 g = floor(vG / 10.0);
    o = vec4((in1 ? vec3(0.7, 0.675, 0.63) : vec3(0.49, 0.555, 0.42)) * (mod(g.x + g.y, 2.0) > 0.5 ? 0.97 : 1.0), 1.0);
    return;
  }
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
  o = vec4(vCol * f * lit * (0.86 + 0.14 * min(1.0, vZ / 6.0)), mix(1.0, uAlpha, smoothstep(2.0, 5.0, vZ)));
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
const prog = program();
const U = Object.fromEntries(['uCam', 'uScale', 'uOrbit', 'uYaw', 'uPitch', 'uAlpha', 'uGround', 'uSize'].map((n) => [n, gl.getUniformLocation(prog, n)]));

/** Triangles -> one vertex array. */
function upload(g, height) {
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

let model = null;
let mesh = null;
let solids = [];
let mode = 'orbit';
let zoom = 24;
let yaw = 0.6;
let pitch = 0.55;
let alpha = 1;
const me = { x: 0, y: 0 };
const keys = new Set();
let goal = null;

function show(m, name) {
  const e = validate(m);
  $('errors').textContent = e.join('\n');
  if (e.length) return;
  const g = compile(m, { wall: $('wall').value, roof: $('roof').value });
  free(mesh);
  mesh = upload(g, m.height);
  const fresh = model?.id !== m.id;
  model = m;
  solids = solidsOf(m);
  $('info').textContent = `${m.name}${name ? ` (${name})` : ''}\n${m.size[0]} x ${m.size[1]} m, ${m.height} m high\n${g.tris} triangles`;
  if (fresh) {
    Object.assign(me, { x: 0, y: m.size[1] / 2 + 8 });
    goal = null;
  }
}
const inside = (p, x, y) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
};
const blocked = (x, y) => solids.some((s) => [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([a, b]) => inside(s, x + a, y + b)));

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) [canvas.width, canvas.height] = [Math.round(w * dpr), Math.round(h * dpr)];
  if (mode === 'walk') {
    let dx = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    let dy = (keys.has('s') || keys.has('arrowdown')) - (keys.has('w') || keys.has('arrowup'));
    if (dx || dy) goal = null;
    else if (goal) {
      [dx, dy] = [goal.x - me.x, goal.y - me.y];
      if (Math.hypot(dx, dy) < 0.3) goal = null;
    }
    const l = Math.hypot(dx, dy);
    if (l > 0.01) {
      const v = (keys.has('shift') ? 30 : 8) * dt / l;
      if (!blocked(me.x + dx * v, me.y)) me.x += dx * v;
      if (!blocked(me.x, me.y + dy * v)) me.y += dy * v;
    }
  }
  const [a, b] = model ? [model.size[0] / 2, model.size[1] / 2] : [0, 0];
  const under = mode === 'walk' && model && Math.abs(me.x) < a + 1 && Math.abs(me.y) < b + 1;
  alpha += ((under ? 0.28 : 1) - alpha) * Math.min(1, dt * 8);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0.49, 0.555, 0.42, 1);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);
  const orbit = mode === 'orbit';
  let S = zoom;
  if (orbit && model) S = (Math.min(w / (Math.hypot(...model.size) * 1.15), h / (model.height * Math.cos(pitch) + Math.hypot(...model.size) * Math.sin(pitch) + 4)) * zoom) / 24;
  gl.uniform1f(U.uOrbit, orbit ? 1 : 0);
  gl.uniform1f(U.uYaw, yaw);
  gl.uniform1f(U.uPitch, pitch);
  gl.uniform2f(U.uScale, (2 * S) / w, (2 * S) / h);
  gl.uniform2f(U.uCam, orbit ? 0 : me.x, orbit ? (-(model?.height ?? 0) * Math.cos(pitch)) / 2 : me.y);
  gl.uniform2f(U.uSize, a * 2, b * 2);
  const put = (m, al, g = 0) => {
    gl.uniform1f(U.uAlpha, al);
    gl.uniform1f(U.uGround, g);
    gl.bindVertexArray(m.vao);
    gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  };
  put(ground, 1, 1);
  if (mesh && (orbit || alpha > 0.99)) put(mesh, 1);
  else if (mesh) {
    // see-through as one piece: first the depth, then only the nearest surface
    gl.colorMask(false, false, false, false);
    put(mesh, 1);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    put(mesh, alpha);
    gl.disable(gl.BLEND);
    gl.depthFunc(gl.LESS);
  }
  if (!orbit) {
    const ring = Array.from({ length: 14 }, (_, i) => [me.x + Math.cos((i / 14) * 6.2832) * 0.45, me.y + Math.sin((i / 14) * 6.2832) * 0.45]);
    const m = upload(flat(ring, 0.05, 0xe8792b), 10);
    if (!under) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    put(m, 1);
    free(m);
  }
}

function setMode(m) {
  mode = m;
  zoom = 24;
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  $('hint').textContent = m === 'walk' ? 'The game camera. Click to walk there, or WASD / arrows (Shift = fast). Wheel or pinch to zoom.' : 'Drag to turn. Wheel or pinch to zoom.';
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => setMode(b.dataset.mode);
canvas.addEventListener('keydown', (e) => { const k = e.key.toLowerCase(); if (/^(w|a|s|d|shift|arrow.*)$/.test(k)) { keys.add(k); e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
const zoomBy = (k) => (zoom = Math.max(mode === 'walk' ? 2 : 8, Math.min(200, zoom * k)));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
const fingers = new Map();
let gap = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, e);
  gap = 0;
  if (mode === 'walk' && fingers.size === 1) walkTo(e);
});
const walkTo = (e) => { const r = canvas.getBoundingClientRect(); goal = { x: me.x + (e.clientX - r.left - r.width / 2) / zoom, y: me.y + (e.clientY - r.top - r.height / 2) / zoom }; };
canvas.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  fingers.set(e.pointerId, e);
  if (fingers.size === 2) {
    const [p, q] = [...fingers.values()];
    const d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
    if (gap) zoomBy(d / gap);
    gap = d;
    goal = null;
  } else if (mode === 'orbit') {
    yaw -= (e.clientX - was.clientX) * 0.008;
    pitch = Math.max(0.05, Math.min(1.55, pitch + (e.clientY - was.clientY) * 0.006));
  } else walkTo(e);
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { fingers.delete(e.pointerId); gap = 0; });

// the chosen file is read again every second: edit it (or let an AI edit it) and watch
let current = '';
let text = '';
async function poll(force) {
  if (!current) return;
  const id = current;
  try {
    const r = await fetch(`../models/${encodeURIComponent(id)}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`models/${id}.json was not found`);
    const t = await r.text();
    if (id !== current || (t === text && !force)) return;
    text = t;
    show(JSON.parse(t));
  } catch (e) { $('errors').textContent = e.message; }
}
const local = /^(localhost|127\.|\[::1)/.test(location.hostname);
if (local) setInterval(() => document.hidden || poll(false), 1000);
$('pick').onchange = () => { current = $('pick').value; location.hash = current; poll(true); };
for (const id of ['wall', 'roof']) $(id).oninput = () => model && show(model);
async function open(file) {
  if (!file) return;
  current = '';
  try { show(JSON.parse(await file.text()), file.name); } catch (e) { $('errors').textContent = `${file.name}: ${e.message}`; }
}
$('file').onchange = (e) => open(e.target.files[0]);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });

const wantedId = decodeURIComponent(location.hash.slice(1));
const list = await fetch('../models/index.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ models: [] }));
const ids = list.models.map((m) => m.id);
if (/^[a-z0-9-]+$/.test(wantedId) && !ids.includes(wantedId)) list.models.push({ id: wantedId, name: wantedId });
for (const m of list.models) $('pick').add(new Option(m.name, m.id));
$('pick').value = wantedId || (ids.includes('eiffel-tower') ? 'eiffel-tower' : (ids[0] ?? ''));
current = $('pick').value;
setMode('orbit');
poll(true);
requestAnimationFrame(frame);
