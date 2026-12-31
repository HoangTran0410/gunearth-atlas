/** The card of a new model, from a building picked on the map or from a place that waits. */
import { validate } from '../lib/validate.js';
import { aiPrompt, cellOf, cleanName, placesRow, slug, starterModel } from './geo.js';
import { t } from './i18n.js';
import { icon } from './icons.js';
import { el } from './ui.js';

export const makerOf = ({ open, stats, primary, button, links }) =>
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
    const refresh = () => (folder.textContent = t('Folder: world/{cell}/ (model: {id}.json, row: places.json)', { cell: cellOf(b.lat, b.lon), id: b.id || '?' }));
    const copy = async (text, what) => {
      if (problem()) return void (status.textContent = t('Give it an id and a name first ({why}).', { why: problem() }));
      out.value = text;
      try {
        await navigator.clipboard.writeText(text);
        out.hidden = true;
        status.textContent = t('{what} copied.', { what });
      } catch {
        out.hidden = false;
        out.select();
        status.textContent = t('Copy the {what} from the box.', { what });
      }
    };
    const download = () => {
      if (problem()) return void (status.textContent = t('Not valid yet: {why}', { why: problem() }));
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(starterModel(b), null, 2) + '\n'], { type: 'application/json' })), download: `${b.id}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      status.textContent = t('{id}.json downloaded.', { id: b.id });
    };
    refresh();
    open(t('New landmark'), null, field(t('Name'), 'name'), field('Id', 'id'), field(t('Height (m)'), 'h', 'number'),
      stats(['pin', t('Middle'), `${b.lat}, ${b.lon}`], ['ruler', t('Length x width'), `${b.length} x ${b.width} m`], ['compass', t('Turn, clockwise from east'), `${b.turn}°`]),
      ...warnings.map((textContent) => el('p', { className: 'warn' }, icon('warn'), el('span', { textContent }))),
      folder,
      primary('copy', t('Copy places row'), () => copy(JSON.stringify(placesRow(b)), t('Places row'))),
      button('download', t('Download starter model'), download),
      button('spark', t('Copy AI prompt'), () => copy(aiPrompt(b), t('AI prompt'))),
      status, out, links(b.lat, b.lon));
  };
