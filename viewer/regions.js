/** Regions: what the ground, houses and streets of every area of the atlas look like. */
import { areaSize, inArea } from '../lib/area.js';
import { atPoint, chainOf, lookOf } from '../lib/look.js';
import { drawingOf, roofDrawing } from './drawings.js';
import { kindName, lang, nameOf, t, words } from './i18n.js';
import { back, coords, finder, heading, link, section } from './parts.js';
import { buildStreet, paintStreet } from './street.js';
import { $, css, el, json } from './ui.js';
import { worldMap } from './worldmap.js';

const root = $('regions');
const LAYERS = {
  region: ['Regions', 'Places with streets of their own: ground, houses, trees and things.'],
  base: ['Base looks', 'Large areas that borrow one of the general looks, where no region lies.'],
  overlay: ['Overlays', 'Areas that change only roofs, walls or road paint of the look under them.'],
};
let ready = null;
let rows = [];
let bases = new Set();
let things = new Map();
let map = null;
let layer = 'region';
let point = null; // [lat, lon] that was clicked
let selected = '';
let painted = 0; // counts what the side column shows, so that a slow load does not write over a newer one
let side;
let list;
let note;
let tabs;

const load = (dir, id) => json(`${dir}/${id}.json`);
const thingLink = (kind) => (things.has(kind) ? link(`#/things/${kind}`, kindName(kind, things.get(kind))) : el('span', { textContent: kindName(kind) }));
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
/** A base look is not a place: it has only an id. */
const baseName = (id) => t('the {name} look', { name: t(`base:${id}`) === `base:${id}` ? words(id) : t(`base:${id}`) });
const sourceName = (f) => (f.dir === 'bases' ? baseName(f.id) : nameOf(f));

async function setup() {
  await css('atlas.css');
  const [index, all] = await Promise.all([json('index/regions.json'), json('index/things.json')]);
  rows = index.rows.map(([id, name, vi, kind, over, base, area]) => ({ id, name, vi, kind, over: !!over, base, area, size: areaSize(area) }));
  bases = new Set(index.bases);
  things = new Map(all.things.map((x) => [x.id, x]));

  tabs = el('div', { className: 'seg layers' });
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t('Map layer'));
  for (const [key, [name]] of Object.entries(LAYERS)) {
    const b = el('button', { type: 'button', textContent: t(name), onclick: () => setLayer(key, true) });
    b.dataset.layer = key;
    tabs.append(b);
  }
  note = el('p', { className: 'explain' });
  side = el('div', { className: 'side' });
  list = finder('Find a region', []);
  const world = el('div', { className: 'world' });
  root.replaceChildren(world, side);
  map = await worldMap(world, {
    label: t('Map of the regions'),
    onPick: pick,
    tip: (lat, lon) => {
      const hit = under(lat, lon);
      return hit ? nameOf(hit) : '';
    },
  });
}

const under = (lat, lon) => rows.filter((r) => r.kind === layer && inArea(r.area, lat, lon)).sort((a, b) => a.size - b.size)[0];

function shapes() {
  const chosen = rows.find((r) => r.id === selected);
  const out = rows
    .filter((r) => r.kind === layer && r !== chosen)
    .sort((a, b) => b.size - a.size)
    .map((r) => ({ area: r.area, fill: `hsl(${hue(r.base || r.id)} 55% 62% / .28)`, stroke: `hsl(${hue(r.base || r.id)} 65% 72% / .85)` }));
  if (chosen) out.push({ area: chosen.area, fill: 'rgba(244,185,66,.3)', stroke: '#ffd37a', width: 2.5 });
  map.setShapes(out);
}

function setLayer(key, byHand) {
  layer = key;
  for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.layer === key));
  note.textContent = t(LAYERS[key][1]);
  shapes();
  if (byHand && !selected) showList();
  else if (byHand) location.hash = '#/regions';
}

function pick(lat, lon) {
  point = [lat, lon];
  map.setPin(point);
  const hit = under(lat, lon);
  const next = hit ? `#/regions/${hit.id}` : '#/regions';
  if (location.hash === next) hit ? showRegion(hit) : showList();
  else location.hash = next;
}

/** What applies at the clicked point, the topmost last. */
function atBlock() {
  if (!point) return null;
  const { region, base, overlays } = atPoint(rows, ...point);
  const item = (role, r) => el('li', {}, el('span', { textContent: t(role) }), r ? link(`#/regions/${r.id}`, nameOf(r), r.id === selected ? { ariaCurrent: 'true' } : {}) : el('span', { textContent: t('none here') }));
  const items = [item('Region', region)];
  if (!region) items.push(item('Base look', base));
  for (const o of overlays) if (o !== region && o.id !== region?.id) items.push(item('Overlay', o));
  const clear = el('button', {
    type: 'button',
    className: 'btn small',
    textContent: t('Clear the point'),
    onclick: () => {
      point = null;
      map.setPin(null);
      const r = rows.find((x) => x.id === selected);
      r ? showRegion(r) : showList();
    },
  });
  return el('div', { className: 'at' }, el('h3', { textContent: t('At this point: {at}', { at: coords(...point) }) }), el('ul', {}, ...items), !region && !base && el('p', { textContent: t('Only the plain look: no area lies here.') }), clear);
}

function showList() {
  painted++;
  selected = '';
  document.title = `${t('Regions')} · ${t('Globe atlas')}`;
  root.classList.remove('detail');
  list.fill(
    rows.filter((r) => r.kind === layer).map((r) => [r, link(`#/regions/${r.id}`, nameOf(r))]),
  );
  side.replaceChildren(tabs, note, atBlock() ?? el('p', { className: 'hint', textContent: t('Tap the map to see what applies at that point.') }), list.input, list.count, list.list);
  side.scrollTop = 0;
}

/* ---- one area ---- */
const inherited = (entry, me) => entry && entry.from.id !== me.id && el('p', { className: 'from', textContent: t('Inherited from {name}', { name: sourceName(entry.from) }) });
const total = (l) => l.reduce((s, x) => s + (x.w ?? 1), 0);
const share = (x, l) => `${Math.max(1, Math.round((100 * (x.w ?? 1)) / total(l)))}%`;
const dot = (color) => {
  const i = el('i', { className: 'sw', title: color });
  i.style.background = color;
  return i;
};
const cards = (items) => el('ul', { className: 'cards' }, ...items.map((kids) => el('li', {}, ...kids)));
const kinds = (l) => cards(l.map((x) => [drawingOf(x.kind, things), thingLink(x.kind), x.w !== undefined && el('small', { textContent: share(x, l) })]));
const covers = (id) => (id ? kindName(id, things.get(id)) : '');

function ground(look, me) {
  const { paves, kerb, roads } = look.lists;
  const out = [];
  if (paves?.value.length)
    out.push(inherited(paves, me), el('ul', { className: 'swatches' }, ...paves.value.map((p) => el('li', {}, ...p.colors.map(dot), thingLink(p.kind), el('small', { textContent: `${t(`where:${p.where ?? 'walk'}`)} · ${share(p, paves.value)}` })))));
  const extra = [];
  if (kerb?.value.color) extra.push(el('li', {}, dot(kerb.value.color), el('span', { textContent: t('Kerb') })));
  const r = roads?.value;
  if (r?.tint) extra.push(el('li', {}, dot(r.tint), el('span', { textContent: t('Road tint') })));
  if (r?.mid) extra.push(el('li', {}, dot(r.mid), el('span', { textContent: t('Centre line') })));
  if (r?.gutter) extra.push(el('li', {}, dot(r.gutter.color), el('span', { textContent: t('Lines along the kerbs: {n}', { n: r.gutter.lines }) })));
  if (extra.length) out.push(el('ul', { className: 'swatches' }, ...extra));
  return out.length ? section(t('Ground and roads'), ...out) : null;
}

/** The houses from above, after every layer: town, village, tower. `only` = the fields a file itself changes. */
function houses(look, me, overlays) {
  const out = [];
  let before = '';
  for (const type of ['town', 'village', 'tower']) {
    const d = look.above[type];
    const same = JSON.stringify([d.roofs, d.walls, d.things]);
    if (!d.roofs || same === before) continue;
    before = same;
    out.push(el('h4', { textContent: t(`type:${type}`) }));
    out.push(cards(d.roofs.map((r) => [
      roofDrawing(r.kind, r.colors[0]),
      el('span', { textContent: t(`roof:${r.kind}`) }),
      el('span', { className: 'dots' }, ...r.colors.map(dot)),
      el('small', { textContent: [share(r, d.roofs), covers(r.cover)].filter(Boolean).join(' · ') }),
    ])));
    if (d.walls?.length) {
      const by = new Map();
      for (const w of d.walls) {
        const key = `${w.color} ${w.skin}`;
        by.set(key, { ...w, w: (by.get(key)?.w ?? 0) + (w.w ?? 1) });
      }
      const walls = [...by.values()];
      out.push(el('ul', { className: 'swatches' }, ...walls.map((w) => el('li', {}, dot(w.color), el('span', { textContent: t(`skin:${w.skin}`) }), el('small', { textContent: share(w, walls) })))));
    }
    if (d.things?.length) out.push(el('p', { className: 'line', textContent: `${t('On the roofs')}: ${d.things.map((x) => kindName(x.kind, things.get(x.kind))).join(', ')}` }));
  }
  if (!out.length) return null;
  return section(t('Walls and roofs'), inherited(look.lists.roofs ?? look.lists.above, me), overlays.length ? el('p', { className: 'from', textContent: t('With the overlays: {names}', { names: overlays.map(nameOf).join(', ') }) }) : null, ...out);
}

function lists(look, me) {
  const L = look.lists;
  const out = [];
  const add = (title, entry, body) => entry?.value.length && out.push(section(t(title), inherited(entry, me), body(entry.value)));
  add('Homes', L.homes, (l) => el('ul', { className: 'homes' }, ...l.map((h) => el('li', {}, drawingOf(h.kind, things), el('div', {},
    thingLink(h.kind),
    el('small', { textContent: [share(h, l), t('floors {a}', { a: h.floors[0] === h.floors[1] ? h.floors[0] : `${h.floors[0]}–${h.floors[1]}` }), t('lot {w} x {d} m', { w: `${h.lot[0]}–${h.lot[1]}`, d: `${h.lot[2]}–${h.lot[3]}` })].join(' · ') }),
    h.look && el('p', { textContent: h.look, lang: 'en' }),
  )))));
  add('Windows', L.windows, (l) => cards(l.map((k) => [drawingOf(k, things), thingLink(k)])));
  add('Trees', L.trees, kinds);
  add('Shrubs', L.shrubs, kinds);
  add('Street things', L.street, kinds);
  add('In the yard', L.yard, kinds);
  add('Crops', L.crops, kinds);
  const local = L.local;
  if (local) {
    const v = local.value;
    const names = [...(v.street ?? []), ...(v.yard ?? []), ...(v.park ?? [])].map((x) => x.kind).concat(v.market ?? [], v.lamp ? [v.lamp.kind] : []);
    const uniq = [...new Set(names)];
    if (uniq.length) out.push(section(t('Local things'), inherited(local, me), cards(uniq.map((k) => [drawingOf(k, things), thingLink(k)]))));
  }
  add('Home things', L.home, (l) => el('div', {}, ...['living', 'bed', 'kitchen', 'bath', 'any'].flatMap((room) => {
    const own = l.filter((x) => x.room === room);
    return own.length ? [el('h4', { textContent: t(`room:${room}`) }), el('ul', { className: 'tags' }, ...own.map((x) => el('li', {}, thingLink(x.kind))))] : [];
  })));
  if (L.sources)
    out.push(section(t('Sources'), inherited(L.sources, me), el('ul', { className: 'sources' }, ...L.sources.value.map((s) => el('li', {}, /^https?:\/\//.test(s) ? link(s, s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60), { target: '_blank', rel: 'noopener noreferrer' }) : el('span', { textContent: s }))))));
  return out;
}

/** A point inside the area: its middle, else the first square of a grid over it that is inside. */
function inside(area) {
  const ring = area[0];
  const avg = [0, 1].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length);
  if (inArea(area, ...avg)) return avg;
  const lats = ring.map((p) => p[0]);
  const lons = ring.map((p) => p[1]);
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 12; j++) {
      const p = [Math.min(...lats) + ((Math.max(...lats) - Math.min(...lats)) * i) / 12, Math.min(...lons) + ((Math.max(...lons) - Math.min(...lons)) * j) / 12];
      if (inArea(area, ...p)) return p;
    }
  return ring[0];
}

function corner(look, id) {
  const canvas = el('canvas', { className: 'corner', tabIndex: 0 });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('A street corner drawn from the data of this area. Drag or use the arrow keys to turn it.'));
  let roll = 0;
  let yaw = 25;
  let model = null;
  let wait = 0;
  const paint = (quick) => (wait ||= requestAnimationFrame(() => {
    wait = 0;
    if (!canvas.isConnected) return;
    canvas.dataset.tris = paintStreet(canvas, model, yaw, quick);
  }));
  const build = () => {
    model = buildStreet(look, things, `${id} ${roll}`);
    paint();
  };
  const turn = (by, quick) => {
    yaw += by;
    paint(quick);
  };
  let last = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    last = e.clientX;
  };
  canvas.onpointermove = (e) => {
    if (last === null) return;
    turn((last - e.clientX) * 0.5, true);
    last = e.clientX;
  };
  canvas.onpointerup = canvas.onpointercancel = () => {
    last = null;
    requestAnimationFrame(() => paint());
  };
  canvas.onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    turn(e.key === 'ArrowLeft' ? -15 : 15);
  };
  const button = (text, run, name) => {
    const b = el('button', { type: 'button', className: 'btn small', textContent: text, onclick: run });
    if (name) b.setAttribute('aria-label', name);
    return b;
  };
  const node = section(t('A street corner here'), canvas,
    el('div', { className: 'turns' }, button('⟲', () => turn(-45), t('Turn left')), button('⟳', () => turn(45), t('Turn right')), button(t('Another street'), () => (roll++, build()))),
    el('p', { className: 'from', textContent: t('Simple blocks at real size. Sizes of common trees and things are estimates.') }));
  return { node, build };
}

async function showRegion(r) {
  const mine = ++painted;
  selected = r.id;
  root.classList.add('detail');
  document.title = `${nameOf(r)} · ${t('Globe atlas')}`;
  if (r.kind !== layer) setLayer(r.kind);
  else shapes();
  side.replaceChildren(back('#/regions', 'All areas'), heading(r), el('p', { className: 'loading', textContent: t('Loading') }));
  const spot = point && inArea(r.area, ...point) ? point : inside(r.area);
  const here = atPoint(rows, ...spot);
  const [file, common, over] = await Promise.all([
    load('regions', r.id),
    load('bases', 'common'),
    Promise.all(here.overlays.map((o) => load('regions', o.id))),
  ]);
  if (mine !== painted) return;
  const own = { dir: 'regions', ...file };
  // what lies under an overlay at that spot: the region, else the base area
  let under = own;
  if (r.kind === 'overlay') {
    const x = here.region ?? here.base;
    under = x ? { dir: 'regions', ...(await load('regions', x.id)) } : null;
  }
  const look = await lookOf({ region: r.kind === 'base' ? null : under, base: r.kind === 'base' ? own : null, overlays: over, plain: common.plainAbove }, load, bases);
  if (r.kind === 'overlay' && under) look.below = under;
  if (mine !== painted) return;
  const layers = here.overlays.filter((o) => o.id !== r.id);
  const street = corner(look, r.id);
  const parts = [back('#/regions', 'All areas'), heading(r, el('p', { className: 'kind', textContent: t(LAYERS[r.kind][1]) })), atBlock()];
  if (r.kind === 'overlay') {
    parts.push(section(t('What it changes'), el('p', { className: 'line', textContent: [file.above && t('roofs and walls'), file.roads && t('road paint')].filter(Boolean).join(', ') || '—' }),
      el('p', { className: 'from', textContent: under ? t('Shown over {name}, the look at its middle or at your point.', { name: nameOf(under) }) : t('No look lies under it at that point.') })));
  }
  if (r.kind === 'base' && file.base) {
    const chain = await chainOf(own, load, bases);
    if (mine !== painted) return;
    if (chain[1]) parts.push(el('p', { className: 'from', textContent: t('It borrows {name}.', { name: sourceName(chain[1]) }) }));
  }
  parts.push(street.node);
  if (look.lists.tell) parts.push(section(t('What a traveller would name'), el('ul', { className: 'tell', lang: 'en' }, ...look.lists.tell.value.map((x) => el('li', { textContent: x })))));
  parts.push(ground(look, own), houses(look, own, layers), ...lists(look, own));
  if (file.note) parts.push(el('p', { className: 'from', textContent: file.note, lang: 'en' }));
  if (lang === 'vi' && file.tell) parts.push(el('p', { className: 'from', textContent: t('Descriptions from the data are in English.') }));
  const top = side.scrollTop;
  side.replaceChildren(...parts.filter(Boolean));
  side.scrollTop = top;
  street.build();
}

export async function show(id) {
  await (ready ??= setup().catch((e) => {
    ready = null;
    throw e;
  }));
  const r = rows.find((x) => x.id === id);
  if (!r) {
    selected = '';
    setLayer(layer);
    showList();
    return;
  }
  const focus = document.activeElement && side.contains(document.activeElement);
  if (r.kind !== layer) setLayer(r.kind);
  map.fit(point && inArea(r.area, ...point) ? [[...r.area.flat()]] : r.area);
  await showRegion(r);
  if (focus || document.activeElement === document.body) side.querySelector('h2')?.focus({ preventScroll: true });
}
