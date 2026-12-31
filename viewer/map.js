/**
 * The world map: places of the repo, any building can be picked to start a new model, and a model can stand on the map at true size.
 * MapLibre GL is vendored (vendor/maplibre), tiles and style come from OpenFreeMap (no key). Every text from the map reaches the page as
 * textContent only.
 */
import { AttributionControl, Map as MapLibre, NavigationControl, setWorkerUrl } from './vendor/maplibre/maplibre-gl.js';
import { eastSea } from '../lib/eastsea.js';
import { factsError, validate } from '../lib/validate.js';
import { cleanName, corners, measure, slug } from './geo.js';
import { lang, nameOf, t } from './i18n.js';
import { FAMOUS, markerCanvas } from './marker.js';
import { modelLayer, mercator } from './model-layer.js';
import { inRing, outers, middle, touch } from './outline.js';
import { placePanel } from './place-panel.js';
import { makerOf } from './maker.js';
import { $, el } from './ui.js';
import { icon } from './icons.js';
import { nightStyle } from './mapstyle.js';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
// public domain aerial photos, 1 m, United States only
const AERIAL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}';
const empty = { type: 'FeatureCollection', features: [] };

export async function createMap({ places, loadModels }) {
  document.head.prepend(el('link', { rel: 'stylesheet', href: 'vendor/maplibre/maplibre-gl.css' }));
  setWorkerUrl(new URL('./vendor/maplibre/maplibre-gl-worker.js', import.meta.url).href);
  const res = await fetch(STYLE).catch(() => null);
  if (!res?.ok) throw new Error(t('the map service does not answer.'));
  // the names in the East Sea; the map is still worth showing if they do not come
  const sea = await fetch('../sea/east-sea.json').then((r) => r.json()).catch(() => null);
  const style = nightStyle(await res.json());
  if (sea) eastSea(style, sea, lang);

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
    if (on) note(t('Aerial photos cover the United States only (public domain, 1 m a pixel). Elsewhere use the Google buttons of a building.'), t('Aerial photo'));
  };

  // panel
  // panel
  const { panel, close, open, para, note, button, primary, links, stage, sizeText, stats, heading, facts, whole } = placePanel({
    exploring: () => exploring(),
    onClose: () => {
      map.getSource('picked').setData(empty);
      stopCompare();
    },
  });
  const maker = makerOf({ open, stats, primary, button, links });

  let asking = 0;
  /** Things worth knowing: on the row of the place, else on its own model. */
  async function worth(p) {
    let f = p.facts;
    if (!f && p.done) {
      const path = (await loadModels()).find((m) => m.id === p.model)?.path;
      f = path && (await fetch(`../${path}`).then((r) => r.json()).catch(() => null))?.facts;
    }
    return f && !factsError(f) && el('ul', { className: 'worth' }, ...f[lang].map((textContent) => el('li', { textContent })));
  }
  async function showPlace(at) {
    const mine = ++asking;
    const p = await whole(at);
    if (mine !== asking) return;
    if (!p) return note(t('This place cannot be loaded.'));
    const known = await worth(p);
    if (mine !== asking) return;
    close();
    if (p.done) {
      open(nameOf(p), stage(p.model), heading(p), facts(p), p.look && para(p.look, 'look'), known,
        primary('cube', t('Open in 3D'), () => (location.hash = `#/landmarks/${p.model}`)),
        button('map', t('Stand it on the map'), () => compare(p)),
        links(p.lat, p.lon));
    } else {
      open(nameOf(p), stage(null), heading(p), facts(p), p.look && para(p.look, 'look'), known,
        primary('spark', t('Make this one'), () => maker({ id: p.model, name: p.name, lat: p.lat, lon: p.lon, length: p.size[0], width: p.size[1], turn: p.turn, h: p.h }, [t('The row of this place is in the repo already.')])),
        p.family && button('map', t('See the stand-in on the map'), () => compare(p)),
        links(p.lat, p.lon));
    }
  }

  /** The panel of a new model: b = the numbers, warnings = what may be wrong with them. */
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
    if (!m) return note(t('This outline cannot be measured.'));
    close();
    map.getSource('picked').setData({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: rings.map((r) => [r]) } });
    const poi = map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' }).find((f) => f.properties.name && f.geometry.type === 'Point' && rings.some((r) => inRing(r, f.geometry.coordinates)));
    const name = cleanName(poi?.properties['name:latin'] ?? poi?.properties.name ?? '');
    const h = Math.max(...got.map((p) => Number(p.f.properties.render_height) || 0)) || 10;
    const warnings = [t('The front is taken to be the long side that looks south: check it.')];
    if (got.length > 1) warnings.push(t('Approximate: joined from {n} map pieces.', { n: got.length }));
    if (h === 5) warnings.push(t('The map has no real height here (5 m is its default): look it up.'));
    maker({ id: slug(name) || 'new-landmark', name: name || t('New landmark'), lat: m.lat, lon: m.lon, length: m.length, width: m.width, turn: m.turn, h }, warnings);
  }

  map.on('click', async (e) => {
    const [mark] = map.queryRenderedFeatures(e.point, { layers: ['places', 'clusters', 'cluster-chip'] });
    if (mark?.properties.cluster_id !== undefined) {
      const zoom = await map.getSource('places').getClusterExpansionZoom(mark.properties.cluster_id);
      map.easeTo({ center: mark.geometry.coordinates, zoom: zoom + 0.3 });
    } else if (mark) showPlace(places.find((p) => p.id === mark.properties.id));
    else if (map.getZoom() < 14) note(t('Zoom in until buildings show, then click one to make it a landmark.'));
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
    if (!p) return note(t('This place cannot be loaded.'));
    close();
    const id = p.done ? p.model : p.family;
    const path = (await loadModels()).find((m) => m.id === id)?.path ?? `models/${id}.json`;
    const model = await fetch(`../${path}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (!model || validate(model).length) return note(t('This model cannot be loaded.'));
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
    open(nameOf(p), stage(id), heading(p), facts(p), para(t(p.done ? 'The model at true size and heading: {size}.' : 'The stand-in family model at true size and heading: {size}.', { size: sizeText(p) }), 'look'),
      el('label', { className: 'switch' }, el('span', { textContent: t('Show the model (off: the map building)') }), toggle),
      p.done && primary('cube', t('Open in 3D'), () => (location.hash = `#/landmarks/${p.model}`)),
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

