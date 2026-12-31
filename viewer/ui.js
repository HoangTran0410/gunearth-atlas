/** Small helpers for every page of the viewer. */
export const $ = (id) => document.getElementById(id);
export const el = (tag, props, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
  return e;
};
export const SVG = 'http://www.w3.org/2000/svg';
export const svgEl = (tag, attrs = {}, ...kids) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids.filter(Boolean));
  return e;
};
/** Lower case without accents, so that "da nang" finds "Đà Nẵng". */
export const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
export const matches = (query, text) => plain(query).split(/\s+/).every((w) => text.includes(w));

const files = new Map();
/** A JSON file of the atlas, asked for once. path is from the root of the repo. */
export function json(path) {
  if (!files.has(path))
    files.set(path, fetch(`../${path}`, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return path.endsWith('.json') ? r.json() : r.text();
    }).catch((e) => {
      files.delete(path);
      throw e;
    }));
  return files.get(path);
}
/** Adds a style sheet of the viewer once. */
export function css(name) {
  if (document.querySelector(`link[href="${name}"]`)) return Promise.resolve();
  return new Promise((done) => document.head.append(el('link', { rel: 'stylesheet', href: name, onload: done, onerror: done })));
}
