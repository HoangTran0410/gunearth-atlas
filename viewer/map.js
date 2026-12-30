/**
 * The world map: places of the repo, any building can be picked to start a new model, and a model can stand on the map at true size.
 * MapLibre GL is vendored (vendor/maplibre), tiles and style come from OpenFreeMap (no key). Every text from the map reaches the page as
 * textContent only.
 */
import { AttributionControl, Map as MapLibre, NavigationControl, setWorkerUrl } from './vendor/maplibre/maplibre-gl.js';
import { compile, LIFT_K } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { aiPrompt, cellOf, cleanName, corners, measure, placesRow, slug, starterModel } from './geo.js';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
// public domain aerial photos, 1 m, United States only
const AERIAL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';
const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(Boolean));
  return e;
};
const empty = { type: 'FeatureCollection', features: [] };

/** The building alone, as large as fits, standing on the lower edge, with a thin light rim so that a dark one shows on any map. */
function drawTrimmed(g, img, w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
  const p = c.getContext('2d', { willReadFrequently: true });
  p.drawImage(img, 0, 0);
  const d = p.getImageData(0, 0, c.width, c.height).data;
  let [x0, y0, x1, y1] = [c.width, c.height, 0, 0];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 40) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  if (x1 <= x0) return;
  const k = Math.min((w - 8) / (x1 - x0), (h - 8) / (y1 - y0));
  const [tw, th] = [(x1 - x0) * k, (y1 - y0) * k];
  g.shadowColor = '#fff';
  g.shadowBlur = 3;
  for (let i = 0; i < 3; i++) g.drawImage(img, x0, y0, x1 - x0, y1 - y0, (w - tw) / 2, h - 4 - th, tw, th);
}

/** The picture of a marker: the building itself, or the orange "?" of a place that waits for a model. */
function markerCanvas(img) {
  const [w, h] = img === 'wanted' ? [52, 64] : [112, 96];
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  g.lineWidth = 4;
  if (img === 'wanted') {
    g.fillStyle = '#d9641e';
    g.strokeStyle = '#fff';
    g.beginPath();
    g.moveTo(26, 62);
    g.bezierCurveTo(-8, 30, 6, 2, 26, 2);
    g.bezierCurveTo(46, 2, 60, 30, 26, 62);
    g.fill();
    g.stroke();
    g.fillStyle = '#fff';
    g.font = 'bold 30px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('?', 26, 36);
  } else {
    if (img) drawTrimmed(g, img, w, h);
  }
  return g.getImageData(0, 0, w, h);
}

/** A model standing on the map: a MapLibre custom layer, true metres, stretched to the size of its place. */
function modelLayer(model, place, merc) {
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
const mercator = (lat, lon) => ({ x: (lon + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI), scale: 1 / (40075016.69 * Math.cos((lat * Math.PI) / 180)) });

const inRing = (ring, [x, y]) => {
  let r = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) r = !r;
  return r;
};
const outers = (g) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : []);
const boxOf = (ring) => ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
/** True when a corner of one ring lies on an edge of the other (within half a metre): pieces of one building, not neighbours across a yard. */
function touch(a, b) {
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
const middle = (ring) => { const [a, b, c, d] = boxOf(ring); return [(a + c) / 2, (b + d) / 2]; };

export async function createMap({ places, loadModels }) {
  document.head.append(el('link', { rel: 'stylesheet', href: 'vendor/maplibre/maplibre-gl.css' }));
  setWorkerUrl(new URL('./vendor/maplibre/maplibre-gl-worker.js', import.meta.url).href);
  const res = await fetch(STYLE).catch(() => null);
  if (!res?.ok) throw new Error('the map service does not answer.');
  const style = await res.json();
  const map = new MapLibre({ container: 'map', style, center: [20, 25], zoom: innerWidth < 600 ? 0.6 : 1.6, maxPitch: 75, attributionControl: false });
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
  // on a phone the panel is at the bottom: the credit goes to the top, where nothing covers it
  map.addControl(new AttributionControl({ compact: false }), innerWidth <= 520 ? 'top-left' : 'bottom-right');
  await new Promise((done) => map.once('load', done));

  let show = 'all';
  const data = () => ({
    type: 'FeatureCollection',
    features: places.filter((p) => show === 'all' || (show === 'done') === !!p.done).map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { id: p.id, model: p.model, done: !!p.done } })),
  });

  const asked = new Set();
  const addMarker = (name) => {
    if (asked.has(name) || map.hasImage(name)) return;
    asked.add(name);
    map.addImage(name, markerCanvas(name === 'wanted' ? 'wanted' : null), { pixelRatio: 2 });
    if (name === 'wanted') return;
    const img = new Image();
    img.onload = () => map.updateImage(name, markerCanvas(img));
    img.src = `thumbs/${name.slice(3)}.webp`;
  };
  map.setMissingStyleImageResolver(async (id) => { if (id.startsWith('th:')) addMarker(id); }); // a picture is loaded when its marker comes into view
  addMarker('wanted');

  map.addSource('picked', { type: 'geojson', data: empty });
  map.addLayer({ id: 'picked-fill', type: 'fill', source: 'picked', paint: { 'fill-color': '#ffb000', 'fill-opacity': 0.35 } });
  map.addLayer({ id: 'picked-line', type: 'line', source: 'picked', paint: { 'line-color': '#c0392b', 'line-width': 3 } });
  map.addSource('places', { type: 'geojson', data: data(), cluster: true, clusterMaxZoom: 9, clusterRadius: 42, clusterProperties: { done: ['+', ['case', ['get', 'done'], 1, 0]] } });
  map.addLayer({ id: 'clusters', type: 'circle', source: 'places', filter: ['has', 'point_count'], paint: { 'circle-color': ['case', ['==', ['get', 'done'], 0], '#d9641e', '#28633f'], 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 40, 24], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
  map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'places', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
  map.addLayer({ id: 'places', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['case', ['get', 'done'], ['concat', 'th:', ['get', 'model']], 'wanted'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });

  for (const b of document.querySelectorAll('[data-show]'))
    b.onclick = () => {
      show = b.dataset.show;
      for (const q of document.querySelectorAll('[data-show]')) q.setAttribute('aria-pressed', String(q === b));
      map.getSource('places').setData(data());
    };

  // aerial photo
  const buildings = ['building', 'building-3d'].filter((id) => map.getLayer(id));
  const filters = Object.fromEntries(buildings.map((id) => [id, map.getFilter(id)]));
  $('aerial').onclick = () => {
    const on = $('aerial').getAttribute('aria-pressed') !== 'true';
    $('aerial').setAttribute('aria-pressed', String(on));
    if (!map.getSource('aerial')) {
      map.addSource('aerial', { type: 'raster', tiles: [AERIAL], tileSize: 256, maxzoom: 16, attribution: 'USDA, USGS The National Map: Orthoimagery' });
      map.addLayer({ id: 'aerial', type: 'raster', source: 'aerial' }, map.getStyle().layers.find((l) => l.type === 'symbol')?.id);
    }
    map.setLayoutProperty('aerial', 'visibility', on ? 'visible' : 'none');
    // the drawn buildings would hide the photo; faint flat outlines stay, so that they can still be picked
    if (map.getLayer('building-3d')) map.setLayoutProperty('building-3d', 'visibility', on ? 'none' : 'visible');
    if (map.getLayer('building')) {
      map.setPaintProperty('building', 'fill-opacity', on ? 0.15 : 1);
      if (on) map.moveLayer('building', map.getLayer('picked-fill').id);
      else map.moveLayer('building', 'building-3d');
    }
    if (on) note('Aerial photos cover the United States only (public domain, 1 m a pixel). Elsewhere use the Google buttons of a building.');
  };

  // panel
  const panel = $('panel');
  const close = () => {
    panel.hidden = true;
    map.getSource('picked').setData(empty);
    stopCompare();
  };
  const open = (title, ...kids) => {
    const x = el('button', { type: 'button', className: 'close', textContent: 'Close' });
    x.onclick = close;
    panel.replaceChildren(el('div', { className: 'top' }, el('h2', { textContent: title }), x), ...kids.filter(Boolean));
    panel.hidden = false;
    panel.scrollTop = 0;
  };
  const note = (text) => open('Map', el('p', { textContent: text }));
  const button = (text, onclick, props) => el('button', { type: 'button', textContent: text, onclick, ...props });
  const links = (lat, lon) =>
    el('div', { className: 'links' },
      ...[
        ['Google Maps satellite', `https://www.google.com/maps/@?api=1&map_action=map&center=${lat},${lon}&zoom=19&basemap=satellite`],
        ['Google Earth 3D', `https://earth.google.com/web/@${lat},${lon},0a,350d,35y,0h,60t,0r`],
        ['Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
      ].map(([textContent, href]) => el('a', { textContent, href, target: '_blank', rel: 'noopener noreferrer' })),
      el('small', { textContent: 'Look at those to compare. Take measurements from OpenStreetMap.' }),
    );
  const picture = (id) => {
    const img = el('img', { src: `thumbs/${id}.webp`, alt: '', width: 320, height: 240 });
    img.onerror = () => img.remove();
    return img;
  };
  const sizeText = (p) => `${p.size[0]} x ${p.size[1]} m, ${p.h} m high`;

  /** The whole row of a place (size, turn, look ...), from the file of its cell. */
  const files = new Map();
  const whole = async (p) => {
    if (!files.has(p.cell)) files.set(p.cell, fetch(`../world/${p.cell}/places.json`, { cache: 'no-store' }).then((r) => r.json()).catch(() => (files.delete(p.cell), [])));
    const row = (await files.get(p.cell)).find((r) => r.id === p.id);
    return row && { ...row, done: p.done };
  };

  let asking = 0;
  async function showPlace(at) {
    const mine = ++asking;
    const p = await whole(at);
    if (mine !== asking) return;
    if (!p) return note('This place cannot be loaded.');
    close();
    if (p.done) {
      open(p.name, p.vi && el('p', { textContent: p.vi }), picture(p.model), el('p', { textContent: sizeText(p) }),
        button('Open in 3D', () => (location.hash = p.model), { className: 'main' }),
        button('Stand it on the map', () => compare(p)),
        links(p.lat, p.lon));
    } else {
      open(p.name, p.vi && el('p', { textContent: p.vi }), el('p', { className: 'tag', textContent: 'Waits for a model' }), el('p', { textContent: sizeText(p) }),
        el('p', { textContent: p.look ?? '' }),
        button('Make this one', () => maker({ id: p.model, name: p.name, lat: p.lat, lon: p.lon, length: p.size[0], width: p.size[1], turn: p.turn, h: p.h }, ['The row of this place is in the repo already.']), { className: 'main' }),
        p.family && button('See the stand-in on the map', () => compare(p)),
        links(p.lat, p.lon));
    }
  }

  /** The panel of a new model: b = the numbers, warnings = what may be wrong with them. */
  function maker(b, warnings) {
    const status = el('p', { role: 'status' });
    const folder = el('p', { className: 'folder' });
    const out = el('textarea', { readOnly: true, rows: 6, hidden: true, ariaLabel: 'Text to copy' });
    const field = (label, key, type = 'text') => {
      const i = el('input', { type, value: b[key] });
      i.oninput = () => {
        b[key] = type === 'number' ? Number(i.value) : key === 'id' ? slug(i.value) : cleanName(i.value);
        refresh();
      };
      return el('label', {}, el('span', { textContent: label }), i);
    };
    const problem = () => validate(starterModel(b)).join('; ');
    const refresh = () => (folder.textContent = `Folder: world/${cellOf(b.lat, b.lon)}/  (model: ${b.id || '?'}.json, row: places.json)`);
    const copy = async (text, what) => {
      if (problem()) return void (status.textContent = `Give it an id and a name first (${problem()}).`);
      out.value = text;
      try {
        await navigator.clipboard.writeText(text);
        out.hidden = true;
        status.textContent = `${what} copied.`;
      } catch {
        out.hidden = false;
        out.select();
        status.textContent = `Copy the ${what} from the box.`;
      }
    };
    const download = () => {
      if (problem()) return void (status.textContent = `Not valid yet: ${problem()}`);
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(starterModel(b), null, 2) + '\n'], { type: 'application/json' })), download: `${b.id}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      status.textContent = `${b.id}.json downloaded.`;
    };
    refresh();
    open('New landmark', field('Name', 'name'), field('Id', 'id'), field('Height (m)', 'h', 'number'),
      el('p', { className: 'numbers', textContent: `Middle ${b.lat}, ${b.lon}\nLength x width ${b.length} x ${b.width} m\nTurn ${b.turn} degrees clockwise from east` }),
      ...warnings.map((textContent) => el('p', { className: 'warn', textContent })),
      folder,
      button('Copy places row', () => copy(JSON.stringify(placesRow(b)), 'Places row'), { className: 'main' }),
      button('Download starter model', download),
      button('Copy AI prompt', () => copy(aiPrompt(b), 'AI prompt')),
      status, out, links(b.lat, b.lon));
  }

  /** A click on a building: its outline, joined where tiles cut it, and the numbers from it. */
  function pick(e) {
    const hit = map.queryRenderedFeatures(e.point, { layers: buildings })[0];
    if (!hit) return close();
    const at = [e.lngLat.lng, e.lngLat.lat];
    const pieces = hit.id === undefined ? [hit] : map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }).filter((f) => f.id === hit.id);
    let left = (pieces.length ? pieces : [hit]).flatMap((f) => outers(f.geometry).map((ring) => ({ ring, f })));
    // start with the polygon under the pointer (or the nearest: a click on a tilted wall lands behind it), then add what touches it
    const far = (p) => (inRing(p.ring, at) ? -1 : Math.hypot(middle(p.ring)[0] - at[0], middle(p.ring)[1] - at[1]));
    left.sort((a, b) => far(a) - far(b));
    const got = left.splice(0, 1);
    for (let i = 0; i < got.length; i++) {
      const next = left.filter((p) => touch(p.ring, got[i].ring));
      got.push(...next);
      left = left.filter((p) => !next.includes(p));
    }
    const rings = got.map((p) => p.ring);
    const m = rings.length && measure(rings);
    if (!m) return note('This outline cannot be measured.');
    close();
    map.getSource('picked').setData({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) } });
    const poi = map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).find((f) => f.properties.name && f.geometry.type === 'Point' && rings.some((r) => inRing(r, f.geometry.coordinates)));
    const name = cleanName(poi?.properties['name:latin'] ?? poi?.properties.name ?? '');
    const h = Math.max(...got.map((p) => Number(p.f.properties.render_height) || 0)) || 10;
    const warnings = ['The front is taken to be the long side that looks south: check it.'];
    if (got.length > 1) warnings.push(`Approximate: joined from ${got.length} map pieces.`);
    if (h === 5) warnings.push('The map has no real height here (5 m is its default): look it up.');
    maker({ id: slug(name) || 'new-landmark', name: name || 'New landmark', lat: m.lat, lon: m.lon, length: m.length, width: m.width, turn: m.turn, h }, warnings);
  }

  map.on('click', async (e) => {
    const [mark] = map.queryRenderedFeatures(e.point, { layers: ['places', 'clusters'] });
    if (mark?.properties.cluster_id !== undefined) {
      const zoom = await map.getSource('places').getClusterExpansionZoom(mark.properties.cluster_id);
      map.easeTo({ center: mark.geometry.coordinates, zoom: zoom + 0.3 });
    } else if (mark) showPlace(places.find((p) => p.id === mark.properties.id));
    else if (map.getZoom() < 14) note('Zoom in until buildings show, then click one to make it a landmark.');
    else pick(e);
  });
  for (const id of ['places', 'clusters']) {
    map.on('mouseenter', id, () => (map.getCanvas().style.cursor = 'pointer'));
    map.on('mouseleave', id, () => (map.getCanvas().style.cursor = ''));
  }

  // a model on the map, in place of the map's own building
  let standing = null; // { place, hidden: Set of building ids }
  const hideOsm = () => {
    if (!standing || !map.getLayer('landmark')) return;
    const area = corners(standing.place, 1.15);
    let grew = false;
    for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' }))
      if (f.id !== undefined && !standing.hidden.has(f.id) && outers(f.geometry).some((r) => inRing(area, middle(r)))) {
        standing.hidden.add(f.id);
        grew = true;
      }
    if (grew) for (const id of buildings) map.setFilter(id, ['all', filters[id] ?? true, ['!', ['in', ['id'], ['literal', [...standing.hidden]]]]]);
  };
  map.on('idle', hideOsm);
  const markers = map.getFilter('places');
  const restore = () => {
    map.setFilter('places', markers);
    if (map.getLayer('landmark')) map.removeLayer('landmark');
    for (const id of buildings) map.setFilter(id, filters[id] ?? null);
    if (standing) standing.hidden.clear();
  };
  function stopCompare() {
    restore();
    standing = null;
  }

  const zoomFor = (p) => Math.max(14, Math.min(19, Math.log2((40075016 * Math.cos((p.lat * Math.PI) / 180) * Math.min(map.getContainer().clientWidth, map.getContainer().clientHeight)) / (512 * Math.max(...p.size, p.h) * 2.6))));
  async function compare(at) {
    const mine = ++asking;
    const p = await whole(at);
    if (mine !== asking) return;
    if (!p) return note('This place cannot be loaded.');
    close();
    const id = p.done ? p.model : p.family;
    const path = (await loadModels()).find((m) => m.id === id)?.path ?? `models/${id}.json`;
    const model = await fetch(`../${path}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (!model || validate(model).length) return note('This model cannot be loaded.');
    const layer = () => {
      map.addLayer(modelLayer(model, p, mercator(p.lat, p.lon)), 'clusters');
      map.setFilter('places', ['all', markers, ['!=', ['get', 'id'], p.id]]);
    };
    standing = { place: p, hidden: new Set() };
    layer();
    const toggle = el('input', { type: 'checkbox', checked: true });
    toggle.onchange = () => {
      if (toggle.checked) {
        layer();
        hideOsm();
      } else restore();
    };
    open(p.name, el('p', { textContent: `${p.done ? 'The model' : 'The stand-in family model'} at true size and heading: ${sizeText(p)}.` }),
      el('label', { className: 'check' }, toggle, el('span', { textContent: 'Show the model (off: the map building)' })),
      p.done && button('Open in 3D', () => (location.hash = p.model), { className: 'main' }),
      links(p.lat, p.lon));
    // a phone's panel covers the bottom: keep the building above it
    const padding = innerWidth <= 520 ? { bottom: panel.offsetHeight } : { right: panel.offsetWidth };
    map.easeTo({ center: [p.lon, p.lat], zoom: zoomFor(p), pitch: 60, bearing: p.turn - 25, padding, duration: 0 });
  }

  return {
    map,
    resize: () => map.resize(),
    go(p) {
      map.jumpTo({ center: [p.lon, p.lat], zoom: 15.5 });
      showPlace(p);
    },
    compare,
  };
}
