/** Things: every ground, house, tree and object that makes a region look like itself. */
import { thingDrawing } from './drawings.js';
import { lang, nameOf, t } from './i18n.js';
import { back, chips, finder, heading, link, section } from './parts.js';
import { $, css, el, json } from './ui.js';

const root = $('things');
const GROUPS = ['pave', 'roof', 'homes', 'window', 'tree', 'shrub', 'street', 'yard', 'crop', 'home'];
let ready = null;
let things = [];
let regions = new Map();
let list;
let grid;
let group = '';
let scrolled = 0;

const sizeText = (x) => `${x.size.join(' x ')} m`;
const colours = (x) => el('span', { className: 'dots' }, ...x.colors.map((c) => {
  const i = el('i', { className: 'sw', title: c });
  i.style.background = c;
  return i;
}));

async function setup() {
  await css('atlas.css');
  const [all, index] = await Promise.all([json('index/things.json'), json('index/regions.json')]);
  things = all.things;
  regions = new Map(index.rows.map(([id, name, vi]) => [id, { id, name, vi }]));
  list = finder('Find a thing', [], 'ul', 'grid');
  grid = el('div', { className: 'shelfpage' },
    el('div', { className: 'shelf' }, el('h2', { textContent: t('Things') }), list.count),
    el('p', { className: 'explain', textContent: t('Drawn to scale beside a person of 1.7 m. The pictures are simple blocks in the colours of the data.') }),
    list.input,
    chips(t('Group'), [['', t('All')], ...GROUPS.map((g) => [g, t(`group:${g}`)])], group, (g) => {
      group = g;
      list.only((o) => !group || o.group === group);
    }),
    list.list);
  list.fill(things.map((x) => [x, el('a', { href: `#/things/${x.id}` },
    thingDrawing(x),
    el('span', { className: 'name', textContent: nameOf(x) }),
    el('span', { className: 'meta', textContent: `${t(`group:${x.group}`)} · ${sizeText(x)}` }),
    colours(x))]));
}

function detail(x) {
  const used = x.used.map((id) => regions.get(id)).filter(Boolean).sort((a, b) => nameOf(a).localeCompare(nameOf(b), lang));
  return el('div', { className: 'shelfpage one' },
    back('#/things', 'All things'),
    heading(x, el('p', { className: 'kind', textContent: t(`group:${x.group}`) })),
    el('div', { className: 'big' }, thingDrawing(x, 320, 220)),
    section(t('Size'), el('p', { textContent: x.group === 'pave' || x.group === 'roof' ? t('One stone or tile: {size}', { size: sizeText(x) }) : t('{size} (width x depth x height)', { size: sizeText(x) }) })),
    section(t('Colours'), colours(x)),
    section(t('How it looks'), el('p', { textContent: x.look, lang: 'en' }), el('p', { className: 'from', textContent: `${t('From above')}: ${x.above}` })),
    section(t('Regions that use it'),
      used.length ? el('ul', { className: 'tags' }, ...used.map((r) => el('li', {}, link(`#/regions/${r.id}`, nameOf(r))))) : el('p', { textContent: t('No region lists it by itself.') }),
      x.bases.length ? el('p', { className: 'from', textContent: t('Also in the general looks: {list}', { list: x.bases.join(', ') }) }) : ''));
}

export async function show(id) {
  await (ready ??= setup().catch((e) => {
    ready = null;
    throw e;
  }));
  const scroller = $('gallery');
  const x = things.find((o) => o.id === id);
  if (grid.isConnected) scrolled = scroller.scrollTop;
  if (x) {
    document.title = `${nameOf(x)} · ${t('Globe atlas')}`;
    root.replaceChildren(detail(x));
    scroller.scrollTop = 0;
    root.querySelector('h2').focus({ preventScroll: true });
  } else {
    document.title = `${t('Things')} · ${t('Globe atlas')}`;
    root.replaceChildren(grid);
    scroller.scrollTop = scrolled;
  }
}
export function leave() {
  if (grid?.isConnected) scrolled = $('gallery').scrollTop;
}
