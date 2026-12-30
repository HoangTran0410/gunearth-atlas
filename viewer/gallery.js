/** The first page: the world map (map.js, loaded only when shown) or every model as a picture, with one search box for both. */
const $ = (id) => document.getElementById(id);
export const plain = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export function gallery(loadPlaces, loadModels) {
  let places = [];
  const about = (p) => plain(`${p.name} ${p.vi} ${p.id}`);
  const ready = loadPlaces().then((l) => (places = l));

  let tiles = [];
  let heading = null;
  /** The picture page, made the first time it is shown. */
  async function pictures() {
    if (tiles.length) return;
    const [models] = await Promise.all([loadModels(), ready]);
    if (tiles.length) return;
    tiles = models.map((m) => {
      const li = document.createElement('li');
      const a = Object.assign(document.createElement('a'), { href: `#${m.id}` });
      const pic = Object.assign(document.createElement('span'), { className: 'pic' });
      const img = Object.assign(document.createElement('img'), { loading: 'lazy', alt: '', width: 320, height: 240, src: `thumbs/${m.id}.webp` });
      img.onerror = () => img.remove(); // no picture yet: the tile stays blank
      pic.append(img);
      a.append(pic, Object.assign(document.createElement('span'), { className: 'name', textContent: m.name }));
      li.append(a);
      const used = places.filter((p) => p.model === m.id).map(about);
      return { li, family: m.id.startsWith('family-'), name: m.name, text: [plain(`${m.name} ${m.id}`), ...used].join(' ') };
    });
    tiles.sort((a, b) => a.family - b.family || a.name.localeCompare(b.name));
    heading = Object.assign(document.createElement('li'), { className: 'heading', textContent: 'Building families' });
    $('grid').append(...tiles.filter((t) => !t.family).map((t) => t.li), heading, ...tiles.filter((t) => t.family).map((t) => t.li));
    search();
  }

  let view = 'map';
  let map = null; // the loaded map, or the promise of it
  const words = () => plain($('search').value).split(/\s+/).filter(Boolean);
  const has = (text) => words().every((w) => text.includes(w));

  function search() {
    let n = 0;
    for (const t of tiles) {
      t.li.hidden = !has(t.text);
      if (!t.li.hidden) n++;
    }
    if (heading) heading.hidden = !tiles.some((t) => t.family && !t.li.hidden);
    $('count').textContent = !tiles.length ? '' : n ? `${n} of ${tiles.length} models` : 'Nothing has this name. Try fewer letters.';
    const found = view === 'map' && words().length ? places.filter((p) => has(about(p))).slice(0, 8) : [];
    $('results').hidden = !(view === 'map' && words().length);
    $('results').replaceChildren(...found.map((p) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `${p.name}${p.done ? '' : ' (wanted)'}` });
      b.onclick = async () => {
        $('results').hidden = true;
        (await load())?.go(p);
      };
      return b;
    }));
    if (!found.length) $('results').append(Object.assign(document.createElement('p'), { textContent: 'No place has this name.' }));
  }

  function fail(why) {
    map = null;
    show('pictures');
    $('note').textContent = `The map cannot be shown: ${why} Here are the pictures.`;
    $('note').hidden = false;
  }
  /** The map, built the first time it is asked for. */
  function load() {
    map ??= (async () => {
      if (!document.createElement('canvas').getContext('webgl2')) throw new Error('this browser has no WebGL 2.');
      if (!navigator.onLine) throw new Error('you are offline.');
      const { createMap } = await import('./map.js');
      await ready;
      return createMap({ places, loadModels });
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
  $('search').oninput = search;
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
