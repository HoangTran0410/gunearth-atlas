/** The landmarks: the first page (map and pictures, gallery.js) and one model in 3D (model.js, loaded when one is opened). */
import { loadModels, loadPlaces } from './data.js';
import { gallery } from './gallery.js';
import { t } from './i18n.js';
import { $ } from './ui.js';

const home = gallery(loadPlaces, loadModels);
let viewer = null;
let open = '';
const model = () =>
  (viewer ??= import('./model.js').then((m) => {
    m.init(home);
    return m;
  }));

async function showFile(file) {
  if (!file) return;
  (await model()).openFile(file);
}
$('file').onchange = (e) => { showFile(e.target.files[0]); e.target.value = ''; };
$('browse').onclick = () => $('file').click();
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); showFile(e.dataTransfer.files[0]); });
// a file opened from the first page leaves the address as it was: no hashchange would bring the page back
$('all').onclick = () => (location.hash === '#/landmarks' || !location.hash ? first() : (location.hash = '#/landmarks'));
$('onmap').onclick = async () => {
  const place = (await model()).placeOf();
  location.hash = '#/landmarks';
  await new Promise((done) => addEventListener('hashchange', done, { once: true }));
  home.compare(place);
};

async function first() {
  const back = viewer ? (await viewer).closeModel() : open;
  open = '';
  document.body.classList.add('gallery');
  document.title = t('Globe atlas');
  home.enter();
  if (back) document.querySelector(`#grid a[href="#/landmarks/${back}"]`)?.focus();
}

export async function show(id) {
  await home.ready;
  if (!id) return first();
  open = id;
  await (await model()).openModel(id);
}
export async function leave() {
  if (viewer) (await viewer).closeModel();
}
