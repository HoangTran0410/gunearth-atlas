/** One icon set for the whole viewer: 24 px grid, 1.8 stroke, drawn here (CC0 like the rest). */
const PATHS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  map: '<path d="M9 4 3.5 6.2v13.8L9 17.8l6 2.2 5.5-2.2V4L15 6.2 9 4Zm0 0v13.8m6-11.6V20"/>',
  grid: '<path d="M4 4h6.5v6.5H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"/>',
  open: '<path d="M3.500 18.500v-13h5.600l2 2.500h7.400v3M3.500 18.500 6 11h15l-2.500 7.500h-15Z"/>',
  code: '<path d="m8.500 7-5 5 5 5m7-10 5 5-5 5"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c2.300 2.300 3.500 5.200 3.500 8.500s-1.200 6.200-3.500 8.500c-2.300-2.300-3.500-5.200-3.500-8.500s1.200-6.200 3.500-8.500Z"/>',
  photo: '<path d="M3.500 5h17v14h-17zM4 17l5-5.500 4 4 2.500-2.500 4.500 4.500"/><circle cx="15.500" cy="9" r="1.500"/>',
  all: '<path d="m12 3.500 8.500 4.500-8.500 4.500L3.500 8 12 3.500ZM3.500 12.500 12 17l8.500-4.500M3.500 16.500 12 21l8.500-4.500"/>',
  done: '<path d="M12 3 4.500 7v9.500L12 21l7.500-4.500V7L12 3Zm-7.500 4L12 11.500 19.500 7M12 11.500V21"/>',
  wanted: '<path d="M6 21V4m0 1h11.500l-2.500 4 2.500 4H6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M11 5.500 4.500 12l6.500 6.500M5 12h15"/>',
  go: '<path d="M13 5.500 19.500 12 13 18.500M19 12H4"/>',
  compass: '<circle cx="12" cy="12" r="8.500"/><path d="m15.500 8.500-2 5-5 2 2-5 5-2Z"/>',
  cube: '<path d="M12 3 4.500 7.200v9.600L12 21l7.500-4.200V7.200L12 3Zm-7.500 4.200L12 11.500l7.500-4.300M12 11.500V21"/>',
  pin: '<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11Z"/><circle cx="12" cy="10" r="2.300"/>',
  height: '<path d="M7 3.500v17M3.500 7 7 3.500 10.500 7m-7 10L7 20.500l3.500-3.500M14 4h6.500M14 20h6.500"/>',
  ruler: '<path d="M3 16 16 3l5 5L8 21l-5-5Zm4-4 2 2m1-5 2 2m1-5 2 2"/>',
  mesh: '<path d="M12 4 21 19.500H3L12 4Zm-4.500 7.800h9L12 19.500l-4.500-7.700Z"/>',
  walk: '<circle cx="13" cy="4.800" r="1.800"/><path d="m9 21 2.500-6L13 10l-4 2v3m4-5 2.500 3.500 3 1M11.500 15l3 2.500V21"/>',
  orbit: '<circle cx="12" cy="12" r="3"/><path d="M20 9.500c.7.700 1 1.600 1 2.500 0 2.800-4 5-9 5s-9-2.200-9-5 4-5 9-5c1.200 0 2.300.1 3.300.4M13.500 4.500 16 7.300l-2.700 2.200"/>',
  pan: '<path d="M12 3v18M3 12h18M9.500 5.500 12 3l2.500 2.500m-5 13L12 21l2.500-2.500M5.500 9.500 3 12l2.500 2.500m13-5L21 12l-2.500 2.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  wall: '<path d="M3.500 5h17v14h-17zM3.500 9.700h17M3.500 14.300h17M9 5v4.700m6 0v4.600m-6 0V19"/>',
  roof: '<path d="M3 13 12 4.500l9 8.500M5.500 11v8.500h13V11"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.500v.5"/>',
  warn: '<path d="M12 4 21 19.500H3L12 4Zm0 6v4.500m0 2.500v.5"/>',
  copy: '<path d="M8.500 8.500h11v11h-11zM15.500 8.500v-4h-11v11h4"/>',
  download: '<path d="M12 4v11m-4.500-4.500L12 15l4.500-4.500M4.500 19.500h15"/>',
  spark: '<path d="M4 20 15.500 8.500m-2-2 4 4M5 4.500v4M3 6.500h4m11 9v4m-2-2h4"/>',
  satellite: '<path d="m9 9 6 6-3 3-6-6 3-3Zm3 0 3.500-3.500 3 3L15 12M9 12l-3.500 3.500m9 3a4 4 0 0 0 4-4"/>',
  street: '<circle cx="12" cy="6" r="2.500"/><path d="M8 21v-6.500H6.500L8.500 10h7l2 4.500H16V21m-4-5v5"/>',
  dice: '<path d="M5 4.500h14a.5.500 0 0 1 .5.500v14a.5.500 0 0 1-.5.500H5a.5.500 0 0 1-.5-.5V5a.5.500 0 0 1 .5-.5ZM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>',
};

export const svg = (name) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] ?? ''}</svg>`;

export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = svg(name); // our own constant markup only
  return t.content.firstChild;
}

/** Fills every <i data-icon="name"> of the page. */
export const paintIcons = (root = document) => root.querySelectorAll('i[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)));
