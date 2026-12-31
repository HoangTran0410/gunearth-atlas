import { compile } from '../lib/compile.js';
import { $ } from './ui.js';

/** A model standing on the map: a MapLibre custom layer, true metres, stretched to the size of its place. */
export function modelLayer(model, place, merc) {
  const g = compile(model, { wall: place.wall ?? $('wall').value, roof: place.roof ?? $('roof').value });
  const [sx, sy, sz] = [place.size[0] / model.size[0], place.size[1] / model.size[1], (place.h || model.height) / model.height];
  const [c, s] = [Math.cos((place.turn * Math.PI) / 180), Math.sin((place.turn * Math.PI) / 180)];
  const n = g.pos.length / 3;
  const pos = new Float32Array(n * 3);
  const col = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    // metres east, south, up: +y of a model and of the map both point down the screen
    const [x, y, z] = [g.pos[i * 3] * sx, g.pos[i * 3 + 1] * sy, g.pos[i * 3 + 2] * sz];
    pos.set([x * c - y * s, x * s + y * c, z], i * 3);
    const [nx, ny, nz] = [g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]];
    const lit = 0.62 + 0.42 * Math.max(0, -0.48 * (nx * c - ny * s) - 0.56 * (nx * s + ny * c) + 0.68 * nz);
    col.set([16, 8, 0].map((b) => Math.min(255, ((g.col[i] >> b) & 255) * lit)), i * 3);
  }
  let prog, vao, loc, bufs;
  return {
    id: 'landmark',
    type: 'custom',
    renderingMode: '3d',
    onAdd(_, gl) {
      prog = gl.createProgram();
      for (const [type, src] of [
        [gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec3 p; layout(location=1) in vec3 c; uniform mat4 m; out vec3 v; void main() { v = c; gl_Position = m * vec4(p, 1.0); }'],
        [gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; in vec3 v; out vec4 o; void main() { o = vec4(v, 1.0); }'],
      ]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        gl.attachShader(prog, sh);
      }
      gl.linkProgram(prog);
      loc = gl.getUniformLocation(prog, 'm');
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      bufs = [pos, col, g.idx].map(() => gl.createBuffer());
      [pos, col].forEach((data, i) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i]);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, i ? gl.UNSIGNED_BYTE : gl.FLOAT, !!i, 0, 0);
      });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs[2]);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    },
    render(gl, args) {
      // zoomed far out the map is a globe: a building is smaller than a pixel there
      if (args.defaultProjectionData.projectionTransition > 0) return;
      const m = args.defaultProjectionData.mainMatrix;
      const k = merc.scale;
      const out = new Float32Array(16);
      for (let r = 0; r < 4; r++) {
        out[r] = m[r] * k;
        out[4 + r] = m[4 + r] * k;
        out[8 + r] = m[8 + r] * k;
        out[12 + r] = m[r] * merc.x + m[4 + r] * merc.y + m[12 + r];
      }
      gl.useProgram(prog);
      gl.uniformMatrix4fv(loc, false, out);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, g.idx.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
    onRemove(_, gl) {
      gl.deleteProgram(prog);
      gl.deleteVertexArray(vao);
      bufs.forEach((b) => gl.deleteBuffer(b));
    },
  };
}
/** Web Mercator, 0 to 1, and the size of one metre there. */
export const mercator = (lat, lon) => ({ x: (lon + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI), scale: 1 / (40075016.69 * Math.cos((lat * Math.PI) / 180)) });
