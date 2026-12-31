/** The first page: the world map (map.js, loaded only when shown) or every model as a picture, with one search box for both. */
import { countryOf } from './countries.js';
import { icon } from './icons.js';
import { countryName, lang, nameOf, otherName, t } from './i18n.js';
import { $, el, plain } from './ui.js';


export function gallery(loadPlaces, loadModels) {
  let places = [];
  const about = (p) => plain(`${p.name} ${p.vi} ${p.id} ${countryOf(p.id)?.[0] ?? ''} ${countryName(countryOf(p.id)?.[0]) ?? ''}`);
  const ready = loadPlaces().then((l) => {
    places = l;
    const done = l.filter((p) => p.done).length;
    $('n-done').textContent = l.length ? done : '?';
    $('n-all').textContent = l.length || '?';
    $('n-wanted').textContent = l.length ? l.length - done : '?';
    return l;
  });

  let tiles = [];
  let heading = null;
  let region = '';
  let failed = false;

  /** The picture page, made the first time it is shown. */
  async function pictures() {
    if (tiles.length) return;
    failed = false;
    $('grid').replaceChildren(...Array.from({ length: 12 }, () => el('li', { className: 'skeleton', ariaHidden: 'true' })));
    $('count').textContent = t('Loading the models');
    const [models] = await Promise.all([loadModels(), ready]);
    if (tiles.length) return;
    if (!models.length) {
      failed = true;
      $('grid').replaceChildren();
      return search();
    }
    tiles = models.map((m) => {
      const family = m.id.startsWith('family-');
      const used = places.filter((p) => p.model === m.id);
      const where = !family && countryOf(used[0]?.id ?? m.id);
      const img = el('img', { loading: 'lazy', alt: '', width: 320, height: 240 });
      img.onload = () => img.classList.add('in');
      img.onerror = () => img.replaceWith(icon('cube')); // no picture yet
      img.src = `thumbs/${m.id}.webp`;
      const meta = family ? t(used.length === 1 ? 'Used by {n} place' : 'Used by {n} places', { n: used.length }) : [countryName(where?.[0]), `${m.height} m`].filter(Boolean).join(' · ');
      const own = used.find((p) => p.id === m.id);
      const title = own ? nameOf(own) : m.name;
      const a = el('a', { href: `#/landmarks/${m.id}` }, el('span', { className: 'pic' }, img), el('span', { className: 'name', textContent: title }), el('span', { className: 'meta', textContent: meta }));
      return { li: el('li', {}, a), family, name: title, height: m.height, region: where?.[1] ?? '', text: [plain(`${m.name} ${m.id}`), ...used.map(about)].join(' ') };
    });
    heading = el('li', { className: 'heading', textContent: t('Building families') });
    order();
  }
  function order() {
    const by = $('sort').value === 'tall' ? (a, b) => b.height - a.height : (a, b) => a.name.localeCompare(b.name, lang);
    tiles.sort((a, b) => a.family - b.family || by(a, b));
    $('grid').replaceChildren(...tiles.filter((t) => !t.family).map((t) => t.li), heading, ...tiles.filter((t) => t.family).map((t) => t.li));
    search();
  }

  let view = 'map';
  let map = null; // the loaded map, or the promise of it
  const words = () => plain($('search').value).split(/\s+/).filter(Boolean);
  const has = (text) => words().every((w) => text.includes(w));
  const inRegion = (t) => !region || (region === 'family' ? t.family : t.region.includes(region));

  function result(p) {
    const pic = el('span', { className: p.done ? 'pic' : 'pic open' });
    if (p.done) {
      const img = el('img', { alt: '', width: 64, height: 48, loading: 'lazy', src: `thumbs/${p.model}.webp` });
      img.onerror = () => img.replaceWith(icon('cube'));
      pic.append(img);
    } else pic.append(icon('wanted'));
    const b = el('button', { type: 'button' }, pic,
      el('span', { className: 'what' },
        el('strong', { textContent: nameOf(p) }),
        otherName(p) && el('span', { textContent: otherName(p) }),
        el('small', { textContent: [countryName(countryOf(p.id)?.[0]), `${p.h} m`, p.done ? '' : t('wanted')].filter(Boolean).join(' · ') })));
    b.onclick = async () => {
      $('results').hidden = true;
      (await load())?.go(p);
    };
    return b;
  }

  function search() {
    let n = 0;
    for (const t of tiles) {
      t.li.hidden = !(has(t.text) && inRegion(t));
      if (!t.li.hidden) n++;
    }
    if (heading) heading.hidden = region === 'family' || !tiles.some((t) => t.family && !t.li.hidden);
    if (tiles.length) $('count').textContent = t('{n} of {all} models', { n, all: tiles.length });
    else if (failed) $('count').textContent = '';
    $('empty').hidden = !(failed || (tiles.length && !n));
    $('empty-text').textContent = t(failed ? 'The list of models did not load. Check your connection and try again.' : 'Nothing matches. Try fewer letters or another region.');
    $('clear').textContent = t(failed ? 'Try again' : 'Show all models');

    const asking = view === 'map' && words().length > 0;
    $('results').hidden = !asking;
    if (!asking) return $('results').replaceChildren();
    const found = places.filter((p) => has(about(p))).sort((a, b) => b.done - a.done).slice(0, 8);
    $('results').replaceChildren(...found.map(result));
    if (!found.length) $('results').append(el('p', { textContent: t(places.length ? 'No place has this name.' : 'The places are still loading.') }));
  }

  function fail(why) {
    map = null;
    show('pictures');
    $('note').textContent = t('The map cannot be shown: {why} Here is the gallery.', { why });
    $('note').hidden = false;
  }
  /** The map, built the first time it is asked for. */
  function load() {
    map ??= (async () => {
      if (!document.createElement('canvas').getContext('webgl2')) throw new Error(t('this browser has no WebGL 2.'));
      if (!navigator.onLine) throw new Error(t('you are offline.'));
      $('loading').hidden = false;
      const { createMap } = await import('./map.js');
      await ready;
      const made = await createMap({ places, loadModels });
      $('loading').hidden = true;
      return made;
    })().catch((e) => fail(e.message));
    return map;
  }
  function show(next) {
    view = next;
    document.body.classList.toggle('mapping', view === 'map');
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    $('mapview').hidden = view !== 'map';
    $('pictures').hidden = view !== 'pictures';
    if (view === 'pictures') pictures();
    search();
  }
  for (const b of document.querySelectorAll('[data-view]'))
    b.onclick = () => {
      $('note').hidden = true;
      show(b.dataset.view);
      if (view === 'map') load().then((m) => m?.resize());
    };

  for (const b of document.querySelectorAll('[data-region]'))
    b.onclick = () => {
      region = b.dataset.region;
      for (const q of document.querySelectorAll('[data-region]')) q.setAttribute('aria-pressed', String(q === b));
      search();
    };
  $('sort').onchange = () => tiles.length && order();
  $('clear').onclick = () => {
    if (failed) return pictures();
    $('search').value = '';
    document.querySelector('[data-region=""]').click();
  };

  $('search').oninput = search;
  $('search').onfocus = search;
  // the list of results: arrows move in it, Escape closes it, a press outside too
  const finder = $('search').parentElement;
  finder.addEventListener('keydown', (e) => {
    const list = [$('search'), ...$('results').querySelectorAll('button')];
    const at = list.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      if (!$('results').hidden) e.stopPropagation(); // the first Escape closes the list only
      $('results').hidden = true;
      $('search').focus();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !$('results').hidden) {
      e.preventDefault();
      list[(at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length].focus();
    } else if (e.key === 'Enter' && at === 0) list[1]?.click();
  });
  addEventListener('pointerdown', (e) => finder.contains(e.target) || ($('results').hidden = true));

  $('surprise').onclick = async () => {
    await ready;
    const done = places.filter((p) => p.done);
    const p = done[Math.floor(Math.random() * done.length)];
    if (p) (await load())?.compare(p, true);
  };
  search();

  return {
    ready,
    get places() {
      return places;
    },
    /** The first page came up: draw what it shows. */
    enter() {
      show(view);
      if (view === 'map') load().then((m) => m?.resize());
    },
    /** From a model's 3D view: that model, standing on the map. */
    async compare(place) {
      show('map');
      (await load())?.compare(place);
    },
  };
}
