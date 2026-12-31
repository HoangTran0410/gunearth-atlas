/** Pieces the region, animal and thing pages share. */
import { lang, nameOf, otherName, t } from './i18n.js';
import { el, matches, plain } from './ui.js';

export const link = (href, textContent, props) => el('a', { href, textContent, ...props });
export const back = (href, text) => el('a', { href, className: 'btn back' }, `← ${t(text)}`);
export const coords = (lat, lon) => `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;
export const heading = (o, ...kids) => {
  const h = el('h2', { textContent: nameOf(o), tabIndex: -1 });
  return el('header', { className: 'head' }, h, otherName(o) && el('p', { className: 'other', textContent: otherName(o) }), ...kids);
};
export const section = (title, ...kids) => el('section', {}, el('h3', { textContent: title }), ...kids);
export const chips = (label, options, now, onPick) => {
  const box = el('div', { className: 'chips' });
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const b = el('button', { type: 'button', textContent: text });
    b.setAttribute('aria-pressed', String(value === now));
    b.onclick = () => {
      for (const q of box.children) q.setAttribute('aria-pressed', String(q === b));
      onPick(value);
    };
    box.append(b);
  }
  return box;
};

/** A search box over rows = [{o, node}]; returns [input, count, list]. */
export function finder(label, items, tag = 'ul', className = 'rows') {
  const input = el('input', { type: 'search', placeholder: t(label), autocomplete: 'off' });
  input.setAttribute('aria-label', t(label));
  const count = el('p', { className: 'count' });
  count.setAttribute('role', 'status');
  const list = el(tag, { className });
  let rows = [];
  let keep = () => true;
  const filter = () => {
    let n = 0;
    for (const r of rows) {
      r.node.hidden = !(keep(r.o) && (!input.value || matches(input.value, r.text)));
      if (!r.node.hidden) n++;
    }
    count.textContent = n ? t('{n} of {all}', { n, all: rows.length }) : t('Nothing matches.');
  };
  input.oninput = filter;
  const fill = (next, only = () => true) => {
    keep = only;
    rows = next.map(([o, node]) => ({ o, node: el('li', {}, node), text: plain(`${o.name} ${o.vi} ${o.id}`), name: nameOf(o) }));
    rows.sort((a, b) => a.name.localeCompare(b.name, lang));
    list.replaceChildren(...rows.map((r) => r.node));
    filter();
  };
  const only = (f) => {
    keep = f;
    filter();
  };
  return { input, count, list, fill, only };
}
