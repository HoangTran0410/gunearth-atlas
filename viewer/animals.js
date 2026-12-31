/** Animals: where each species lives, and who can live at a point. */
import { inArea } from '../lib/area.js';
import { livesAt } from '../lib/look.js';
import { nameOf, t } from './i18n.js';
import { back, chips, coords, finder, heading, link, section } from './parts.js';
import { $, css, el, json } from './ui.js';
import { worldMap } from './worldmap.js';

const root = $('animals');
const HABITATS = ['town', 'village', 'farm', 'park', 'wood', 'shore', 'wild', 'swamp'];
const CLIMATES = 'RSDWTMCKBNI';
const COLOURS = [['#8a6d2f', '1–2'], ['#d39b2f', '3–5'], ['#ffd257', '6–10']];
const MAYBE = '#4f9bc4';
let ready = null;
let rows = [];
let map = null;
let side;
let list;
let point = null;
let selected = null; // the full file
let habitat = '';
let painted = 0;

const file = (id) => json(`animals/${id}.json`);
const initials = (a) => {
  const i = el('span', { className: 'initial', textContent: nameOf(a).slice(0, 1) });
  i.setAttribute('aria-hidden', 'true');
  return i;
};
const climates = (letters) => (letters ? [...letters].map((c) => t(`climate:${c}`)).join(', ') : t('any climate'));
const habitats = (l) => l.map((h) => t(`habitat:${h}`)).join(', ');

async function setup() {
  await css('atlas.css');
  const index = await json('index/animals.json');
  rows = index.rows.map(([id, name, vi, everywhere]) => ({ id, name, vi, everywhere: !!everywhere }));
  side = el('div', { className: 'side' });
  list = finder('Find an animal', []);
  const world = el('div', { className: 'world' });
  root.replaceChildren(world, side);
  map = await worldMap(world, {
    label: t('Map of where animals live'),
    onPick: (lat, lon) => {
      point = [lat, lon];
      map.setPin(point);
      selected ? showAnimal(selected) : showList();
    },
    tip: () => '',
  });
}

const note = () => el('p', { className: 'note', textContent: t('The atlas has no climate map. Where an entry asks for a climate, the animal lives there only if the place also has that climate.') });

/** Colours the land: the best weight of the chosen habitats that needs no climate, else blue where only a climate would allow it. */
function paint() {
  if (!selected) {
    map.setCells(null);
    map.setShapes([]);
    return;
  }
  const look = habitat ? [habitat] : HABITATS;
  map.setCells((lat, lon) => {
    const has = new Map();
    const within = (l) => {
      let v = has.get(l);
      if (v === undefined) has.set(l, (v = l.area === 'everywhere' || inArea(l.area, lat, lon)));
      return v;
    };
    let sure = 0;
    let maybe = false;
    for (const h of look) {
      const r = livesAt(selected, h, lat, lon, within);
      sure = Math.max(sure, r.sure);
      maybe ||= r.only.some((l) => l.w > 0);
    }
    return sure > 5 ? COLOURS[2][0] : sure > 2 ? COLOURS[1][0] : sure > 0 ? COLOURS[0][0] : maybe ? MAYBE : null;
  });
}

const key = (colour, text) => {
  const i = el('i', { className: 'sw' });
  i.style.background = colour;
  return el('li', {}, i, el('span', { textContent: text }));
};

/** Who can live at the point, habitat by habitat: needs every species file. */
async function atBlock() {
  if (!point) return null;
  const all = await Promise.all(rows.map((r) => file(r.id)));
  const items = [];
  for (const h of HABITATS) {
    const sure = [];
    const maybe = [];
    for (const a of all) {
      const r = livesAt(a, h, ...point);
      if (r.sure > 0 && !r.only.length) sure.push([a, r.sure]);
      else {
        const need = [...new Set(r.only.filter((l) => l.w > 0).flatMap((l) => [...l.climates]))].sort((x, y) => CLIMATES.indexOf(x) - CLIMATES.indexOf(y));
        if (r.sure > 0) sure.push([a, r.sure]);
        else if (need.length) maybe.push([a, need.join('')]);
      }
    }
    if (!sure.length && !maybe.length) continue;
    const tags = (l) => el('ul', { className: 'tags' }, ...l);
    items.push(el('details', { open: h === (habitat || 'town') },
      el('summary', { textContent: `${t(`habitat:${h}`)} (${sure.length}${maybe.length ? ` + ${maybe.length}` : ''})` }),
      tags(sure.sort((a, b) => b[1] - a[1]).map(([a, w]) => el('li', {}, link(`#/animals/${a.id}`, `${nameOf(a)} · ${w}`)))),
      maybe.length ? el('p', { className: 'from', textContent: t('Also, if the climate fits:') }) : '',
      tags(maybe.map(([a, need]) => el('li', {}, link(`#/animals/${a.id}`, nameOf(a), { title: climates(need), ariaLabel: `${nameOf(a)}: ${climates(need)}` }))))));
  }
  const clear = el('button', {
    type: 'button',
    className: 'btn small',
    textContent: t('Clear the point'),
    onclick: () => {
      point = null;
      map.setPin(null);
      selected ? showAnimal(selected) : showList();
    },
  });
  return el('div', { className: 'at' }, el('h3', { textContent: t('At this point: {at}', { at: coords(...point) }) }), ...(items.length ? items : [el('p', { textContent: t('No animal lives here.') })]), el('p', { className: 'from', textContent: t('The number is how common, up to 10.') }), clear);
}

async function showList() {
  const mine = ++painted;
  selected = null;
  root.classList.remove('detail');
  document.title = `${t('Animals')} · ${t('Globe atlas')}`;
  paint();
  list.fill(rows.map((a) => [a, el('a', { href: `#/animals/${a.id}` }, initials(a), el('span', { textContent: nameOf(a) }), a.everywhere && el('small', { textContent: t('everywhere') }))]));
  const at = await atBlock();
  if (mine !== painted) return;
  side.replaceChildren(el('p', { className: 'explain', textContent: t('Choose an animal to see where it lives, or tap the map to see who lives there.') }), at ?? '', note(), list.input, list.count, list.list);
}

async function showAnimal(a) {
  const mine = ++painted;
  selected = a;
  root.classList.add('detail');
  document.title = `${nameOf(a)} · ${t('Globe atlas')}`;
  paint();
  const at = await atBlock();
  if (mine !== painted) return;
  const everywhere = a.lives.some((l) => l.area === 'everywhere' && l.w > 0);
  const own = HABITATS.filter((h) => a.lives.some((l) => l.habitats.includes(h)));
  const entries = el('ol', { className: 'entries' }, ...a.lives.map((l) => {
    const show = l.area !== 'everywhere' && el('button', {
      type: 'button',
      className: 'btn small',
      textContent: t('Show on the map'),
      onclick: () => {
        map.setShapes([{ area: l.area, stroke: '#fff', fill: 'rgba(255,255,255,.14)', width: 2 }]);
        map.fit(l.area);
      },
    });
    return el('li', {},
      el('strong', { textContent: l.area === 'everywhere' ? t('Everywhere') : t('A part of the world') }),
      el('span', { textContent: habitats(l.habitats) }),
      el('span', { textContent: climates(l.climates) }),
      el('small', { textContent: l.w > 0 ? t('how common: {w} of 10', { w: l.w }) : t('not found here') }),
      show);
  }));
  side.replaceChildren(
    back('#/animals', 'All animals'),
    heading(a, everywhere ? el('p', { className: 'kind', textContent: t('Lives everywhere (see below for where it is different).') }) : ''),
    at ?? '',
    section(t('On the map'),
      chips(t('Habitat'), [['', t('Any habitat')], ...own.map((h) => [h, t(`habitat:${h}`)])], habitat, (h) => {
        habitat = h;
        paint();
      }),
      el('ul', { className: 'legend' }, ...COLOURS.map(([c, text]) => key(c, t('how common {n}', { n: text }))), key(MAYBE, t('only in some climates'))),
      note()),
    section(t('Its ranges'), el('p', { className: 'from', textContent: t('For each place and habitat the first entry that fits counts.') }), entries),
  );
}

export async function show(id) {
  await (ready ??= setup().catch((e) => {
    ready = null;
    throw e;
  }));
  const known = rows.find((r) => r.id === id);
  const focus = side.contains(document.activeElement);
  if (!known) return showList();
  const a = await file(id);
  if (selected?.id !== a.id) habitat = '';
  side.scrollTop = 0;
  map.reset();
  await showAnimal(a);
  if (focus) side.querySelector('h2')?.focus({ preventScroll: true });
}
