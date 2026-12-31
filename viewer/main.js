/** The pages of the viewer and their addresses. A page is loaded, with its data, the first time it is opened. */
import { lang, setLang, t, translate } from './i18n.js';
import { paintIcons } from './icons.js';
import { $ } from './ui.js';

paintIcons();
translate();

const SECTIONS = {
  landmarks: () => import('./landmarks.js'),
  regions: () => import('./regions.js'),
  animals: () => import('./animals.js'),
  things: () => import('./things.js'),
};
let shown = null;
let turn = 0;

function parse() {
  const hash = decodeURIComponent(location.hash.slice(1));
  // "#<id>" is the old address of a landmark
  if (hash && !hash.startsWith('/')) {
    history.replaceState(null, '', `#/landmarks/${hash}`);
    return ['landmarks', hash];
  }
  const [, section, id] = hash.split('/');
  return [Object.hasOwn(SECTIONS, section ?? '') ? section : 'landmarks', /^[A-Za-z0-9-]+$/.test(id ?? '') ? id : ''];
}

async function route() {
  const mine = ++turn;
  const [name, id] = parse();
  document.body.dataset.section = name;
  // the other pages are plain pages under the bar: no map behind it, no model view
  if (name !== 'landmarks') {
    document.body.classList.add('gallery');
    document.body.classList.remove('mapping', 'exploring');
    $('gallery').scrollTop = 0;
  }
  for (const a of document.querySelectorAll('.sections a')) a.toggleAttribute('aria-current', a.dataset.page === name);
  for (const s of document.querySelectorAll('[data-pane]')) s.hidden = s.dataset.pane !== name;
  try {
    const page = await SECTIONS[name]();
    if (mine !== turn) return;
    if (shown && shown !== page) shown.leave?.();
    shown = page;
    await page.show(id);
  } catch (e) {
    console.error(e);
    $('note').textContent = t('This page did not load. Check your connection and try again.');
    $('note').hidden = false;
  }
}

$('lang').textContent = lang === 'vi' ? 'EN' : 'VI';
$('lang').setAttribute('aria-label', lang === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt');
$('lang').title = $('lang').getAttribute('aria-label');
$('lang').onclick = () => setLang(lang === 'vi' ? 'en' : 'vi');

if (new URLSearchParams(location.search).has('thumbs')) (await import('./model.js')).thumbnails();
else {
  addEventListener('hashchange', () => {
    $('note').hidden = true;
    route();
  });
  route();
}
