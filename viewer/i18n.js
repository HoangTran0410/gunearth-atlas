/** Two languages. English text is the key; vi.js holds the Vietnamese and is loaded only when it is used. */
const saved = (() => {
  try { return localStorage.getItem('lang'); } catch { return null; }
})();
export const lang = saved === 'en' || saved === 'vi' ? saved : navigator.language?.startsWith('vi') ? 'vi' : 'en';
const DICT = (await import(lang === 'vi' ? './vi.js' : './words.js')).default;

export const t = (s, v) => (DICT[s] ?? s).replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? '');
/** The name of a place, region, animal or thing in the chosen language, and the name in the other one. */
export const nameOf = (o) => (lang === 'vi' && o.vi) || o.name;
export const otherName = (o) => (o.vi && o.vi !== o.name ? (lang === 'vi' ? o.name : o.vi) : '');

let codes = null;
export function countryName(name) {
  if (lang !== 'vi' || !name) return name;
  if (!codes) {
    codes = new Map();
    const en = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const n = en.of(code);
      if (n && !codes.has(n)) codes.set(n, code);
    }
  }
  const code = codes.get(name);
  return code ? new Intl.DisplayNames('vi', { type: 'region' }).of(code) : name;
}

/** Kinds that have no file in things/ are only an id: "arecaPalm" -> "Areca palm", or its Vietnamese word. */
export const words = (id) => {
  const s = id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase();
  return s[0].toUpperCase() + s.slice(1);
};
export const kindName = (id, thing) => (thing ? nameOf(thing) : DICT[`kind:${id}`] ?? words(id));

export function setLang(next) {
  localStorage.setItem('lang', next);
  location.reload();
}
/** data-t = the text of the element is a key; data-t-label = its aria-label, title or placeholder. */
export function translate(root = document) {
  document.documentElement.lang = lang;
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.textContent.trim());
  for (const e of root.querySelectorAll('[data-t-label]'))
    for (const a of ['aria-label', 'title', 'placeholder']) if (e.hasAttribute(a) && !e.getAttribute(a).startsWith('$')) e.setAttribute(a, t(e.getAttribute(a)));
}
