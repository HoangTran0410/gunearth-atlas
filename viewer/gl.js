/** The WebGL side of the model view: the shaders, and triangles to vertex arrays. */
import { liftOf, LIFT_K } from '../lib/compile.js';
import { t } from './i18n.js';
import { $ } from './ui.js';

export const canvas = $('c');
// see-through: the pictures need it, and in Orbit the page's backdrop shows round the ground
export const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
if (!gl) $('errors').textContent = t('This browser has no WebGL 2.'); // the pictures still work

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
export const prog = gl && program();
export const U = gl && Object.fromEntries(['uCam', 'uScale', 'uOrbit', 'uYaw', 'uPitch', 'uAlpha', 'uGround', 'uSize', 'uTarget', 'uLens', 'uHole', 'uMid', 'uAt', 'uFade'].map((n) => [n, gl.getUniformLocation(prog, n)]));

/** Triangles -> one vertex array. */
export function upload(g, height) {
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
export const free = (m) => { if (m) { gl.deleteVertexArray(m.vao); m.bufs.forEach((b) => gl.deleteBuffer(b)); } };
const flat = (pts, z, c) => ({ pos: Float32Array.from(pts.flatMap((p) => [...p, z])), uv: new Float32Array(pts.length * 2), nrm: Float32Array.from(pts.flatMap(() => [0, 0, 1])), ext: new Float32Array(pts.length * 3), col: new Uint32Array(pts.length).fill(c), mat: new Uint8Array(pts.length), idx: Uint32Array.from(pts.slice(2).flatMap((_, i) => [0, i + 1, i + 2])) });
export const ground = upload(flat([[-3000, -3000], [3000, -3000], [3000, 3000], [-3000, 3000]], 0, 0), 10);

export const hero = upload(flat(Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * 6.2832) * 0.45, Math.sin((i / 14) * 6.2832) * 0.45]), 0.05, 0xe8792b), 10);
