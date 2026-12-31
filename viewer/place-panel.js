/** The card on the map: opening, closing and the pieces every kind of card is made of. */

import { countryName, otherName, t } from './i18n.js';
import { countryOf } from './countries.js';
import { icon } from './icons.js';
import { $, el } from './ui.js';

/** onClose clears what the card showed on the map; exploring() is called when the card comes or goes. */
export function placePanel({ exploring, onClose }) {
  const panel = $('panel');
  const close = () => {
    panel.hidden = true;
    exploring();
    map.getSource('picked').setData(empty);
    stopCompare();
  };
  addEventListener('keydown', (e) => e.key === 'Escape' && !panel.hidden && $('results').hidden && document.body.matches('.gallery.mapping') && close());
  /** A panel: `media` = what stands on the stage at the top (a picture, an empty plot), or nothing. */
  const open = (title, media, ...kids) => {
    const x = el('button', { type: 'button', className: 'close tool', ariaLabel: t('Close'), title: t('Close') }, icon('close'));
    x.onclick = close;
    panel.classList.toggle('plain', !media);
    panel.replaceChildren(...[x, media, el('h2', { textContent: title }), ...kids.filter(Boolean)].filter(Boolean));
    panel.hidden = false;
    panel.scrollTop = 0;
    // what was pressed is gone (a result, a button of the last panel): the keyboard goes on from the new panel
    if (document.activeElement === document.body || document.activeElement?.closest('#results')) panel.focus();
    exploring();
  };
  const para = (textContent, className = '') => el('p', { textContent, className });
  const note = (text, title = t('Map')) => open(title, null, el('p', { className: 'hintline' }, icon('info'), el('span', { textContent: text })));
  const button = (name, text, onclick, props) => el('button', { type: 'button', className: 'btn', onclick, ...props }, icon(name), el('span', { textContent: text }));
  const primary = (name, text, onclick) => button(name, text, onclick, { className: 'btn primary' });
  const links = (lat, lon) =>
    el('div', { className: 'links' },
      el('h3', { textContent: t('Compare with the real one') }),
      ...[
        ['satellite', t('Satellite'), 'Google Maps satellite', `https://www.google.com/maps/@?api=1&map_action=map&center=${lat},${lon}&zoom=19&basemap=satellite`],
        ['globe', 'Earth 3D', 'Google Earth 3D', `https://earth.google.com/web/@${lat},${lon},0a,350d,35y,0h,60t,0r`],
        ['street', t('Street'), 'Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`],
      ].map(([name, text, title, href]) => el('a', { href, title, ariaLabel: title, target: '_blank', rel: 'noopener noreferrer' }, icon(name), el('span', { textContent: text }))),
      el('small', { textContent: t('Look at those to compare. Take measurements from OpenStreetMap.') }),
    );
  /** The picture of a model on a lit stage; a plot with a flag where there is none yet. */
  const stage = (id) => {
    const box = el('div', { className: id ? 'stage' : 'stage open' });
    if (!id) box.append(icon('wanted'), el('span', { textContent: t('No model yet') }));
    else {
      const img = el('img', { src: `thumbs/${id}.webp`, alt: '', width: 320, height: 240 });
      img.onerror = () => img.replaceWith(icon('cube'));
      box.append(img);
    }
    return box;
  };
  const sizeText = (p) => t('{size} m, {h} m high', { size: `${p.size[0]} x ${p.size[1]}`, h: p.h });
  const stats = (...list) => el('dl', { className: 'stats' }, ...list.map(([name, label, value]) => el('div', {}, el('dt', {}, icon(name), el('span', { textContent: label })), el('dd', { textContent: value }))));
  const heading = (p) => {
    const where = countryName(countryOf(p.id)?.[0]);
    return el('div', { className: 'where' }, otherName(p) && para(otherName(p)), where && el('p', {}, icon('pin'), el('span', { textContent: where })));
  };
  const facts = (p) => stats(['height', t('Height'), `${p.h} m`], ['ruler', t('Footprint'), `${p.size[0]} x ${p.size[1]} m`]);

  /** The whole row of a place (size, turn, look ...), from the file of its cell. */
  const files = new Map();
  const whole = async (p) => {
    if (!files.has(p.cell)) files.set(p.cell, fetch(`../world/${p.cell}/places.json`, { cache: 'no-store' }).then((r) => r.json()).catch(() => (files.delete(p.cell), [])));
    const row = (await files.get(p.cell)).find((r) => r.id === p.id);
    return row && { ...row, done: p.done, cell: p.cell };
  };


  return { panel, close, open, para, note, button, primary, links, stage, sizeText, stats, heading, facts, whole };
}
