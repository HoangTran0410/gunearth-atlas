/** The lists of the landmarks. */
/** index/places.json: one short row a place, by cell. Everything else of a place is read when it is opened (map.js). */
export const loadPlaces = () =>
  fetch('../index/places.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then(({ cells }) => Object.entries(cells).flatMap(([cell, rows]) => rows.map(([id, name, vi, lat, lon, h, model]) => ({ id, name, vi, lat, lon, h, model: model || id, done: !!model, cell }))))
    .catch(() => []);
export const paths = new Map(); // id -> file, when the index says where it is
export const list = { models: [] };
let asked = null;
/** The list of the models: asked for when a model or the pictures are shown, not by the map. */
export const loadModels = () =>
  (asked ??= fetch('../models/index.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((l) => {
      list.models = l.models;
      for (const m of l.models) paths.set(m.id, m.path);
      return l.models;
    })
    .catch(() => ((asked = null), [])));
