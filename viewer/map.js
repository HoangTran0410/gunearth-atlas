/**
 * The world map: places of the repo, any building can be picked to start a new model, and a model can stand on the map at true size.
 * MapLibre GL is vendored (vendor/maplibre), tiles and style come from OpenFreeMap (no key). Every text from the map reaches the page as
 * textContent only.
 */
import { AttributionControl, Map as MapLibre, NavigationControl, setWorkerUrl } from './vendor/maplibre/maplibre-gl.js';
import { compile, LIFT_K } from '../lib/compile.js';
import { validate } from '../lib/validate.js';
import { aiPrompt, cellOf, cleanName, corners, measure, placesRow, slug, starterModel } from './geo.js';
import { countryOf } from './countries.js';
import { icon } from './icons.js';
import { nightStyle } from './mapstyle.js';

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
function markerCanvas(name, img) {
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
const FAMOUS = ['eiffel-tower', 'taj-mahal', 'colosseum', 'statue-of-liberty', 'sydney-opera-house', 'sagrada-familia', 'saint-basils-cathedral', 'christ-the-redeemer', 'angkor-wat', 'burj-khalifa', 'big-ben', 'chichen-itza-castillo', 'temple-of-heaven', 'great-sphinx', 'petronas-towers', 'kinkaku-ji', 'chua-mot-cot', 'leaning-tower-of-pisa', 'hagia-sophia', 'golden-temple', 'shwedagon', 'wat-arun', 'potala-palace', 'space-needle', 'us-capitol'];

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
  document.head.prepend(el('link', { rel: 'stylesheet', href: 'vendor/maplibre/maplibre-gl.css' }));
  setWorkerUrl(new URL('./vendor/maplibre/maplibre-gl-worker.js', import.meta.url).href);
  const res = await fetch(STYLE).catch(() => null);
  if (!res?.ok) throw new Error('the map service does not answer.');
  const style = nightStyle(await res.json());

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sheet = () => matchMedia('(max-width: 600px)').matches; // the panel is a bottom sheet there
  const short = () => matchMedia('(max-height: 500px)').matches; // a phone held sideways
  /** The view of the whole world: the globe fits the room that the heading leaves free. */
  const worldView = () => {
    const box = $('map').getBoundingClientRect();
    const hero = $('hero');
    let padding = { top: 0, bottom: 0, left: 0, right: 0 };
    if (sheet()) padding = { ...padding, top: document.querySelector('.bar').offsetHeight, bottom: Math.max(0, hero.offsetHeight - 36) };
    else padding = { ...padding, top: 56, left: hero.offsetWidth + 24 };
    const room = Math.min(box.width - padding.left, box.height - padding.top - padding.bottom);
    const lat = 24;
    const zoom = Math.log2((Math.max(220, room) * (sheet() ? 1.02 : short() ? 1.1 : 1.02) * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
    return { center: [sheet() ? 80 : 62, lat], zoom, padding, bearing: 0, pitch: 0 };
  };
  const home = worldView();
  const map = new MapLibre({ container: 'map', style, center: still ? home.center : [home.center[0] - 55, 8], zoom: still ? home.zoom : home.zoom - 0.5, maxPitch: 75, attributionControl: false, fadeDuration: 200 });
  map.setPadding(home.padding);
  map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
  // on a phone the panel is at the bottom: the credit goes to the top, where nothing covers it
  map.addControl(new AttributionControl({ compact: sheet() || short() }), sheet() || short() ? 'top-left' : 'bottom-right');
  await new Promise((done) => map.once('load', done));
  map.getContainer().querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
  if (!still) map.easeTo({ ...home, duration: 2400, easing: (t) => 1 - (1 - t) ** 3 });
  // until the map is moved by hand, a turned phone or a resized window frames the globe again
  let moved = false;
  map.on('movestart', (e) => e.originalEvent && (moved = true));
  map.on('resize', () => !moved && $('panel').hidden && !document.body.classList.contains('exploring') && map.getContainer().clientWidth && map.jumpTo(worldView()));
  // the heading makes way for the map as soon as the user goes to look at something
  const big = sheet() || innerHeight < 500 ? 0.9 : 1.2; // markers on a small screen
  const exploring = () => document.body.classList.toggle('exploring', !$('panel').hidden || map.getZoom() > home.zoom + 1.3);
  map.on('zoomend', exploring);
  $('world').onclick = () => {
    close();
    map.flyTo({ ...worldView(), duration: 1600 });
  };

  let show = 'all';
  const own = [...new Set(places.filter((p) => p.done).map((p) => p.model))];
  const fame = (m) => (FAMOUS.includes(m) ? 1000 - FAMOUS.indexOf(m) : Math.max(...places.filter((p) => p.model === m).map((p) => p.h)) / 1000);
  const ranked = own.sort((a, b) => fame(a) - fame(b));
  const data = () => ({
    type: 'FeatureCollection',
    features: places.filter((p) => show === 'all' || (show === 'done') === !!p.done).map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { id: p.id, model: p.model, name: p.name, done: !!p.done, rank: p.done ? ranked.indexOf(p.model) : -1, south: -p.lat } })),
  });

  const asked = new Set();
  const addMarker = (name) => {
    if (asked.has(name) || map.hasImage(name)) return;
    asked.add(name);
    map.addImage(name, markerCanvas(name, null), { pixelRatio: 2 });
    if (name === 'wanted') return;
    const img = new Image();
    img.onload = () => map.updateImage(name, markerCanvas(name, img));
    img.src = `thumbs/${name.slice(3)}.webp`;
  };
  map.setMissingStyleImageResolver(async (id) => { if (id.startsWith('th:')) addMarker(id); }); // a picture is loaded when its marker comes into view
  addMarker('wanted');

  map.addSource('picked', { type: 'geojson', data: empty });
  map.addLayer({ id: 'picked-fill', type: 'fill', source: 'picked', paint: { 'fill-color': '#f4b942', 'fill-opacity': 0.4 } });
  map.addLayer({ id: 'picked-line', type: 'line', source: 'picked', paint: { 'line-color': '#ffdf9e', 'line-width': 3 } });
  map.addSource('places', { type: 'geojson', data: data(), cluster: true, clusterMaxZoom: 9, clusterRadius: Math.round(58 * big), clusterProperties: { best: ['max', ['get', 'rank']] } });
  const many = ['has', 'point_count'];
  const none = ['<', ['get', 'best'], 0];
  map.addLayer({ id: 'clusters', type: 'symbol', source: 'places', filter: many, layout: {
    'icon-image': ['case', none, 'wanted', ['concat', 'th:', ['at', ['max', 0, ['get', 'best']], ['literal', ranked.length ? ranked : ['']]]]],
    'icon-size': ['step', ['get', 'point_count'], 0.9 * big, 10, 1.05 * big, 30, 1.2 * big],
    'icon-anchor': 'bottom', 'icon-offset': [0, 12], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
  } });
  map.addLayer({ id: 'cluster-chip', type: 'circle', source: 'places', filter: many, paint: { 'circle-color': ['case', none, '#ff8a66', '#f4b942'], 'circle-radius': ['step', ['get', 'point_count'], 11, 10, 13, 100, 15], 'circle-stroke-width': 2, 'circle-stroke-color': '#08151d', 'circle-translate': [0, 10] } });
  map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'places', filter: many, layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#1d1406', 'text-translate': [0, 10] } });
  map.addLayer({ id: 'places', type: 'symbol', source: 'places', filter: ['!', many], layout: {
    'icon-size': ['interpolate', ['linear'], ['zoom'], 9, big, 15, big * 1.5],
    'icon-image': ['case', ['get', 'done'], ['concat', 'th:', ['get', 'model']], 'wanted'],
    'icon-anchor': 'bottom', 'icon-offset': [0, 12], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'south'], 'symbol-z-order': 'source',
    'text-field': ['step', ['zoom'], '', 5, ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-optional': true,
  }, paint: { 'text-color': '#fff4d8', 'text-halo-color': '#08151d', 'text-halo-width': 1.5 } });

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
    if (on) note('Aerial photos cover the United States only (public domain, 1 m a pixel). Elsewhere use the Google buttons of a building.', 'Aerial photo');
  };

  // panel
  const panel = $('panel');
  const close = () => {
    panel.hidden = true;
    exploring();
    map.getSource('picked').setData(empty);
    stopCompare();
  };
  addEventListener('keydown', (e) => e.key === 'Escape' && !panel.hidden && $('results').hidden && document.body.matches('.gallery.mapping') && close());
  /** A panel: `media` = what stands on the stage at the top (a picture, an empty plot), or nothing. */
  const open = (title, media, ...kids) => {
    const x = el('button', { type: 'button', className: 'close tool', ariaLabel: 'Close', title: 'Close' }, icon('close'));
    x.onclick = close;
    panel.classList.toggle('plain', !media);
    panel.replaceChildren(...[x, media, el('h2', { textContent: title }), ...kids.filter(Boolean)].filter(Boolean));
    panel.hidden = false;
    panel.scrollTop = 0;
    // what was pressed is gone (a result, a button of the last panel): the keyboard goes on from the new panel
    if (document.activeElement === document.body || document.activeElement?.closest('#results')) panel.focus();
    exploring();
  };
  const para = (textContent, className = '') => el('p', { textContent, className });
  const note = (text, title = 'Map') => open(title, null, el('p', { className: 'hintline' }, icon('info'), el('span', { textContent: text })));
  const button = (name, text, onclick, props) => el('button', { type: 'button', className: 'btn', onclick, ...props }, icon(name), el('span', { textContent: text }));
  const primary = (name, text, onclick) => button(name, text, onclick, { className: 'btn primary' });
  const links = (lat, lon) =>
    el('div', { className: 'links' },
      el('h3', { textContent: 'Compare with the real one' }),
      ...[
        ['satellite', 'Satellite', 'Google Maps satellite', `https://www.google.com/maps/@?api=1&map_action=map&center=${lat},${lon}&zoom=19&basemap=satellite`],
        ['globe', 'Earth 3D', 'Google Earth 3D', `https://earth.google.com/web/@${lat},${lon},0a,350d,35y,0h,60t,0r`],
        ['street', 'Street', 'Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
      ].map(([name, text, title, href]) => el('a', { href, title, ariaLabel: title, target: '_blank', rel: 'noopener noreferrer' }, icon(name), el('span', { textContent: text }))),
      el('small', { textContent: 'Look at those to compare. Take measurements from OpenStreetMap.' }),
    );
  /** The picture of a model on a lit stage; a plot with a flag where there is none yet. */
  const stage = (id) => {
    const box = el('div', { className: id ? 'stage' : 'stage open' });
    if (!id) box.append(icon('wanted'), el('span', { textContent: 'No model yet' }));
    else {
      const img = el('img', { src: `thumbs/${id}.webp`, alt: '', width: 320, height: 240 });
      img.onerror = () => img.replaceWith(icon('cube'));
      box.append(img);
    }
    return box;
  };
  const sizeText = (p) => `${p.size[0]} x ${p.size[1]} m, ${p.h} m high`;
  const stats = (...list) => el('dl', { className: 'stats' }, ...list.map(([name, label, value]) => el('div', {}, el('dt', {}, icon(name), el('span', { textContent: label })), el('dd', { textContent: value }))));
  const heading = (p) => {
    const where = countryOf(p.id)?.[0];
    return el('div', { className: 'where' }, p.vi && para(p.vi), where && el('p', {}, icon('pin'), el('span', { textContent: where })));
  };
  const facts = (p) => stats(['height', 'Height', `${p.h} m`], ['ruler', 'Footprint', `${p.size[0]} x ${p.size[1]} m`]);

  /** The whole row of a place (size, turn, look ...), from the file of its cell. */
  const files = new Map();
  const whole = async (p) => {
    if (!files.has(p.cell)) files.set(p.cell, fetch(`../world/${p.cell}/places.json`, { cache: 'no-store' }).then((r) => r.json()).catch(() => (files.delete(p.cell), [])));
    const row = (await files.get(p.cell)).find((r) => r.id === p.id);
    return row && { ...row, done: p.done, cell: p.cell };
  };

  let asking = 0;
  async function showPlace(at) {
    const mine = ++asking;
    const p = await whole(at);
    if (mine !== asking) return;
    if (!p) return note('This place cannot be loaded.');
    close();
    if (p.done) {
      open(p.name, stage(p.model), heading(p), facts(p), p.look && para(p.look, 'look'),
        primary('cube', 'Open in 3D', () => (location.hash = p.model)),
        button('map', 'Stand it on the map', () => compare(p)),
        links(p.lat, p.lon));
    } else {
      open(p.name, stage(null), heading(p), facts(p), p.look && para(p.look, 'look'),
        primary('spark', 'Make this one', () => maker({ id: p.model, name: p.name, lat: p.lat, lon: p.lon, length: p.size[0], width: p.size[1], turn: p.turn, h: p.h }, ['The row of this place is in the repo already.'])),
        p.family && button('map', 'See the stand-in on the map', () => compare(p)),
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
    open('New landmark', null, field('Name', 'name'), field('Id', 'id'), field('Height (m)', 'h', 'number'),
      stats(['pin', 'Middle', `${b.lat}, ${b.lon}`], ['ruler', 'Length x width', `${b.length} x ${b.width} m`], ['compass', 'Turn, clockwise from east', `${b.turn}°`]),
      ...warnings.map((textContent) => el('p', { className: 'warn' }, icon('warn'), el('span', { textContent }))),
      folder,
      primary('copy', 'Copy places row', () => copy(JSON.stringify(placesRow(b)), 'Places row')),
      button('download', 'Download starter model', download),
      button('spark', 'Copy AI prompt', () => copy(aiPrompt(b), 'AI prompt')),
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
    const [mark] = map.queryRenderedFeatures(e.point, { layers: ['places', 'clusters', 'cluster-chip'] });
    if (mark?.properties.cluster_id !== undefined) {
      const zoom = await map.getSource('places').getClusterExpansionZoom(mark.properties.cluster_id);
      map.easeTo({ center: mark.geometry.coordinates, zoom: zoom + 0.3 });
    } else if (mark) showPlace(places.find((p) => p.id === mark.properties.id));
    else if (map.getZoom() < 14) note('Zoom in until buildings show, then click one to make it a landmark.');
    else pick(e);
  });
  for (const id of ['places', 'clusters', 'cluster-chip']) {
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
  async function compare(at, fly = false) {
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
    const toggle = el('input', { type: 'checkbox', checked: true, role: 'switch' });
    toggle.onchange = () => {
      if (toggle.checked) {
        layer();
        hideOsm();
      } else restore();
    };
    open(p.name, stage(id), heading(p), facts(p), para(`${p.done ? 'The model' : 'The stand-in family model'} at true size and heading: ${sizeText(p)}.`, 'look'),
      el('label', { className: 'switch' }, el('span', { textContent: 'Show the model (off: the map building)' }), toggle),
      p.done && primary('cube', 'Open in 3D', () => (location.hash = p.model)),
      links(p.lat, p.lon));
    // a phone's panel covers the bottom: keep the building above it
    const padding = sheet() ? { top: 0, left: 0, right: 0, bottom: panel.offsetHeight } : { top: 0, bottom: 0, left: 0, right: panel.offsetWidth };
    const to = { center: [p.lon, p.lat], zoom: zoomFor(p), pitch: 60, bearing: p.turn - 25, padding };
    if (fly) map.flyTo({ ...to, duration: 3000 });
    else map.easeTo({ ...to, duration: 0 });
  }

  return {
    map,
    resize: () => map.resize(),
    go(p) {
      const padding = sheet() ? { top: 0, left: 0, right: 0, bottom: innerHeight * 0.45 } : { top: 0, bottom: 0, left: 0, right: 360 };
      map.flyTo({ center: [p.lon, p.lat], zoom: 15.5, pitch: 45, padding, duration: 2400 });
      showPlace(p);
    },
    compare,
  };
}
